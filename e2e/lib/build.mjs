// Builds copies of both apps under e2e/.build, pointed at the test backend.
// The working folders are never touched. Dependencies are reinstalled only
// when a lockfile changes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const SKIP = new Set(['node_modules', '.next', '.expo', 'dist', 'ios', 'android']);

function sh(cmd, args, cwd, env = {}) {
  try {
    execFileSync(cmd, args, { cwd, env: { ...process.env, CI: '1', ...env }, stdio: 'pipe', maxBuffer: 1 << 28 });
  } catch (e) {
    throw new Error(`${cmd} ${args.join(' ')} failed in ${cwd}\n${String(e.stdout).slice(-3000)}\n${String(e.stderr).slice(-3000)}`);
  }
}

function copy(src, dst, overlay) {
  mkdirSync(dst, { recursive: true });
  for (const f of readdirSync(dst)) if (f !== 'node_modules' && f !== '.lock') rmSync(join(dst, f), { recursive: true, force: true });
  for (const f of readdirSync(src)) {
    if (SKIP.has(f) || /^\.env(\.|$)/.test(f)) continue; // never copy real keys into a test build
    cpSync(join(src, f), join(dst, f), { recursive: true });
  }
  if (overlay) cpSync(overlay, dst, { recursive: true });
}

function install(dir, extra = []) {
  const hash = createHash('sha256').update(readFileSync(join(dir, 'package-lock.json'))).update(extra.join()).digest('hex');
  const stamp = join(dir, '.lock');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === hash) return;
  console.log(`  installing ${basename(dir)} dependencies`);
  sh('npm', ['ci', '--no-audit', '--no-fund'], dir);
  if (extra.length) sh('npm', ['i', '--no-save', '--no-audit', '--no-fund', ...extra], dir);
  writeFileSync(stamp, hash);
}

export function buildApp(root, out, env) {
  const dir = join(out, 'app');
  copy(join(root, 'callusta-app'), dir, join(root, 'e2e/app-overlay'));
  install(dir, ['react-dom@19.3.0', 'react-native-web@^0.21.4']);
  sh('npx', ['expo', 'export', '-p', 'web', '--clear'], dir, env);
  return join(dir, 'dist');
}

export function buildWeb(root, out, env) {
  const dir = join(out, 'web');
  copy(join(root, 'callusta-backoffice'), dir);
  install(dir);
  sh('npm', ['run', 'build'], dir, env);
  return dir;
}
