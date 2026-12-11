import fs from "node:fs";

const path = "src/lib/i18n.ts";
let s = fs.readFileSync(path, "utf8");

const dead = [
  "ailib.gatewayUnreachable",
  "ailib.gatewayResponseError",
  "ailib.gatewayCallFailed",
  "ailib.summarizing",
  "ailib.memoryUpdated",
  "ailib.memorySkipped",
  "ailib.emergencyDropped",
  "ailib.budgetReady",
  "ailib.budgetWithTokens",
  "ailib.fallbackError",
  "ailib.gatewayError",
  "settings.engineHead",
  "settings.engineDesc",
  "settings.engineBuiltinTitle",
  "settings.engineBuiltinBadge",
  "settings.engineBuiltinDesc",
  "settings.engineCogniTitle",
  "settings.engineCogniBadge",
  "settings.engineCogniDesc",
  "settings.cogniPanelTitle",
  "settings.cogniUrlLabel",
  "settings.cogniPresetsLabel",
  "settings.cogniPresetLocal",
  "settings.cogniPresetLan",
  "settings.cogniApiKeyLabel",
  "settings.cogniApiKeyDesc",
  "settings.cogniApiKeyPlaceholder",
  "settings.cogniTokenLimitLabel",
  "settings.cogniToken4096",
  "settings.cogniToken8192",
  "settings.cogniToken16384",
  "settings.cogniToken32768",
  "settings.cogniToken65536",
  "settings.cogniCharsPerTokenLabel",
  "settings.cogniCpt1",
  "settings.cogniCpt2",
  "settings.cogniCpt3",
  "settings.cogniTesting",
  "settings.cogniTest",
  "settings.cogniOnline",
  "settings.cogniOffline",
  "settings.cogniNoService",
  "ai.builtinMemory",
  "ai.memoryBlocks",
  "ai.cogniOpenTitle",
  "ai.memoryModalTitle",
  "ai.memoryStatBlocks",
  "ai.memoryStatRounds",
  "ai.memoryStatWaterline",
  "ai.memoryStatTokens",
  "ai.memoryStatPrefix",
  "ai.memoryWaterlineInit",
  "ai.memoryBlocksHeading",
  "ai.memoryEmpty",
  "ai.memoryEmptyHint",
  "ai.memoryBlockLabel",
  "ai.memoryThrough",
  "ai.memoryLatest",
  "ai.memoryResetDone",
  "ai.memoryReset",
  "ai.memoryDone",
];

let removed = 0;
for (const key of dead) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Match `"key": value,` where value is a string or a concatenated string expression.
  const re = new RegExp(
    `\\n\\s*"${escaped}":\\s*(?:"(?:\\\\.|[^"\\\\])*"|[^\\n]+(?:\\n\\s*"(?:\\\\.|[^"\\\\])*")*)\\s*,?`,
    "g",
  );
  const next = s.replace(re, () => {
    removed += 1;
    return "";
  });
  if (next === s) {
    console.warn("miss:", key);
  }
  s = next;
}

// Tidy double blank lines introduced by deletions.
s = s.replace(/\n{3,}/g, "\n\n");
fs.writeFileSync(path, s);
console.log("removed entries:", removed);
