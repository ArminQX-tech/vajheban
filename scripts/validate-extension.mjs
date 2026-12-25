/**
 * Static MV3 validation for `dist-extension/`.
 * Exits non-zero when the built extension cannot be loaded safely.
 *
 * Run after `vite build --config vite.config.extension.ts` and the content
 * script build (`npm run build:extension` does both).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist-extension");

const problems = [];
const facts = [];

const fail = (message) => problems.push(message);
const fact = (message) => facts.push(message);

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

function sizeOf(relative) {
  const file = path.join(dist, relative);
  if (!existsSync(file)) return 0;
  return statSync(file).size;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function requireFile(relative, label = relative) {
  const file = path.join(dist, relative);
  if (!existsSync(file)) {
    fail(`missing ${label} (expected ${relative})`);
    return null;
  }
  if (!statSync(file).isFile()) {
    fail(`${label} is not a file (expected ${relative})`);
    return null;
  }
  return file;
}

function walk(dir, predicate) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, predicate));
    else if (predicate(full)) out.push(full);
  }
  return out;
}

function checkPng(relative, expectedSize) {
  const file = requireFile(relative);
  if (!file) return;
  const buffer = readFileSync(file);
  if (buffer.length < 24 || buffer.readUInt32BE(0) !== 0x89504e47) {
    fail(`${relative} is not a PNG (Chrome rejects favicon/ICO icons)`);
    return;
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width !== expectedSize || height !== expectedSize) {
    fail(`${relative} is ${width}×${height}, expected ${expectedSize}×${expectedSize}`);
  }
}

if (!existsSync(dist)) {
  console.error(
    `✗ ${path.relative(root, dist)} does not exist. Run npm run build:extension first.`,
  );
  process.exit(1);
}

// 1. Manifest shape ---------------------------------------------------------
const manifestPath = requireFile("manifest.json");
if (!manifestPath) {
  console.error("✗ manifest.json is missing; nothing else can be validated.");
  process.exit(1);
}

let manifest;
try {
  manifest = readJson(manifestPath);
} catch (error) {
  console.error(`✗ manifest.json is not valid JSON: ${error.message}`);
  process.exit(1);
}

if (manifest.manifest_version !== 3) fail("manifest_version must be 3");
for (const field of ["name", "version", "description"]) {
  if (typeof manifest[field] !== "string" || !manifest[field].trim()) {
    fail(`manifest.${field} must be a non-empty string`);
  }
}
if (!/^\d+(\.\d+){0,3}$/.test(String(manifest.version))) {
  fail(`manifest.version "${manifest.version}" is not a Chrome version string`);
}

if (manifest.background?.type !== "module") {
  fail('manifest.background.type must be "module" (ESM service worker)');
}
if (!manifest.background?.service_worker) {
  fail("manifest.background.service_worker is required");
}
if (!manifest.action?.default_popup) {
  fail("manifest.action.default_popup is required");
}
if (!manifest.options_ui?.page) {
  fail("manifest.options_ui.page is required");
}

const ALLOWED_PERMISSIONS = new Set(["storage", "contextMenus"]);
const permissions = Array.isArray(manifest.permissions) ? manifest.permissions : [];
for (const permission of permissions) {
  if (!ALLOWED_PERMISSIONS.has(permission)) {
    fail(`unexpected permission "${permission}" — declare it in ALLOWED_PERMISSIONS only if used`);
  }
}
for (const required of ALLOWED_PERMISSIONS) {
  if (!permissions.includes(required)) fail(`missing "${required}" permission`);
}

// Translation runs in the service worker against user-configurable,
// OpenAI-compatible chat-completions endpoints, so the wildcard HTTPS origin is
// required; localhost entries cover self-hosted routers.
const ALLOWED_HOST_PERMISSIONS = new Set([
  "https://*/*",
  "http://localhost/*",
  "http://127.0.0.1/*",
]);
const hostPermissions = Array.isArray(manifest.host_permissions) ? manifest.host_permissions : [];
if (!hostPermissions.includes("https://*/*")) {
  fail("host_permissions must include https://*/* for configured chat-completions endpoints");
}
for (const host of hostPermissions) {
  if (!ALLOWED_HOST_PERMISSIONS.has(host)) {
    fail(`unexpected host_permission "${host}" — add it to ALLOWED_HOST_PERMISSIONS only if used`);
  }
}

// 2. Referenced files exist -------------------------------------------------
const iconSizes = ["16", "32", "48", "128"];
if (!manifest.icons || typeof manifest.icons !== "object") {
  fail("manifest.icons is required");
} else {
  for (const size of iconSizes) {
    if (!manifest.icons[size]) fail(`manifest.icons.${size} is required`);
  }
  for (const [size, relative] of Object.entries(manifest.icons)) {
    checkPng(relative, Number(size));
  }
}
for (const [size, relative] of Object.entries(manifest.action?.default_icon ?? {})) {
  checkPng(relative, Number(size));
}

