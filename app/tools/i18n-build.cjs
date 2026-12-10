// Baut ui/i18n-en.js aus tools/en*.txt (Übersetzungen DE → EN). Aufruf: node tools/i18n-build.cjs
const fs = require('fs'), path = require('path');
const dict = {}, manual = new Set();
for (const f of fs.readdirSync(__dirname).filter((f) => /^en\d+\.txt$/.test(f)).sort()) {
  const s = fs.readFileSync(path.join(__dirname, f), 'utf8');
  const j = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  if (f === 'en9.txt') Object.keys(j).forEach((k) => manual.add(k.trim())); // Handkorrekturen
  Object.assign(dict, j);
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exact = {}, pat = [];
for (let [de, en] of Object.entries(dict)) {
  de = de.trim(); en = String(en).trim();
  if (!de || de === en) continue;
  const vars = [...de.matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1]);
  if (!vars.length) { exact[de] = en; continue; }
  const parts = de.split(/\$\{[^}]*\}/);
  if (!manual.has(de) && parts.join('').replace(/[^A-Za-zÄÖÜäöüß]/g, '').length < 10) continue; // zu wenig fester Text: würde Nutzer-Inhalte treffen
  const re = '^' + parts.map(esc).join('(.+?)') + '$';
  let out = en, ok = true;
  out = out.replace(/\$\{([^}]*)\}/g, (_, v) => { const i = vars.indexOf(v); if (i < 0) ok = false; return '$' + (i + 1); });
  if (ok) pat.push([re, out]);
}
const js = '// Erzeugt von tools/i18n-build.cjs – nicht von Hand ändern\nwindow.UBI18N_EN = ' + JSON.stringify({ exact, pat }) + ';\n';
fs.writeFileSync(path.join(__dirname, '..', 'ui', 'i18n-en.js'), js);
console.log(Object.keys(exact).length, 'fest,', pat.length, 'Muster');
