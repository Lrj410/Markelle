import { convertFileSrc } from "@tauri-apps/api/core";

/**
 * ACL-gated media URL. Served by the Rust `mklasset` protocol which calls
 * `ensure_allowed` on every request — closing a vault immediately stops loads.
 *
 * The URL shape is platform-specific: WebView2 (Windows) only routes custom
 * protocols through `http://<scheme>.localhost/...`; macOS/Linux use
 * `<scheme>://localhost/...`. `convertFileSrc` applies the right form for the
 * running platform — a hardcoded `mklasset://localhost` URL is never
 * intercepted on Windows, so every local image failed to load there.
 */
export function toGatedAssetUrl(absolutePath: string): string {
  // Decode at most once so `%20` never becomes `%2520` — repeated decoding would
  // corrupt real filenames that legitimately contain `%2F` / `%25`.
  const normalized = decodeOnce(absolutePath.replace(/\\/g, "/"));
  try {
    return convertFileSrc(normalized, "mklasset");
  } catch {
    // Non-Tauri contexts (unit tests, plain browser preview) keep the portable
    // form; the app itself always takes the platform-correct branch above.
    return `mklasset://localhost/${encodeURIComponent(normalized)}`;
  }
}

function decodeOnce(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

export function isGatedAssetUrl(href: string): boolean {
  return href.startsWith("mklasset:") || href.includes("mklasset.localhost");
}
