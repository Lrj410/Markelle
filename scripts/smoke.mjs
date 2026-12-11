#!/usr/bin/env node
/**
 * Lightweight smoke checks (no Playwright / no Tauri runtime).
 * Fails the process on the first hard error.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const errors = [];

function fail(msg) {
  errors.push(msg);
  console.error(`FAIL  ${msg}`);
}

function ok(msg) {
  console.log(`OK    ${msg}`);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === "target" || name === ".git") continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

// 1) Required project files
for (const rel of [
  "package.json",
  "src/App.tsx",
  "src/hooks/useDocumentSave.ts",
  "src/hooks/useLargeFileHydration.ts",
  "src/lib/ollama.ts",
  "src/lib/aiMemory.ts",
  "src-tauri/src/lib.rs",
]) {
  if (!existsSync(join(root, rel))) fail(`missing ${rel}`);
  else ok(`present ${rel}`);
}

// 2) No CogniStack module leftovers (imports / filenames).
// storage.ts may still scrub legacy settings keys — that is intentional migration.
const allowLegacyScrub = new Set([
  join(root, "src", "lib", "storage.ts").replace(/\\/g, "/").toLowerCase(),
]);
const srcFiles = walk(join(root, "src")).filter((p) =>
  [".ts", ".tsx", ".js", ".mjs", ".css", ".json"].includes(extname(p)),
);
const importBan = /from\s+['"][^'"]*cognistack[^'"]*['"]|require\(\s*['"][^'"]*cognistack/i;
const nameBan = /cognistack/i;
for (const file of srcFiles) {
  const base = basename(file);
  if (nameBan.test(base)) fail(`banned filename ${base}`);
  const norm = file.replace(/\\/g, "/").toLowerCase();
  if (allowLegacyScrub.has(norm)) continue;
  const text = readFileSync(file, "utf8");
  if (importBan.test(text)) fail(`banned cognistack import in ${file.slice(root.length + 1)}`);
  if (nameBan.test(text) && !norm.endsWith("storage.ts")) {
    // Allow the word only inside the legacy-key scrub list in storage.ts
    fail(`banned pattern cognistack in ${file.slice(root.length + 1)}`);
  }
}
ok(`scanned ${srcFiles.length} src files for CogniStack leftovers`);

// 3) package.json engines + smoke script
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (!pkg.engines?.node) fail("package.json missing engines.node");
else ok(`engines.node = ${pkg.engines.node}`);
if (!pkg.scripts?.smoke) fail("package.json missing scripts.smoke");
else ok("scripts.smoke present");

// 4) Dist optional (only after build)
if (existsSync(join(root, "dist", "index.html"))) {
  ok("dist/index.html present");
} else {
  console.log("SKIP  dist/index.html (run build first)");
}

if (errors.length) {
  console.error(`\nSmoke failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log("\nSmoke passed.");
