// Runs the Tauri CLI. For `build` it also adds the third-party notices to the
// installer and keeps this computer's folder names out of the program.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNotices } from './notices.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'node_modules/@tauri-apps/cli/tauri.js');
const run = (args, env = process.env) => {
  const { status, error } = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit', env });
  if (error) throw error;
  return status ?? 1;
};

const args = process.argv.slice(2);
if (args[0] !== 'build' || args.includes('--help') || args.includes('-h')) process.exit(run(args));

const outDir = path.join(root, 'src-tauri/target');
fs.mkdirSync(outDir, { recursive: true });
const notices = buildNotices(root);
fs.writeFileSync(path.join(outDir, 'THIRD-PARTY-NOTICES.txt'), notices.text);
// The MSI keeps the source file's name, so it needs the extension here.
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(outDir, 'LICENSE.txt'));
console.log(`Collected the licenses of ${notices.count} packages.`);

// Kept out of tauri.conf.json, where every cargo command would need the file.
const config = path.join(outDir, 'bundle-notices.json');
fs.writeFileSync(
  config,
  JSON.stringify({
    bundle: { resources: { 'target/THIRD-PARTY-NOTICES.txt': 'THIRD-PARTY-NOTICES.txt', 'target/LICENSE.txt': 'LICENSE.txt' } },
  }),
);

// Panic messages contain source paths. When several prefixes match, the last wins.
const home = os.homedir();
const remap = [
  [home, 'home'],
  [process.env.CARGO_HOME ?? path.join(home, '.cargo'), 'cargo'],
  [root, 'app'],
].map(([from, to]) => `--remap-path-prefix=${from}=${to}`);
const inherited = process.env.CARGO_ENCODED_RUSTFLAGS?.split('\x1f') ?? process.env.RUSTFLAGS?.split(/\s+/) ?? [];
const env = { ...process.env, CARGO_ENCODED_RUSTFLAGS: [...inherited.filter(Boolean), ...remap].join('\x1f') };

const started = Date.now();
const status = run(['build', '--config', config, ...args.slice(1)], env);
if (status !== 0) process.exit(status);

const isFresh = (file) => fs.statSync(file).mtimeMs >= started - 1000;
const built = ['release/app.exe', 'release/app'].map((f) => path.join(outDir, f)).filter((f) => fs.existsSync(f) && isFresh(f));
const web = fs
  .readdirSync(path.join(root, 'dist'), { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => path.join(f.parentPath, f.name));
const leaks = [...built, ...web].filter((file) => {
  const data = fs.readFileSync(file);
  return [home, home.replaceAll('\\', '/')].some((p) => data.includes(p) || data.includes(Buffer.from(p, 'utf16le')));
});
if (leaks.length > 0) {
  console.error(`\nDo not publish this build: it contains the path of your home folder.\n${leaks.join('\n')}`);
  process.exit(1);
}
