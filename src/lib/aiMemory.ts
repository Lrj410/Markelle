/**
 * AI context assembly: built-in sliding-window memory for chat turns.
 */

import type { ReaderSettings } from "./types";
import { type ChatMessage, smartSliceMarkdown } from "./ollama";

/** Structured marker for a stored AI turn that must not be reused as context. */
export type HistoryTurnFlag = "aborted" | "errored";

export interface PrepareContextParams {
  settings: ReaderSettings;
  dialogueHistory: Array<{
    id?: string;
    role: "user" | "assistant" | "system";
    content: string;
    turn?: HistoryTurnFlag | null;
  }>;
  currentPrompt: string;
  currentPromptId?: string;
  activeDocContent?: string;
  selectedText?: string;
  /** When false, do not re-attach doc/selection (caller already embedded source). Default true. */
  attachDocContext?: boolean;
  /** Session/notebook cache scope (reserved for future isolation). */
  cacheScope?: string;
  signal?: AbortSignal;
}

export interface PreparedContextResult {
  engineUsed: "builtin";
  messages: ChatMessage[];
  warningNotice?: string;
  error?: string;
}

/** Drop empty / aborted / error-placeholder turns so they do not poison context. */
export function isUsableHistoryTurn(
  content: string,
  role: string,
  flag?: HistoryTurnFlag | null,
): boolean {
  // Structured marker (set by the UI when a turn aborts or errors) wins and is
  // language-independent — it survives locale changes and placeholder edits.
  if (flag === "aborted" || flag === "errored") return false;
  const text = (content || "").trim();
  if (!text) return false;
  if (role === "assistant") {
    // Backward compatibility: turns persisted before the `turn` flag existed
    // carry only the placeholder text, so fall back to matching it. Locale-
    // dependent by nature; every newly written turn sets the flag above.
    if (/\[已中止生成\]/.test(text)) return false;
    if (/⚠️\s*生成遇到错误/.test(text)) return false;
    if (/^思考生成中/.test(text)) return false;
  }
  return true;
}

/**
 * Neutralize potential chat role delimiters in document content so the LLM
 * does not confuse background note text with actual turns in the active conversation stream.
 * e.g., "### User", "### Assistant", "User:", "Assistant:", "<|im_start|>", etc.
 */
export function sanitizeDocContextForPrompt(rawDoc: string): string {
  if (!rawDoc) return "";
  return rawDoc
    // Neutralize Markdown header-style chat turns common in exported AI notes
    .replace(/^(#{1,6}\s*)(User|Assistant|Human|System|AI)(\s*)$/gim, "> [参考文档记录-$2]$3")
    .replace(/^(#{1,6}\s*)(用户|助手|提问|回答)(\s*)$/gim, "> [参考文档记录-$2]$3")
    // Neutralize ChatML / prompt injection markers
    .replace(/<\|im_start\|>/gi, "&lt;|im_start|&gt;")
    .replace(/<\|im_end\|>/gi, "&lt;|im_end|&gt;")
    .replace(/<\|user\|>/gi, "&lt;|user|&gt;")
    .replace(/<\|assistant\|>/gi, "&lt;|assistant|&gt;");
}

export const DEFAULT_AI_SYSTEM_RULES = [
  "你是一位专业高效的个人知识库助手，请直接输出精炼、准确的 Markdown 格式结果。",
  "【会话溯源与上下文边界规则】:",
  "1. 【背景知识库笔记资料】、Lore 条目与知识库检索结果仅作为只读参考背景资料，绝非当前对话正在发生的用户实时发言。",
  "2. 当用户询问关于本轮对话自身的问题（例如“我第一次说了什么”、“刚才说了什么”、“总结我们刚才的对话”等）时，必须严格、且仅以当前实时对话流（即消息列表中的历史对话记录）为唯一依据进行溯源，严禁将参考文档、背景笔记或长期记忆中记载的历史内容误答为用户当前会话的首个或前序发言。",
].join("\n");

export function resolveEffectiveSystemPrompt(customSystemPrompt?: string): string {
  const custom = (customSystemPrompt || "").trim();
  const boundaryRule = [
    "【会话溯源与上下文边界规则】:",
    "1. 外部参考笔记/背景资料与长期记忆仅为只读背景，绝对不可与当前实时对话流混淆。",
    "2. 当用户询问“我第一次说了什么”、“我上一句话是什么”等元对话/会话溯源问题时，必须严格仅根据当前实际对话历史（role=user 的发言）回答，严禁把背景笔记或长期记忆中的内容错认成用户本轮会话的提问。",
  ].join("\n");

  if (!custom) {
    return DEFAULT_AI_SYSTEM_RULES;
  }
  if (custom.includes("会话溯源") || custom.includes("元对话")) {
    return custom;
  }
  return `${custom}\n\n${boundaryRule}`;
}

/**
 * Built-in context assembly with smart sliding window and Markdown integrity protection.
 */
export function assembleBuiltinContext(
  systemPrompt: string,
  history: Array<{
    role: "user" | "assistant" | "system";
    content: string;
    turn?: HistoryTurnFlag | null;
  }>,
  currentPrompt: string,
  docContext?: string,
  maxHistoryTurns = 8,
  attachDoc = true,
  historyCharBudget = 12_000,
): ChatMessage[] {
  const result: ChatMessage[] = [];

  const cleanSystem = resolveEffectiveSystemPrompt(systemPrompt);
  result.push({ role: "system", content: cleanSystem });

  const usable = history.filter(
    (m) => m.role !== "system" && isUsableHistoryTurn(m.content, m.role, m.turn),
  );
  const recent = usable.slice(-maxHistoryTurns);

  // Soft char budget: drop oldest history turns first
  let budget = historyCharBudget;
  const kept: typeof recent = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const item = recent[i]!;
    const slice = smartSliceMarkdown(item.content, Math.min(3000, budget));
    if (slice.length > budget && kept.length > 0) break;
    kept.unshift({ ...item, content: slice });
    budget -= slice.length;
    if (budget <= 0) break;
  }

  for (const item of kept) {
    result.push({
      role: item.role,
      content: item.content,
    });
  }

  let combinedUserText = currentPrompt.trim();
  if (attachDoc && docContext && docContext.trim()) {
    const safeDoc = sanitizeDocContextForPrompt(smartSliceMarkdown(docContext.trim(), 6000));
    combinedUserText = `【背景知识库笔记资料】：\n\`\`\`markdown\n${safeDoc}\n\`\`\`\n\n【用户指令与问题】：\n${combinedUserText}`;
  }

  result.push({
    role: "user",
    content: combinedUserText,
  });

  return result;
}

/** Assemble chat messages for the active AI session (built-in sliding window). */
export async function prepareConversationContext(
  params: PrepareContextParams,
): Promise<PreparedContextResult> {
  const {
    settings,
    dialogueHistory,
    currentPrompt,
    activeDocContent,
    selectedText,
  } = params;
  const attachDoc = params.attachDocContext !== false;

  const rawDoc = attachDoc
    ? selectedText?.trim() || activeDocContent?.trim() || ""
    : "";
  const docContext = rawDoc ? sanitizeDocContextForPrompt(rawDoc) : "";

  const builtinMsgs = assembleBuiltinContext(
    settings.aiSystemPrompt,
    dialogueHistory,
    currentPrompt,
    docContext,
    8,
    attachDoc,
  );

  return {
    engineUsed: "builtin",
    messages: builtinMsgs,
  };
}
