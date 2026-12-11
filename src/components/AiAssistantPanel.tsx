import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import clsx from "clsx";
import type { ReaderSettings } from "../lib/types";
import {
  continuePrompt,
  extractTagsPrompt,
  isAbortError,
  ollamaCheckConnection,
  ollamaGenerate,
  polishPrompt,
  proofreadPrompt,
  stripModelOutputFences,
  summarizePrompt,
  translatePrompt,
} from "../lib/ollama";
import { prepareConversationContext } from "../lib/aiMemory";
import { t } from "../lib/i18n";
import { useLocale } from "../hooks/useLocale";
import { renderMarkdown } from "../lib/markdown";
import {
  IconAiStar as IconSparkles,
  IconCheck,
  IconContinue,
  IconCopy,
  IconExtractLinks as IconTags,
  IconInsert,
  IconNewNote,
  IconPlus,
  IconPolish,
  IconProofread,
  IconReplace as IconReplaceDoc,
  IconSettings,
  IconSummarize,
  IconTranslate,
  IconTrash,
} from "./ui/icons";

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
  /** Raw prompt used for generation (for retry); display may differ for quick actions */
  prompt?: string;
  /** When true, document context was already embedded in prompt */
  embedSource?: boolean;
  /**
   * Structured marker for a turn that must not be reused as context.
   * Language-independent — see isUsableHistoryTurn in lib/aiMemory.
   */
  turn?: "aborted" | "errored";
}

/**
 * Upper bound on the chat list — used for BOTH the persisted slice and the
 * in-memory array, so the list (and its per-chunk markdown re-render) cannot
 * grow without limit over a long session.
 */
const MAX_CHAT_MESSAGES = 40;

interface Props {
  settings: ReaderSettings;
  activePath: string | null;
  activeContent: string;
  selectedText?: string;
  /** Live selection from editor — preferred over stale selectedText prop */
  getSelectedText?: () => string;
  onInsertText?: (text: string) => void;
  onReplaceContent?: (text: string) => void;
  onReplaceSelection?: (text: string) => void;
  onAppendText?: (text: string) => void;
  onCreateNote?: (title: string, content: string) => void;
  onOpenSettings?: () => void;
  onStatus?: (status: string) => void;
}

/* 图标统一来自 ui/icons.tsx（墨线折角体系） */


/* --------------------------------------------------------------------------
   Memoized markdown body
   --------------------------------------------------------------------------
   Streaming appends a chunk to ONE message, but the list re-renders in full on
   every chunk. Rendering markdown-it + highlight.js for every historical
   message on each chunk is O(n²) over the session. Memoising on `content` means
   only the message that actually changed re-parses.
   -------------------------------------------------------------------------- */
const MemoizedMarkdown = memo(function MemoizedMarkdown({ content }: { content: string }) {
  return (
    <div
      className="ai-markdown-rendered markdown-body"
      dangerouslySetInnerHTML={{ __html: renderMarkdown(content).html }}
    />
  );
});

/* --------------------------------------------------------------------------
   AiAssistantPanel Component
   -------------------------------------------------------------------------- */

