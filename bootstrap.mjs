#!/usr/bin/env node
// ruflo-swarm bootstrap: download the packed skill from GitHub and unpack it into a project.
// Usage: node bootstrap.mjs [--dir <project-dir>] [--global] [--force] [--help]
// Zero dependencies. Requires Node 22.5+ (fetch, brotli, node:sqlite for the CLI itself).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const SKILL_NAME = 'ruflo-swarm';
const PACK_BASE = (process.env.SWARM_PACK_BASE || 'https://raw.githubusercontent.com/lccoull/ruflo-swarm/main').replace(/\/+$/, '');
const PARTS = 10;
const SHA256 = 'c3498f4f0c44d0ba972ba3f903bb341e3acfe441306f4f144a7e0717fdf06510';
const VERSION = '1.0.0';

const USAGE = `ruflo-swarm bootstrap

Downloads the packed ruflo-swarm skill (${VERSION}) from ${PACK_BASE} and unpacks it.

Usage: node bootstrap.mjs [options]

Options:
  --dir <dir>, --root <dir>   Project directory to install into (default: current directory)
  --global                    Install into $HOME/.agents/skills/${SKILL_NAME}
  --force                     Replace an existing installation
  --help                      Show this help

Files are written to <project>/.agents/skills/${SKILL_NAME}/ (or $HOME/.agents/skills/${SKILL_NAME}/ with --global).
`;

function die(message, code = 1) {
  console.error(`Error: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const opts = { dir: null, global: false, force: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--global' || a === '-g') opts.global = true;
    else if (a === '--force' || a === '-f') opts.force = true;
    else if (a === '--dir' || a === '--root' || a === '-d') {
      const val = argv[i + 1];
      if (!val || val.startsWith('--')) die(`--dir needs a directory value.\n\n${USAGE}`);
      opts.dir = val;
      i += 1;
    } else if (a.startsWith('--dir=') || a.startsWith('--root=')) {
      const val = a.slice(a.indexOf('=') + 1);
      if (!val) die(`--dir needs a directory value.\n\n${USAGE}`);
      opts.dir = val;
    } else {
      die(`Unknown option "${a}".\n\n${USAGE}`);
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  console.log(USAGE);
  process.exit(0);
}
if (opts.dir !== null && opts.global) die('Use either --dir <dir> or --global, not both.');

const base = opts.global ? (process.env.HOME || process.env.USERPROFILE || os.homedir()) : path.resolve(opts.dir !== null ? opts.dir : process.cwd());
if (!base) die('Could not determine the home directory for --global.');
const target = path.join(base, '.agents', 'skills', SKILL_NAME);
const resolvedTarget = path.resolve(target);

if (resolvedTarget === path.parse(resolvedTarget).root) die('Refusing to install into a filesystem root.');
const already = fs.existsSync(path.join(resolvedTarget, 'bin', 'swarm.mjs'));
if (fs.existsSync(resolvedTarget) && !opts.force) {
  if (already) {
    console.log(`${SKILL_NAME} is already installed at ${resolvedTarget}. Use --force to replace it.`);
    process.exit(0);
  }
  // An incomplete directory (for example one that only holds this bootstrap file) can be filled in safely.
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': `${SKILL_NAME}-bootstrap/${VERSION}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

let packed;
try {
  const parts = await Promise.all(
    Array.from({ length: PARTS }, (_, i) => fetchText(`${PACK_BASE}/pack/part-${String(i + 1).padStart(2, '0')}.txt`)),
  );
  packed = parts.map((p) => p.trim()).join('');
} catch (err) {
  die(`Could not download the package from ${PACK_BASE} (${err?.message || err}). Check the network connection and try again.`);
}

const digest = crypto.createHash('sha256').update(packed).digest('hex');
if (digest !== SHA256) die(`Checksum mismatch for the downloaded package (got ${digest}). Try again, or download the repo manually.`);

let files;
try {
  const json = zlib.brotliDecompressSync(Buffer.from(packed, 'base64')).toString('utf8');
  files = JSON.parse(json);
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('unexpected pack format');
} catch (err) {
  die(`Could not decode the downloaded package (${err?.message || err}).`);
}

let written = 0;
try {
  if (fs.existsSync(resolvedTarget) && opts.force) fs.rmSync(resolvedTarget, { recursive: true, force: true });
  for (const [rel, content] of Object.entries(files)) {
    if (typeof content !== 'string' || rel.startsWith('/') || rel.split('/').includes('..') || /^[A-Za-z]:/.test(rel)) {
      throw new Error(`unsafe pack entry "${rel}"`);
    }
    const dest = path.join(resolvedTarget, ...rel.split('/'));
    if (!path.resolve(dest).startsWith(resolvedTarget + path.sep)) throw new Error(`unsafe pack entry "${rel}"`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
    written += 1;
  }
  const binPath = path.join(resolvedTarget, 'bin', 'swarm.mjs');
  if (fs.existsSync(binPath)) fs.chmodSync(binPath, 0o755);
  const installPath = path.join(resolvedTarget, 'scripts', 'install.mjs');
  if (fs.existsSync(installPath)) fs.chmodSync(installPath, 0o755);
} catch (err) {
  die(`Install failed: ${err?.message || err}`);
}

const cli = opts.global
  ? path.join(resolvedTarget, 'bin', 'swarm.mjs')
  : path.join('.agents', 'skills', SKILL_NAME, 'bin', 'swarm.mjs');

console.log(`Installed ${SKILL_NAME} ${VERSION} to ${resolvedTarget} (${written} files).`);
console.log('');
if (opts.global) {
  console.log('Next steps:');
  console.log(`  1. Check your environment: node "${cli}" --root <project-dir> doctor`);
  console.log('  2. Run the CLI against a project with --root <project-dir> (or set SWARM_ROOT).');
} else {
  console.log('Next steps:');
  console.log(`  1. From the project root: node ${cli} doctor`);
  console.log(`  2. Start a swarm: node ${cli} init "<objective>" --accept "<criterion>"`);
  console.log(`  3. Optional dashboard: node ${cli} dashboard --port 4317`);
}
