#!/usr/bin/env node
// Validate a legacy letters_store export and write a checksum manifest.
//
// Usage:
//   LEGACY_EXPORT=path/to/export.json node scripts/migration/export-legacy.mjs
//   node scripts/migration/export-legacy.mjs --input export.json [--out-dir migration-output]
//   node scripts/migration/export-legacy.mjs --input export.json --validate-only
//
// Input: JSON array of { path, body_b64 } rows (also accepts { rows: [...] }).
// Output: <out-dir>/manifest.json + counts.json. The manifest contains paths,
// byte sizes and sha256 checksums only — never document bodies or emails.
// No database is read or written here; producing the export itself (from the
// legacy Supabase project / Vercel Blob) is a separate, approved step.

import fs from 'node:fs';
import path from 'node:path';
import { decodeRow, sha256Hex } from './transform.mjs';

function parseArgs(argv) {
  const args = { input: process.env.LEGACY_EXPORT, outDir: 'migration-output', validateOnly: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input') args.input = argv[++i];
    else if (argv[i] === '--out-dir') args.outDir = argv[++i];
    else if (argv[i] === '--validate-only') args.validateOnly = true;
    else if (argv[i] === '--help') args.help = true;
    else { console.error(`Unknown argument: ${argv[i]}`); process.exit(2); }
  }
  return args;
}

export function buildManifest(rows, sourceName) {
  const errors = [];
  const warnings = [];
  const counts = {};
  const manifestRows = [];
  const seen = new Set();
  const secretWarned = new Set();
  let totalBytes = 0;

  if (!Array.isArray(rows)) {
    return { errors: ['export is not a JSON array of rows'], warnings, manifest: null };
  }

  rows.forEach((row, index) => {
    const p = row?.path;
    if (typeof p !== 'string' || !p || p.startsWith('/') || p.includes('..') || p.includes('\\')) {
      errors.push(`row ${index}: invalid path ${JSON.stringify(p ?? null)}`);
      return;
    }
    if (seen.has(p)) errors.push(`row ${index}: duplicate path ${p}`);
    seen.add(p);

    if (row.body_b64 !== undefined && row.bodyB64 !== undefined) {
      warnings.push(`row ${index} (${p}): both body_b64 and bodyB64 present`);
    }
    const b64 = row.body_b64 ?? row.bodyB64;
    if (b64 !== undefined && (typeof b64 !== 'string' || !/^[A-Za-z0-9+/=\s]*$/.test(b64))) {
      errors.push(`row ${index} (${p}): body_b64 is not valid base64`);
      return;
    }
    if (b64 === undefined && row.body === undefined && row.data === undefined) {
      errors.push(`row ${index} (${p}): no body_b64/body/data field`);
      return;
    }

    if (p === 'push/vapid.json' || p.startsWith('password-resets/') || p.startsWith('users/')) {
      // Secret-bearing docs (VAPID private key, reset-token hashes,
      // scrypt passHashes). The manifest never contains bodies, but the
      // export file itself must be handled as a secret and deleted
      // after import. Warn once per prefix, not per row.
      const kind = p.split('/')[0];
      if (!secretWarned.has(kind)) {
        secretWarned.add(kind);
        warnings.push(`export contains secret-bearing ${kind}/ docs: store the export file as a secret, never commit/share it, delete after import`);
      }
    }
    const decoded = decodeRow(row);
    const bytes = decoded.bytes ?? Buffer.alloc(0);
    if (decoded.jsonError) warnings.push(`${p}: body is not valid JSON (${decoded.jsonError})`);
    const prefix = p.split('/')[0];
    counts[prefix] = (counts[prefix] ?? 0) + 1;
    totalBytes += bytes.length;
    manifestRows.push({ path: p, prefix, bytes: bytes.length, sha256: sha256Hex(bytes) });
  });

  manifestRows.sort((a, b) => a.path.localeCompare(b.path));
  const manifest = {
    version: 1,
    source: sourceName ? path.basename(sourceName) : null,
    exportedAt: new Date().toISOString(),
    total: manifestRows.length,
    totalBytes,
    counts,
    rows: manifestRows,
    // Checksum over the canonical "path sha256 bytes" lines, so any later
    // tampering/truncation of the export is detectable before import.
    manifestSha256: sha256Hex(manifestRows.map((r) => `${r.path} ${r.sha256} ${r.bytes}`).join('\n')),
  };
  return { errors, warnings, manifest };
}

/** Verify export rows against a manifest built earlier. Returns error strings. */
export function verifyAgainstManifest(rows, manifest) {
  const { errors, manifest: rebuilt } = buildManifest(rows, manifest?.source);
  if (errors.length) return errors;
  const problems = [];
  if (rebuilt.total !== manifest.total) {
    problems.push(`row count differs: manifest ${manifest.total}, export ${rebuilt.total}`);
  }
  if (rebuilt.manifestSha256 !== manifest.manifestSha256) {
    problems.push('manifest checksum mismatch: export contents differ from the manifest');
    const expected = new Map((manifest.rows ?? []).map((r) => [r.path, r.sha256]));
    for (const r of rebuilt.rows) {
      if (!expected.has(r.path)) problems.push(`unexpected row not in manifest: ${r.path}`);
      else if (expected.get(r.path) !== r.sha256) problems.push(`checksum differs: ${r.path}`);
    }
    for (const p of expected.keys()) {
      if (!rebuilt.rows.some((r) => r.path === p)) problems.push(`row missing from export: ${p}`);
    }
  }
  return problems;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input) {
    console.error('Set LEGACY_EXPORT or pass --input <export.json> [--out-dir dir] [--validate-only]');
    process.exit(args.help ? 0 : 2);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(args.input, 'utf8'));
  } catch (err) {
    console.error(`Cannot read/parse ${args.input}: ${err.message}`);
    process.exit(2);
  }
  const rows = Array.isArray(parsed) ? parsed : parsed?.rows;
  const { errors, warnings, manifest } = buildManifest(rows, args.input);

  for (const w of warnings) console.warn(`warning: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`error: ${e}`);
    console.error(`Export validation FAILED with ${errors.length} error(s). Nothing written.`);
    process.exit(1);
  }

  console.log(`Validated ${manifest.total} rows (${manifest.totalBytes} bytes) from ${path.basename(args.input)}`);
  console.log('Counts by prefix:', JSON.stringify(manifest.counts));
  console.log(`manifestSha256: ${manifest.manifestSha256}`);

  if (!args.validateOnly) {
    fs.mkdirSync(args.outDir, { recursive: true });
    fs.writeFileSync(path.join(args.outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    fs.writeFileSync(
      path.join(args.outDir, 'counts.json'),
      JSON.stringify({ total: manifest.total, counts: manifest.counts, manifestSha256: manifest.manifestSha256 }, null, 2) + '\n',
    );
    console.log(`Wrote ${path.join(args.outDir, 'manifest.json')} and counts.json`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