function AiAssistantPanelInner({
  settings,
  activePath,
  activeContent,
  selectedText = "",
  getSelectedText,
  onInsertText,
  onReplaceContent,
  onReplaceSelection,
  onAppendText,
  onCreateNote,
  onOpenSettings,
  onStatus,
}: Props) {
  useLocale();
  const STORAGE_KEY = "markelle:ai-chat-messages";
  const [messages, setMessages] = useState<AiChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return (JSON.parse(saved) as AiChatMessage[]).slice(-MAX_CHAT_MESSAGES);
    } catch {
      // Ignore
    }
    return [];
  });
  const [input, setInput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [includeDoc, setIncludeDoc] = useState(true);
  const [liveSelectionLen, setLiveSelectionLen] = useState(0);

  // Micro-feedback states for action buttons
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);
  const [replacedWholeId, setReplacedWholeId] = useState<string | null>(null);
  const [replacedSelId, setReplacedSelId] = useState<string | null>(null);
  const [createdNoteId, setCreatedNoteId] = useState<string | null>(null);
  const [savedAllNote, setSavedAllNote] = useState(false);

  const [serverStatus, setServerStatus] = useState<{
    tested: boolean;
    ok: boolean;
    provider?: string;
  }>({ tested: false, ok: false });

  const [sessionId, setSessionId] = useState<string>(
    () => "s-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
  );

  const abortControllerRef = useRef<AbortController | null>(null);
  const feedbackTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  /** Schedule a micro-feedback reset, tracking the handle so unmount can clear it. */
  const scheduleFeedbackReset = useCallback((reset: () => void, ms: number) => {
    const id = setTimeout(() => {
      feedbackTimersRef.current.delete(id);
      reset();
    }, ms);
    feedbackTimersRef.current.add(id);
  }, []);

  const resolveSelection = useCallback(() => {
    const live = getSelectedText?.()?.trim() || "";
    if (live) return live;
    return selectedText.trim();
  }, [getSelectedText, selectedText]);

  // Auto-scroll on new messages or during generation
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, generating]);

  // Persist messages to localStorage
  useEffect(() => {
    try {
      if (messages.length === 0) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_CHAT_MESSAGES)));
      }
    } catch {
      // Ignore storage errors
    }
  }, [messages]);

  // Track the live editor selection so the context bar stays accurate.
  // A `selectionchange` listener replaces the old 600 ms poll: it fires exactly
  // when the selection moves (editor or read-mode) with no idle wakeups.
  useEffect(() => {
    const tick = () => {
      const len = resolveSelection().length;
      setLiveSelectionLen((prev) => (prev === len ? prev : len));
    };
    tick();
    document.addEventListener("selectionchange", tick);
    window.addEventListener("focus", tick);
    return () => {
      document.removeEventListener("selectionchange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [resolveSelection]);

  // Escape stops generation
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
        setGenerating(false);
        onStatus?.(t("ai.stop"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStatus]);

  // Dock renders only the active panel, so switching panels unmounts this
  // component mid-stream. Abort the in-flight fetch (stops the stream and the
  // wasted tokens) and drop every pending feedback timer so nothing schedules
  // state writes after unmount.
  useEffect(() => {
    const timers = feedbackTimersRef.current;
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    };
  }, []);

  // Initial connection check if enabled
  useEffect(() => {
    let active = true;
    if (settings.ollamaEnabled && settings.ollamaBaseUrl) {
      void ollamaCheckConnection(settings.ollamaBaseUrl, settings.ollamaApiKey, {
        allowLan: settings.ollamaAllowLan,
        allowRemote: settings.ollamaAllowRemote,
      }).then((res) => {
        if (active) {
          setServerStatus({ tested: true, ok: res.ok, provider: res.provider });
        }
      });
    }
    return () => {
      active = false;
    };
  }, [
    settings.ollamaEnabled,
    settings.ollamaBaseUrl,
    settings.ollamaApiKey,
    settings.ollamaAllowLan,
    settings.ollamaAllowRemote,
  ]);

  const activeDocName = activePath ? activePath.replace(/\\/g, "/").split("/").pop() : null;
  const isTranscriptDoc = Boolean(
    activeDocName?.startsWith("AI-") ||
    activeContent.includes("aiTranscript: true") ||
    activeContent.includes("ai-transcript: true"),
  );

  const prevPathRef = useRef<string | null>(activePath);
  useEffect(() => {
    if (prevPathRef.current !== activePath) {
      prevPathRef.current = activePath;
      if (isTranscriptDoc) {
        setIncludeDoc(false);
        onStatus?.(t("ai.transcriptDocNotice"));
      }
    }
  }, [activePath, isTranscriptDoc, onStatus]);

  const handleStop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setGenerating(false);
  }, []);

  const getEffectiveContext = useCallback(() => {
    const sel = resolveSelection();
    if (sel) return sel.slice(0, 12_000);
    if (includeDoc && activeContent.trim()) {
      return activeContent.slice(0, 12_000);
    }
    return "";
  }, [resolveSelection, includeDoc, activeContent]);

  const cleanOutput = useCallback((text: string) => stripModelOutputFences(text), []);

  const runPrompt = useCallback(
    async (
      userPrompt: string,
      displayLabel?: string,
      opts?: { embedSource?: boolean; historyOverride?: AiChatMessage[] },
    ) => {
      if (!settings.ollamaEnabled) {
        onStatus?.(t("ai.unconfiguredHelp"));
        onOpenSettings?.();
        return;
      }
      if (generating) return;

      const embedSource = Boolean(opts?.embedSource);
      const historyBase = opts?.historyOverride ?? messagesRef.current;
      const userMsgId = `u-${Date.now()}`;
      const assistantMsgId = `a-${Date.now() + 1}`;
      const userDisplay = displayLabel || userPrompt;
      const sel = resolveSelection();

      const nextMessages: AiChatMessage[] = [
        ...historyBase,
        {
          id: userMsgId,
          role: "user",
          content: userDisplay,
          timestamp: Date.now(),
          prompt: userPrompt,
          embedSource,
        },
      ];

      const assistantMessage: AiChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        timestamp: Date.now(),
      };
      setMessages([...nextMessages, assistantMessage].slice(-MAX_CHAT_MESSAGES));

      setGenerating(true);
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const prep = await prepareConversationContext({
          settings,
          dialogueHistory: historyBase.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            turn: m.turn,
          })),
          currentPrompt: userPrompt,
          currentPromptId: userMsgId,
          activeDocContent: !embedSource && includeDoc ? activeContent : undefined,
          selectedText: !embedSource && sel ? sel : undefined,
          attachDocContext: !embedSource,
          cacheScope: sessionId,
          signal: controller.signal,
        });

        if (prep.warningNotice) onStatus?.(prep.warningNotice);
        if (prep.error) onStatus?.(prep.error);

        let full = "";
        let throttleTimer: ReturnType<typeof setTimeout> | null = null;
        let lastRenderTime = 0;
        const flush = () => {
          if (throttleTimer) {
            clearTimeout(throttleTimer);
            throttleTimer = null;
          }
          lastRenderTime = Date.now();
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, content: full } : m)),
          );
        };

        try {
          await ollamaGenerate({
            settings,
            messages: prep.messages,
            signal: controller.signal,
            onChunk: (chunk: string) => {
              full += chunk;
              const now = Date.now();
              if (now - lastRenderTime >= 40) {
                flush();
              } else if (!throttleTimer) {
                throttleTimer = setTimeout(flush, 40);
              }
            },
          });
        } finally {
          flush();
        }

        const cleaned = cleanOutput(full);
        if (cleaned !== full) {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, content: cleaned } : m)),
          );
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          setMessages((prev) =>
            prev
              .map((m) => {
                if (m.id !== assistantMsgId) return m;
                const body = m.content.trim();
                if (!body) return null;
                return { ...m, content: `${body} ${t("ai.abortedSuffix")}`, turn: "aborted" };
              })
              .filter((m): m is AiChatMessage => m != null),
          );
        } else {
          const errMsg = err instanceof Error ? err.message : String(err);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: `${m.content ? `${m.content}\n\n` : ""}⚠️ ${t("ai.error", { error: errMsg })}`,
                    turn: "errored",
                  }
                : m,
            ),
          );
          setServerStatus((prev) => ({ ...prev, ok: false }));
        }
      } finally {
        setGenerating(false);
        abortControllerRef.current = null;
      }
    },
    [
      settings,
      generating,
      includeDoc,
      activeContent,
      resolveSelection,
      cleanOutput,
      sessionId,
      onStatus,
      onOpenSettings,
    ],
  );

  const handleQuickAction = useCallback(
    (action: "summarize" | "polish" | "continue" | "proofread" | "translate" | "tags") => {
      const target = getEffectiveContext();
      if (!target.trim()) {
        onStatus?.(t("ai.noContext"));
        return;
      }
      const opts = { embedSource: true as const };
      const n = target.length;
      switch (action) {
        case "summarize":
          void runPrompt(summarizePrompt(target), t("ai.quickSummarize", { n }), opts);
          break;
        case "polish":
          void runPrompt(polishPrompt(target), t("ai.quickPolish", { n }), opts);
          break;
        case "continue":
          void runPrompt(continuePrompt(target), t("ai.quickContinue", { n }), opts);
          break;
        case "proofread":
          void runPrompt(proofreadPrompt(target), t("ai.quickProofread", { n }), opts);
          break;
        case "translate":
          void runPrompt(translatePrompt(target), t("ai.quickTranslate", { n }), opts);
          break;
        case "tags":
          void runPrompt(extractTagsPrompt(target), t("ai.quickTags", { n }), opts);
          break;
      }
    },
    [getEffectiveContext, runPrompt, onStatus],
  );

  const handleRetry = useCallback(
    (assistantId: string) => {
      if (generating) return;
      const list = messagesRef.current;
      const idx = list.findIndex((m) => m.id === assistantId);
      if (idx < 0) return;
      let userIdx = idx - 1;
      while (userIdx >= 0 && list[userIdx]?.role !== "user") userIdx--;
      const userMsg = userIdx >= 0 ? list[userIdx] : null;
      if (!userMsg) return;
      const prompt = userMsg.prompt || userMsg.content;
      const historyOverride = list.slice(0, userIdx);
      void runPrompt(prompt, userMsg.content, {
        embedSource: userMsg.embedSource,
        historyOverride,
      });
    },
    [generating, runPrompt],
  );

  const handleSendMessage = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed || generating) return;

    setInput("");
    void runPrompt(trimmed, trimmed, { embedSource: false });
  }, [input, generating, runPrompt]);

  const handleNewChat = useCallback(() => {
    if (generating && abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setGenerating(false);
    }
    setMessages([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    const nextSessionId = "s-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
    setSessionId(nextSessionId);
    onStatus?.(t("ai.newChatStarted"));
  }, [generating, STORAGE_KEY, onStatus]);

  const handleClearChat = useCallback(() => {
    setMessages([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    onStatus?.(t("ai.clearedMemory"));
  }, [STORAGE_KEY, onStatus]);

  const handleSaveWholeChat = useCallback(() => {
    if (!onCreateNote || messages.length === 0) return;
    const dateStr = new Date().toISOString().slice(0, 10);
    const timeStr = new Date().toTimeString().slice(0, 5).replace(":", "");
    const title = `AI-${dateStr}-${timeStr}`;
    let mdContent = `---\naiTranscript: true\ndate: ${new Date().toISOString()}\n---\n\n# ${title}\n\n- ${new Date().toLocaleString()}\n- Markelle\n- ${settings.ollamaModel || t("ai.modelDefault")}\n\n---\n\n`;

    for (const msg of messages) {
      if (msg.role === "user") {
        mdContent += `### User\n\n${msg.content}\n\n`;
      } else if (msg.role === "assistant") {
        mdContent += `### Assistant\n\n${msg.content}\n\n---\n\n`;
      }
    }

    onCreateNote(title, mdContent);
    setSavedAllNote(true);
    onStatus?.(t("ai.chatSaved"));
    scheduleFeedbackReset(() => setSavedAllNote(false), 2000);
  }, [onCreateNote, messages, settings.ollamaModel, onStatus, scheduleFeedbackReset]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard.writeText(cleanOutput(text));
    setCopiedId(id);
    onStatus?.(t("ai.copied"));
    scheduleFeedbackReset(() => setCopiedId(null), 1800);
  };

  const handleInsert = (id: string, text: string) => {
    if (!onInsertText) return;
    onInsertText(cleanOutput(text));
    setInsertedId(id);
    onStatus?.(t("ai.inserted"));
    scheduleFeedbackReset(() => setInsertedId(null), 1800);
  };

  const handleAppend = (id: string, text: string) => {
    if (!onAppendText) return;
    onAppendText(cleanOutput(text));
    setInsertedId(id);
    onStatus?.(t("ai.appended"));
    scheduleFeedbackReset(() => setInsertedId(null), 1800);
  };

  const handleReplaceWhole = (id: string, text: string) => {
    if (!onReplaceContent) return;
    onReplaceContent(cleanOutput(text));
    setReplacedWholeId(id);
    onStatus?.(t("ai.replacedWhole"));
    scheduleFeedbackReset(() => setReplacedWholeId(null), 1800);
  };

  const handleReplaceSelection = (id: string, text: string) => {
    if (!onReplaceSelection) return;
    onReplaceSelection(cleanOutput(text));
    setReplacedSelId(id);
    onStatus?.(t("ai.replacedSelection"));
    scheduleFeedbackReset(() => setReplacedSelId(null), 1800);
  };

  const handleCreateNote = (id: string, text: string) => {
    if (!onCreateNote) return;
    const dateStr = new Date().toISOString().slice(0, 10);
    const stem = activeDocName ? activeDocName.replace(/\.md$/i, "") : "AI";
    const title = `${stem}-AI-${dateStr}`;
    onCreateNote(title, cleanOutput(text));
    setCreatedNoteId(id);
    onStatus?.(t("ai.created"));
    scheduleFeedbackReset(() => setCreatedNoteId(null), 1800);
  };

  const hasLiveSelection = liveSelectionLen > 0;

  return (
    <div className="ai-panel">
      {/* Top Header / Server Status */}
      <div className="ai-panel-header">
        <div className="ai-panel-status">
          {settings.ollamaEnabled ? (
            <>
              <span
                className={clsx(
                  "ai-status-pill",
                  serverStatus.ok ? "is-online" : "is-offline",
                )}
                title={
                  serverStatus.ok
                    ? t("ai.serverOk", {
                        provider: serverStatus.provider || t("ai.localProvider"),
                        model: settings.ollamaModel || t("ai.modelDefault"),
                      })
                    : t("ai.serverDown")
                }
              >
                <span className="ai-status-dot" />
                <span className="ai-status-name">
                  {serverStatus.provider || t("ai.localProvider")}
                </span>
                <span className="ai-status-model">
                  {settings.ollamaModel ? `(${settings.ollamaModel})` : ""}
                </span>
              </span>
              <span
                className={clsx("ai-status-pill", "ai-memory-pill", "is-online")}
                style={{ marginLeft: 6, fontSize: "11px", opacity: 0.9 }}
                title={
                  settings.ollamaAllowRemote
                    ? t("ai.endpointRemote")
                    : settings.ollamaAllowLan
                      ? t("ai.endpointLan")
                      : t("ai.endpointLocal")
                }
              >
                <span className="ai-status-dot" />
                <span>
                  {settings.ollamaAllowRemote
                    ? t("ai.endpointRemoteShort")
                    : settings.ollamaAllowLan
                      ? t("ai.endpointLanShort")
                      : t("ai.memoryShort")}
                </span>
              </span>
            </>
          ) : (
            <span className="ai-status-pill is-disabled">
              <span className="ai-status-dot" />
              <span>{t("ai.disabled")}</span>
            </span>
          )}
        </div>
        <div className="ai-panel-header-actions">
          <button
            type="button"
            className="ai-icon-btn"
            onClick={handleNewChat}
            title={t("ai.newChatTitle")}
            aria-label={t("ai.newChatAria")}
          >
            <IconPlus size={14} />
          </button>
          {messages.length > 0 && onCreateNote && (
            <button
              type="button"
              className="ai-icon-btn"
              onClick={handleSaveWholeChat}
              title={savedAllNote ? t("ai.savedNote") : t("ai.saveChat")}
              aria-label={t("ai.saveChatAria")}
              style={{ color: savedAllNote ? "var(--accent-text)" : undefined }}
            >
              {savedAllNote ? <IconCheck size={14} /> : <IconNewNote size={14} />}
            </button>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              className="ai-icon-btn"
              onClick={handleClearChat}
              title={t("ai.clearChat")}
              aria-label={t("ai.clearChat")}
            >
              <IconTrash size={14} />
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              className="ai-icon-btn"
              onClick={onOpenSettings}
              title={t("ai.settingsTitle")}
              aria-label={t("ai.settingsAria")}
            >
              <IconSettings size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Unconfigured Alert Banner */}
      {!settings.ollamaEnabled && (
        <div className="ai-unconfigured-banner">
          <p className="ai-banner-title">{t("ai.unconfigured")}</p>
          <p className="ai-banner-desc">{t("ai.unconfiguredHelp")}</p>
          {onOpenSettings && (
            <button
              type="button"
              className="btn primary small"
              onClick={onOpenSettings}
            >
              {t("ai.openSettings")}
            </button>
          )}
        </div>
      )}

      {/* Context info pill */}
      {settings.ollamaEnabled && (
        <div className="ai-context-bar">
          <label className="ai-context-toggle" title={t("ai.includeDocTitle")}>
            <input
              type="checkbox"
              checked={includeDoc}
              onChange={(e) => setIncludeDoc(e.target.checked)}
            />
            <span>
              {hasLiveSelection
                ? t("ai.citeSelection", { n: liveSelectionLen })
                : activeDocName
                ? `${t("ai.linkDoc", { name: activeDocName })}${isTranscriptDoc ? ` [${t("ai.transcriptBadge")}]` : ""}`
                : t("ai.includeDoc")}
            </span>
          </label>
        </div>
      )}

      {/* Quick Action Prompt Chips (with precision vector SVG icons) */}
      {settings.ollamaEnabled && (
        <div className="ai-quick-actions">
          <button
            type="button"
            className="ai-chip-btn"
            disabled={generating}
            onClick={() => handleQuickAction("summarize")}
            title={t("ai.quickSummarize", { n: "" })}
          >
            <IconSummarize />
            <span>{t("ai.actionSummarize")}</span>
          </button>
          <button
            type="button"
            className="ai-chip-btn"
            disabled={generating}
            onClick={() => handleQuickAction("polish")}
            title={t("ai.actionPolish")}
          >
            <IconPolish />
            <span>{t("ai.actionPolish")}</span>
          </button>
          <button
            type="button"
            className="ai-chip-btn"
            disabled={generating}
            onClick={() => handleQuickAction("continue")}
            title={t("ai.actionContinue")}
          >
            <IconContinue />
            <span>{t("ai.actionContinue")}</span>
          </button>
          <button
            type="button"
            className="ai-chip-btn"
            disabled={generating}
            onClick={() => handleQuickAction("proofread")}
            title={t("ai.actionProofread")}
          >
            <IconProofread />
            <span>{t("ai.actionProofread")}</span>
          </button>
          <button
            type="button"
            className="ai-chip-btn"
            disabled={generating}
            onClick={() => handleQuickAction("translate")}
            title={t("ai.actionTranslate")}
          >
            <IconTranslate />
            <span>{t("ai.actionTranslate")}</span>
          </button>
          <button
            type="button"
            className="ai-chip-btn"
            disabled={generating}
            onClick={() => handleQuickAction("tags")}
            title={t("ai.actionTags")}
          >
            <IconTags />
            <span>{t("ai.actionTags")}</span>
          </button>
        </div>
      )}

      {/* Chat Messages Stream */}
      <div
        className="ai-chat-body"
        ref={chatScrollRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-busy={generating || undefined}
      >
        {messages.length === 0 ? (
          <div className="ai-chat-placeholder">
            <div className="ai-placeholder-sparkle">
              <IconSparkles size={28} />
            </div>
            <h4>{t("ai.heroTitle")}</h4>
            <p>{t("ai.heroBody")}</p>
            <p className="ai-placeholder-hint">{t("ai.heroHint")}</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={clsx(
                "ai-chat-message",
                msg.role === "user" ? "is-user" : "is-assistant",
              )}
            >
              <div className="ai-message-header">
                <span className="ai-message-role">
                  {msg.role === "user"
                    ? t("ai.you")
                    : serverStatus.provider || t("ai.assistantName")}
                </span>
              </div>
              <div className="ai-message-content">
                {msg.role === "assistant" ? (
                  <MemoizedMarkdown
                    content={msg.content || (generating ? t("ai.thinking") : "")}
                  />
                ) : (
                  <div className="ai-text-user">{msg.content}</div>
                )}
              </div>

              {/* Action buttons on Assistant reply */}
              {msg.role === "assistant" && msg.content && (
                <div className="ai-message-actions">
                  {onReplaceContent && (
                    <button
                      type="button"
                      className="ai-msg-action-btn is-action-replace"
                      onClick={() => handleReplaceWhole(msg.id, msg.content)}
                      title={t("ai.replaceDoc")}
                    >
                      {replacedWholeId === msg.id ? (
                        <>
                          <IconCheck />
                          <span>{t("ai.replacedDoc")}</span>
                        </>
                      ) : (
                        <>
                          <IconReplaceDoc />
                          <span>{t("ai.replaceDocBtn")}</span>
                        </>
                      )}
                    </button>
                  )}

                  {onReplaceSelection && hasLiveSelection && (
                    <button
                      type="button"
                      className="ai-msg-action-btn"
                      onClick={() => handleReplaceSelection(msg.id, msg.content)}
                      title={t("ai.replaceSel")}
                    >
                      {replacedSelId === msg.id ? (
                        <>
                          <IconCheck />
                          <span>{t("ai.replacedSel")}</span>
                        </>
                      ) : (
                        <>
                          <IconReplaceDoc />
                          <span>{t("ai.replaceSelBtn")}</span>
                        </>
                      )}
                    </button>
                  )}

                  {onInsertText && (
                    <button
                      type="button"
                      className="ai-msg-action-btn"
                      onClick={() => handleInsert(msg.id, msg.content)}
                      title={t("ai.insertCursor")}
                    >
                      {insertedId === msg.id ? (
                        <>
                          <IconCheck />
                          <span>{t("ai.inserted")}</span>
                        </>
                      ) : (
                        <>
                          <IconInsert />
                          <span>{t("ai.insertCursorBtn")}</span>
                        </>
                      )}
                    </button>
                  )}

                  {onAppendText && (
                    <button
                      type="button"
                      className="ai-msg-action-btn"
                      onClick={() => handleAppend(msg.id, msg.content)}
                      title={t("ai.appendEnd")}
                    >
                      <IconContinue />
                      <span>{t("ai.appendEndBtn")}</span>
                    </button>
                  )}

                  {onCreateNote && (
                    <button
                      type="button"
                      className="ai-msg-action-btn"
                      onClick={() => handleCreateNote(msg.id, msg.content)}
                      title={t("ai.saveAsNote")}
                    >
                      {createdNoteId === msg.id ? (
                        <>
                          <IconCheck />
                          <span>{t("ai.savedAsNote")}</span>
                        </>
                      ) : (
                        <>
                          <IconNewNote />
                          <span>{t("ai.saveAsNoteBtn")}</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    className="ai-msg-action-btn"
                    onClick={() => handleRetry(msg.id)}
                    disabled={generating}
                    title={t("ai.retry")}
                  >
                    <IconSparkles size={12} />
                    <span>{t("ai.retryBtn")}</span>
                  </button>

                  <button
                    type="button"
                    className="ai-msg-action-btn"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    title={t("ai.copy")}
                  >
                    {copiedId === msg.id ? (
                      <>
                        <IconCheck />
                        <span>{t("ai.copied")}</span>
                      </>
                    ) : (
                      <>
                        <IconCopy />
                        <span>{t("ai.copy")}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Input area */}
      <div className="ai-input-box">
        <textarea
          ref={textareaRef}
          className="ai-input-textarea"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t("ai.inputPlaceholder")}
          rows={2}
          disabled={!settings.ollamaEnabled || generating}
        />
        <div className="ai-input-footer">
          {generating ? (
            <button
              type="button"
              className="btn secondary small ai-stop-btn"
              onClick={handleStop}
            >
              ■ {t("ai.stop")}
            </button>
          ) : (
            <button
              type="button"
              className="btn primary small ai-send-btn"
              disabled={!input.trim() || !settings.ollamaEnabled}
              onClick={handleSendMessage}
            >
              {t("ai.send")} ↵
            </button>
          )}
        </div>
      </div>

    </div>
  );
}

export const AiAssistantPanel = memo(AiAssistantPanelInner);
