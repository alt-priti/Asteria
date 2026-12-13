#!/usr/bin/env node
/**
 * Check a downloaded source archive for every required file, the original
 * artwork and the complete star catalogue. Uses only Node.js built-ins, so it
 * works before `npm ci`. Usage:
 *
 *   node scripts/verify-source-zip.mjs asteria-source.zip
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { crc32, inflateRawSync } from "node:zlib";

// A minimal ZIP central-directory reader. The archive builder uses fflate, but
// verification must not depend on an installed package.
function readZip(buffer) {
  const bytes = Buffer.from(buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_558); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("End of central directory not found");
  const count = bytes.readUInt16LE(end + 10);
  let cursor = bytes.readUInt32LE(end + 16);
  const entries = new Map();
  for (let index = 0; index < count; index++) {
    if (bytes.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Invalid central directory");
    const method = bytes.readUInt16LE(cursor + 10);
    const expectedCrc = bytes.readUInt32LE(cursor + 16);
    const compressedSize = bytes.readUInt32LE(cursor + 20);
    const size = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const localOffset = bytes.readUInt32LE(cursor + 42);
    const name = bytes.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    if (bytes.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`Invalid local header for ${name}`);
    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const raw = bytes.subarray(start, start + compressedSize);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw);
    else throw new Error(`Unsupported compression method ${method} for ${name}`);
    if (data.length !== size) throw new Error(`Size mismatch for ${name}`);
    if (typeof crc32 === "function" && (crc32(data) >>> 0) !== expectedCrc) throw new Error(`CRC mismatch for ${name}`);
    entries.set(name, data);
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/verify-source-zip.mjs <asteria-source.zip>");
  process.exit(2);
}
const manifest = JSON.parse(await readFile(new URL("./source-assets.json", import.meta.url), "utf8"));
let archive;
try {
  archive = readZip(await readFile(file));
} catch (error) {
  console.error(`✗ ${file} is not a readable ZIP archive: ${error.message}`);
  process.exit(1);
}

const names = [...archive.keys()];
// Exact paths are required. A wrapper folder would make tools that look up
// "public/catalog.bin" report the asset as missing, so nesting is rejected.
const prefix = "";
const required = [
  "package.json", "package-lock.json", "README.md", ".env.example", "tsconfig.json",
  "src/app/page.tsx", "src/app/layout.tsx", "src/app/shell.css", "src/app/panels.css",
  "src/components/observatory.tsx", "src/sky/painter.ts", "src/sky/chart.json",
  "public/credits.txt", "ASSET-CHECKSUMS.txt",
  ...Object.keys(manifest.files),
];
let failed = 0;
for (const path of required) {
  if (archive.has(prefix + path)) continue;
  const nested = names.find(name => name.endsWith("/" + path));
  if (nested) {
    console.error(`✗ ${path} exists only at "${nested}" (must be at the archive root)`);
  } else {
    console.error(`✗ missing ${path}`);
  }
  failed++;
}
for (const [path, expected] of Object.entries(manifest.files)) {
  const data = archive.get(prefix + path);
  if (!data) continue;
  const sha256 = createHash("sha256").update(data).digest("hex");
  if (data.length !== expected.bytes || sha256 !== expected.sha256) {
    console.error(`✗ altered ${path} (${data.length} bytes, ${sha256})`);
    failed++;
  } else {
    console.log(`✓ ${path}  ${data.length.toLocaleString()} bytes  ${sha256.slice(0, 16)}…`);
  }
}
if (failed) {
  console.error(`\n✗ ${failed} problem(s) found in ${file}`);
  process.exit(1);
}
console.log(`\n✓ ${file}: ${names.length} entries, all required assets intact and unaltered`);
