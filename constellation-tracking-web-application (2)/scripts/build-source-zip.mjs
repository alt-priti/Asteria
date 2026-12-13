#!/usr/bin/env node
/**
 * Build the complete, runnable source archive.
 *
 * Binary artwork and the star catalogue are read as bytes and stored without
 * compression. Their pinned sizes and SHA-256 digests are verified before and
 * after packaging, so a source export cannot silently drop or alter a public
 * asset. Run from the project root:
 *
 *   node scripts/build-source-zip.mjs
 */
import { createHash } from "node:crypto";
import { copyFile, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync, zipSync } from "fflate";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const toPosix = value => value.split(sep).join("/");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const manifestPath = "scripts/source-assets.json";
const manifest = JSON.parse(await readFile(join(root, manifestPath), "utf8"));
const updateAssets = process.argv.includes("--update-assets");

// Walk only source and public roots, never dependencies, builds, secrets or
// the generated archive itself.
const ignored = new Set(["node_modules", ".next", "__pycache__", ".git"]);
const ignoredFiles = new Set([".DS_Store", ".env"]);
const shouldSkip = path => path.endsWith(".log") || path.endsWith(".tsbuildinfo") ||
  path === "public/asteria-source.zip" || ignoredFiles.has(path.split("/").pop());

async function walk(directory) {
  const rows = [];
  for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) rows.push(...await walk(path));
    else if (!shouldSkip(path)) rows.push(path);
  }
  return rows;
}

const rootFiles = [
  "README.md", ".env.example", ".gitignore", "package.json", "package-lock.json",
  "drizzle.config.ts", "eslint.config.mjs", "next.config.ts", "postcss.config.mjs",
  "tsconfig.json", "next-env.d.ts",
];
const sourceFiles = [];
for (const directory of ["src", "public", "scripts"]) sourceFiles.push(...await walk(directory));
const files = Array.from(new Set([...rootFiles, ...sourceFiles])).sort();
for (const file of files) {
  const info = await stat(join(root, file));
  if (!info.isFile() || info.size === 0) throw new Error(`Required file is empty or missing: ${file}`);
}

const requiredAssets = Object.keys(manifest.files);
for (const file of requiredAssets) {
  if (!files.includes(file)) throw new Error(`Required public asset missing from export: ${file}`);
  const bytes = await readFile(join(root, file));
  const expected = updateAssets ? null : manifest.files[file];
  if (updateAssets) {
    manifest.files[file] = { bytes: bytes.length, sha256: digest(bytes) };
  } else {
    if (bytes.length !== expected.bytes) throw new Error(`${file}: expected ${expected.bytes} bytes, found ${bytes.length}`);
    if (digest(bytes) !== expected.sha256) throw new Error(`${file}: SHA-256 does not match the original asset`);
  }
  if (file.endsWith(".jpg") && !(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9)) {
    throw new Error(`${file}: invalid JPEG data`);
  }
}
if (updateAssets) await writeFile(join(root, manifestPath), JSON.stringify(manifest, null, 2) + "\n");

const catalog = await readFile(join(root, "public/catalog.bin"));
if (catalog.length % 24 !== 0) throw new Error("public/catalog.bin is not a whole number of 24-byte records");
const chart = JSON.parse(await readFile(join(root, "src/sky/chart.json"), "utf8"));
if (chart.bright.length + catalog.length / 24 !== chart.count) {
  throw new Error("catalog.bin and chart.json do not contain the complete star catalogue");
}
if (chart.figures.length !== 88) throw new Error("Constellation data is incomplete");

const checksums = [
  "ASTERIA SOURCE ARCHIVE — FILE INTEGRITY",
  "",
  "Verify this archive before running it:",
  "  node scripts/verify-source-zip.mjs asteria-source.zip",
  "",
  "Required public assets pinned to the original generated files:",
  ...requiredAssets.map(file => `${manifest.files[file].sha256}  ${manifest.files[file].bytes.toString().padStart(8)}  ${file}`),
  "",
  `Star catalogue records: ${chart.bright.length} bright/named + ${catalog.length / 24} streamed = ${chart.count}`,
  "Constellation figures: 88",
  "",
  "All files:",
];

const entries = {};
for (const file of files) {
  const bytes = new Uint8Array(await readFile(join(root, file)));
  checksums.push(`${digest(bytes)}  ${bytes.length.toString().padStart(8)}  ${file}`);
  const binary = /\.(jpg|jpeg|png|bin|woff2?)$/i.test(file);
  // Store every entry at the archive root. Do not add a wrapper folder: the
  // required public assets must appear at their exact project paths.
  entries[file] = [bytes, { level: binary ? 0 : 6, mtime: "2026-01-01T00:00:00Z" }];
}
const manifestText = new TextEncoder().encode(checksums.join("\n") + "\n");
entries["ASSET-CHECKSUMS.txt"] = [manifestText, { level: 6, mtime: "2026-01-01T00:00:00Z" }];

const archive = zipSync(entries, { mtime: "2026-01-01T00:00:00Z" });

// Reopen the produced bytes. This catches archive-level mistakes before the
// file is published, rather than after a user downloads it.
const reopened = unzipSync(archive);
for (const file of [...requiredAssets, "README.md", ".env.example", "package.json", "package-lock.json", "src/sky/chart.json"]) {
  if (!reopened[file]) throw new Error(`Verification failed: ${file} absent from archive root`);
}
for (const file of requiredAssets) {
  const bytes = reopened[file];
  if (digest(bytes) !== manifest.files[file].sha256) throw new Error(`Verification failed: ${file} changed inside archive`);
}
if (Object.keys(reopened).length !== files.length + 1) throw new Error("Verification failed: archive file count mismatch");

await writeFile(join(root, "public/asteria-source.zip"), archive);
await copyFile(join(root, "public/asteria-source.zip"), join(root, "asteria-source.zip"));
console.log(`✓ ${files.length + 1} entries, ${archive.length.toLocaleString()} bytes`);
console.log("✓ Public artwork and catalogue verified against pinned SHA-256 digests");
console.log(`✓ ${chart.count.toLocaleString()} catalog records and ${chart.figures.length} constellation figures`);
console.log("✓ Entries stored at exact project paths (no wrapper folder)");
console.log("✓ public/asteria-source.zip and asteria-source.zip written");
