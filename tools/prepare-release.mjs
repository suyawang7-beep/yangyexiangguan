// Package only the runtime files required by Buzhi Island Winter 2026; never include DB/secrets/user data.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const RUNTIME_ROOTS = ['index.html', 'admin', 'ui-preview', 'assets', 'server', 'client'];
const FORBIDDEN = /(^|\/)(\.env[^/]*|node_modules|data|backups|test-results)(\/|$)|\.sqlite(?:-|$)|\.pem$|\.key$/i;
const ALLOWED_STATIC_DATA = new Set(['ui-preview/guide3d/data/islands.json']);

const hash = value => createHash('sha256').update(value).digest('hex');
const files = [];

function walk(target) {
  const info = statSync(target);
  if (info.isDirectory()) {
    for (const name of readdirSync(target)) walk(join(target, name));
    return;
  }
  const normalized = target.replaceAll('\\', '/');
  if (normalized === 'server/.env.example') return;
  if (!ALLOWED_STATIC_DATA.has(normalized) && FORBIDDEN.test(normalized)) {
    throw new Error('Private runtime file refused: ' + normalized);
  }
  files.push({ path: normalized, sha256: hash(readFileSync(target)), size: info.size });
}

for (const root of RUNTIME_ROOTS) {
  if (!existsSync(root)) throw new Error('Missing runtime root: ' + root);
  walk(root);
}
files.sort((a, b) => a.path.localeCompare(b.path));

const git = args => execFileSync('git', args, { encoding: 'utf8' }).trim();
const revision = git(['rev-parse', 'HEAD']);
const branch = git(['branch', '--show-current']);
const out = process.argv[2] || 'test-results/winter-release';
mkdirSync(out, { recursive: true });
const archiveName = 'buzhi-winter.tar.gz';
const archive = join(out, archiveName);
if (existsSync(archive)) throw new Error('Release archive already exists; choose a fresh output directory');

writeFileSync(join(out, 'files.txt'), files.map(f => f.path).join('\n') + '\n');
execFileSync('tar', ['-czf', archive, '-T', join(out, 'files.txt')]);

const manifest = {
  createdAt: new Date().toISOString(),
  revision,
  branch,
  dirty: git(['status', '--porcelain']).length > 0,
  archive: archiveName,
  archiveSha256: hash(readFileSync(archive)),
  files,
};
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(
  join(out, 'SHA256SUMS'),
  `${manifest.archiveSha256}  ${archiveName}\n${hash(readFileSync(join(out, 'manifest.json')))}  manifest.json\n`
);
console.log(JSON.stringify({ archive, revision, branch, dirty: manifest.dirty, sha256: manifest.archiveSha256, files: files.length }));
