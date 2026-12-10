// Sammelt deutsche UI-Texte aus ui/*.js und ui/index.html → tools/i18n-strings.json
// Aufruf: node tools/i18n-extract.cjs
const fs = require('fs'), path = require('path');
const ui = path.join(__dirname, '..', 'ui');
const out = new Set();
const keep = (t) => {
  t = t.replace(/\\n/g, '\n');
  if (!/[A-Za-zÄÖÜäöüß]{2}/.test(t)) return;
  if (/^[\w.#:/-]+$/.test(t) && !/[ÄÖÜäöüß]/.test(t) && !/^[A-ZÄÖÜ][a-zäöüß]+$/.test(t)) return; // Klassen, IDs, Befehle
  if (/^(\.|#|\[|\/|\\|ub\.|data-|https?:)/.test(t) || /=>|function\s*\(|\bconst\b|\{\s*$/.test(t)) return;
  if (/^[a-z_]+$/.test(t)) return;
  out.add(t.trim());
};
for (const f of fs.readdirSync(ui)) {
  if (!/\.(js|html)$/.test(f)) continue;
  const s = fs.readFileSync(path.join(ui, f), 'utf8');
  if (f.endsWith('.html')) {
    for (const m of s.matchAll(/>([^<>]*[A-Za-zÄÖÜäöü][^<>]*)</g)) keep(m[1]);
    for (const m of s.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g)) keep(m[1]);
    continue;
  }
  const code = s.replace(/^\s*\/\/.*$/gm, '');
  for (const m of code.matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*?)\1/g)) {
    if (m[1] === '`' && /\$\{[^}]*\$\{/.test(m[2])) continue;
    keep(m[2]);
  }
}
const list = [...out].filter(Boolean).sort();
fs.writeFileSync(path.join(__dirname, 'i18n-strings.json'), JSON.stringify(list, null, 1));
console.log(list.length);
