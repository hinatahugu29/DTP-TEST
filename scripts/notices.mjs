// Collects the licenses of everything that can end up in the installer.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LICENSE_FILE = /^(licen[sc]e|copying|notice|unlicense|copyright)/i;

const readText = (file) => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();

const licenseTexts = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && LICENSE_FILE.test(f.name))
    .map((f) => readText(path.join(dir, f.name)))
    .filter(Boolean);

const MIT = (holder) => `MIT License

Copyright (c) ${holder}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const BSD3 = (holder) => `Copyright (c) ${holder}. All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

const npmPackages = (root) => {
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages;
  return Object.entries(lock)
    .filter(([key, p]) => key && !p.dev && fs.existsSync(path.join(root, key)))
    .map(([key, p]) => {
      const dir = path.join(root, key);
      const { author, homepage, license } = JSON.parse(readText(path.join(dir, 'package.json')));
      return {
        name: key.replace(/.*node_modules\//, ''),
        version: p.version,
        license: p.license ?? (typeof license === 'string' ? license : undefined),
        holder: (typeof author === 'string' ? author : author?.name)?.replace(/\s*[<(].*/, ''),
        url: homepage,
        texts: licenseTexts(dir),
      };
    });
};

const cargoPackages = (root) => {
  const args = ['metadata', '--format-version', '1', '--locked', '--manifest-path', path.join(root, 'src-tauri/Cargo.toml')];
  const host = /host: (.+)/.exec(execFileSync('rustc', ['-vV'], { encoding: 'utf8' }))[1].trim();
  const out = execFileSync('cargo', [...args, '--filter-platform', host], { encoding: 'utf8', maxBuffer: 1 << 30 });
  const { packages, workspace_members } = JSON.parse(out);
  return packages
    .filter((p) => !workspace_members.includes(p.id))
    .map((p) => ({
      name: p.name,
      version: p.version,
      license: p.license,
      holder: p.authors.map((a) => a.replace(/\s*<.*/, '')).join(', '),
      url: p.repository,
      texts: licenseTexts(path.dirname(p.manifest_path)),
    }));
};

/** Parts that no package manager lists. */
const EXTRA = [
  { name: 'Rust standard library', license: 'MIT OR Apache-2.0', holder: 'The Rust Project Contributors', url: 'https://github.com/rust-lang/rust', texts: [] },
  { name: 'Microsoft Edge WebView2 loader', license: 'BSD-3-Clause', holder: 'Microsoft Corporation', url: 'https://aka.ms/webview2', texts: [] },
];

export const buildNotices = (root) => {
  const packages = [...npmPackages(root), ...cargoPackages(root), ...EXTRA];
  const all = packages.flatMap((p) => p.texts);
  const standard = (marker) => all.filter((t) => marker.test(t)).sort((a, b) => a.length - b.length)[0];
  const APACHE = standard(/^\s*Apache License\s+Version 2\.0[\s\S]*END OF TERMS AND CONDITIONS/);
  const MPL = standard(/^Mozilla Public License Version 2\.0[\s\S]*Exhibit B/);

  // Some packages name a license but don't ship its text.
  const fallback = ({ name, license = '', holder }) => {
    const by = holder || `the ${name} authors`;
    if (/MIT/.test(license)) return MIT(by);
    if (/Apache-2\.0/.test(license) && APACHE) return `Copyright ${by}\n\n${APACHE}`;
    if (/MPL-2\.0/.test(license) && MPL) return MPL;
    if (/BSD-3-Clause/.test(license)) return BSD3(by);
    if (/0BSD|CC0/.test(license)) return `${license} (no notice required)`;
    throw new Error(`No license text for ${name} (${license || 'unknown license'}). Add it to scripts/notices.mjs.`);
  };

  // Packages sharing the exact same text are listed together above it.
  const groups = new Map();
  for (const p of packages) {
    for (const text of p.texts.length ? p.texts : [fallback(p)]) {
      const key = text.replace(/\s+/g, ' ');
      if (!groups.has(key)) groups.set(key, { text, users: new Set() });
      groups.get(key).users.add(`${[p.name, p.version].filter(Boolean).join(' ')} (${p.license ?? 'see below'})${p.url ? ` - ${p.url}` : ''}`);
    }
  }
  const line = '='.repeat(80);
  const sections = [...groups.values()].map(({ text, users }) => `${line}\n${[...users].sort().join('\n')}\n${line}\n\n${text}\n`);
  return {
    count: packages.length,
    text: `DTP Web Designer includes the third-party software and fonts below, some of\nwhich is only used to build it. Each part is under its own license.\n\n${sections.join('\n\n')}`,
  };
};