requireFile(manifest.action?.default_popup, "action.default_popup");
requireFile(manifest.options_ui?.page, "options_ui.page");
requireFile(manifest.background?.service_worker, "background.service_worker");

const contentScripts = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];
if (!contentScripts.length) fail("manifest.content_scripts must register the content script");
for (const [index, entry] of contentScripts.entries()) {
  if (!Array.isArray(entry.matches) || !entry.matches.length) {
    fail(`content_scripts[${index}].matches is empty`);
  } else if (
    entry.matches.some((pattern) => !/^https?:\/\//.test(pattern) && pattern !== "<all_urls>")
  ) {
    fail(`content_scripts[${index}].matches must be http(s) patterns`);
  }
  for (const file of entry.js ?? []) requireFile(file, `content_scripts[${index}].js`);
  for (const file of entry.css ?? []) requireFile(file, `content_scripts[${index}].css`);
}

const webAccessible = Array.isArray(manifest.web_accessible_resources)
  ? manifest.web_accessible_resources
  : [];
for (const entry of webAccessible) {
  for (const file of entry.resources ?? []) {
    if (file.includes("*")) continue;
    requireFile(file, "web_accessible_resources");
  }
}

// 3. No remote or inline code ----------------------------------------------
const csp = manifest.content_security_policy?.extension_pages;
if (typeof csp !== "string") {
  fail("manifest.content_security_policy.extension_pages should be explicit");
} else {
  if (!/script-src\s+'self'/.test(csp)) fail("CSP script-src must be 'self'");
  if (/unsafe-eval|unsafe-inline|https?:/i.test(csp)) {
    fail(`CSP weakens MV3 rules: ${csp}`);
  }
}

const htmlFiles = ["popup.html", "index.html", "print.html"];
for (const relative of htmlFiles) {
  const file = requireFile(relative);
  if (!file) continue;
  const html = readFileSync(file, "utf8");

  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) {
    fail(`${relative} contains an inline <script> (MV3 CSP blocks it)`);
  }
  if (/<script[^>]*src=["'](?:https?:)?\/\//i.test(html)) {
    fail(`${relative} loads a remote script`);
  }
  if (/<(?:link|img)[^>]*(?:href|src)=["'](?:https?:)?\/\//i.test(html)) {
    fail(`${relative} references a remote link/image`);
  }
  if (/(?:src|href)=["']\/[^/]/.test(html)) {
    fail(`${relative} uses absolute / paths; base must stay relative`);
  }
  if (/fonts\.(?:googleapis|gstatic)\.com/i.test(html)) {
    fail(`${relative} loads a remote font`);
  }
}

const cssFiles = walk(dist, (file) => file.endsWith(".css"));
for (const file of cssFiles) {
  const css = readFileSync(file, "utf8");
  const relative = path.relative(dist, file);
  if (/@import\s+(?:url\(\s*)?["']?(?:https?:)?\/\//i.test(css)) {
    fail(`${relative} imports remote CSS`);
  }
  if (/url\(\s*["']?(?:https?:)?\/\//i.test(css)) {
    fail(`${relative} references a remote asset`);
  }
  if (/fonts\.(?:googleapis|gstatic)\.com/i.test(css)) {
    fail(`${relative} loads a remote font`);
  }
}

// 3b. Self-hosted fonts are wired into the built CSS -----------------------
// Emitting .woff2 files is not enough: if the @font-face rules were
// tree-shaken out, the extension silently falls back to system fonts.
const fontFiles = walk(dist, (file) => file.endsWith(".woff2"));
if (!fontFiles.length) {
  fail("no self-hosted .woff2 font bundles were emitted under dist-extension/assets/");
}

const fontFamilies = new Set();
const referencedWoff2 = new Set();
let fontFaceCount = 0;

for (const file of cssFiles) {
  const css = readFileSync(file, "utf8");
  const relative = path.relative(dist, file).replace(/\\/g, "/");

  for (const block of css.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
    fontFaceCount += 1;
    const body = block[1] ?? "";

    const familyMatch = body.match(/font-family\s*:\s*([^;}]+)/i);
    if (familyMatch?.[1]) {
      fontFamilies.add(familyMatch[1].trim().replace(/^["']|["']$/g, ""));
    }

    const urls = [...body.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi)].map((match) =>
      String(match[2] ?? "").trim(),
    );
    const woff2Urls = urls.filter((url) => /\.woff2(?:[?#].*)?$/i.test(url));

    if (!woff2Urls.length) {
      fail(`${relative} has an @font-face without a local .woff2 source`);
      continue;
    }

    for (const url of woff2Urls) {
      if (/^(?:https?:)?\/\//i.test(url) || url.startsWith("data:")) {
        fail(`${relative} @font-face points at a non-local .woff2 source: ${url}`);
        continue;
      }

      const asset = path.resolve(path.dirname(file), url.split(/[?#]/)[0]);
      if (!existsSync(asset) || !statSync(asset).isFile() || statSync(asset).size === 0) {
        fail(`${relative} @font-face references a missing or empty font asset: ${url}`);
        continue;
      }

      referencedWoff2.add(path.relative(dist, asset).replace(/\\/g, "/"));
    }
  }
}

if (!fontFaceCount) {
  fail("built CSS contains no @font-face rules — self-hosted fonts were dropped");
}
if (!referencedWoff2.size) {
  fail("built CSS does not reference any emitted .woff2 font assets");
}
for (const family of ["DM Sans", "Vazirmatn"]) {
  if (!fontFamilies.has(family)) {
    fail(`built CSS is missing the self-hosted "${family}" @font-face family`);
  }
}

const jsFiles = walk(dist, (file) => file.endsWith(".js"));
if (!jsFiles.length) fail("no JavaScript bundles were emitted");
for (const file of jsFiles) {
  const source = readFileSync(file, "utf8");
  const relative = path.relative(dist, file);
  if (/\beval\s*\(/.test(source)) fail(`${relative} uses eval()`);
  if (/new\s+Function\s*\(/.test(source)) fail(`${relative} uses new Function()`);
  if (/\bimport\s*\(\s*["'](?:https?:)?\/\//.test(source)) {
    fail(`${relative} dynamically imports remote code`);
  }
  if (/\bfrom\s*["'](?:https?:)?\/\//.test(source)) {
    fail(`${relative} imports remote code`);
  }
}

// 4. Content script format --------------------------------------------------
const contentFile = requireFile("content.js");
if (contentFile) {
  const source = readFileSync(contentFile, "utf8").trim();
  if (/^(?:import|export)\b/m.test(source)) {
    fail("content.js contains top-level import/export (must be a classic IIFE)");
  }
  if (!/^(?:\(function|!function|\(\(\)|var\s)/.test(source)) {
    fail("content.js does not look like a self-executing IIFE bundle");
  }
  if (/\bassets\/[^"'`]+\.js/.test(source)) {
    fail("content.js references shared chunks instead of being self-contained");
  }
}

// 5. Deterministic names ----------------------------------------------------
for (const relative of [
  "manifest.json",
  "popup.html",
  "index.html",
  "print.html",
  "background.js",
  "content.js",
]) {
  requireFile(relative);
}

const allowedRootEntries = new Set([
  "manifest.json",
  "popup.html",
  "index.html",
  "print.html",
  "background.js",
  "content.js",
  "assets",
  "icons",
]);
for (const entry of readdirSync(dist)) {
  if (!allowedRootEntries.has(entry)) {
    fail(`unexpected entry at the dist-extension root: ${entry}`);
  }
}

// 6. Storage keys stay versioned -------------------------------------------
const storageKeys = new Set();
for (const file of jsFiles) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(/vocavault\.[a-zA-Z0-9.]+/g)) {
    if (match[0].endsWith(".")) continue;
    storageKeys.add(match[0]);
  }
}
const REQUIRED_KEYS = ["vocavault.words.v1", "vocavault.settings.v1", "vocavault.meta.v1"];
for (const key of REQUIRED_KEYS) {
  if (!storageKeys.has(key)) fail(`versioned storage key ${key} is missing from the bundles`);
}
for (const key of storageKeys) {
  if (!/^vocavault\.(?:words|settings|meta|print|installId)\.v\d+$/.test(key)) {
    fail(`unversioned or unknown storage key "${key}"`);
  }
}

// 7. Report ----------------------------------------------------------------
const manifestFacts = [
  `manifest v${manifest.manifest_version}`,
  `name: ${manifest.name}`,
  `version: ${manifest.version}`,
  `permissions: ${permissions.join(", ") || "(none)"}`,
];
fact(manifestFacts.join("\n  "));

for (const relative of [
  "manifest.json",
  "popup.html",
  "index.html",
  "print.html",
  "background.js",
  "content.js",
  ...cssFiles.map((file) => path.relative(dist, file).replace(/\\/g, "/")),
]) {
  fact(`${relative.padEnd(28)} ${formatBytes(sizeOf(relative))}`);
}
fact(
  `self-hosted fonts              ${fontFaceCount} @font-face rules, ${referencedWoff2.size} .woff2 referenced`,
);

const total = walk(dist, () => true).reduce((sum, file) => sum + statSync(file).size, 0);
fact(`total dist-extension/ size      ${formatBytes(total)}`);

console.log("VocaVault extension validation");
for (const line of facts) console.log(`  ${line}`);

if (problems.length) {
  console.error("\n✗ Validation failed:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log("\n✓ dist-extension/ passed all static MV3 checks.");
console.log("  Runtime proof still requires loading it unpacked in Chrome.");
