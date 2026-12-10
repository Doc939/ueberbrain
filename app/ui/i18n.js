// Überbrain – Sprache (DE/EN). Die Oberfläche ist auf Deutsch geschrieben; bei Englisch werden
// Texte, Platzhalter und Tooltips beim Erscheinen übersetzt (Wörterbuch: i18n-en.js).
// Notiz-Inhalte, Chat und Terminal (translate="no") bleiben unberührt.
(function () {
  const KEY = 'ub.lang';
  const lang = localStorage.getItem(KEY) || ((navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en');
  document.documentElement.lang = lang;
  const D = window.UBI18N_EN || { exact: {}, pat: [] };
  const pats = D.pat.map(([r, o]) => [new RegExp(r), o]);
  // Vorsilben wie „Fehler: …“, „Vault: …“
  const pre = Object.keys(D.exact).filter((k) => /[:·→]$/.test(k)).sort((a, b) => b.length - a.length);

  function tr(s) {
    const t = s.trim();
    if (!t || !/[A-Za-zÄÖÜäöüß]/.test(t)) return s;
    let out = D.exact[t];
    if (out == null) for (const [re, o] of pats) if (re.test(t)) { out = t.replace(re, o); break; }
    if (out == null) for (const k of pre) if (t.startsWith(k + ' ')) { out = D.exact[k] + t.slice(k.length); break; }
    if (out == null) return s;
    const a = s.match(/^\s*/)[0], b = s.match(/\s*$/)[0];
    return a + out + b;
  }
  const t = (s) => (lang === 'en' ? tr(s) : s);
  window.UBLang = { lang, t, set(l) { localStorage.setItem(KEY, l); location.reload(); } };
  if (lang !== 'en') return;

  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const skip = (n) => n.closest?.('[translate="no"], textarea, pre, code, .xterm, script, style');
  function walk(root) {
    if (root.nodeType === 3) {
      const p = root.parentElement;
      if (p && !skip(p)) { const v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; }
      return;
    }
    if (root.nodeType !== 1 || skip(root)) return;
    for (const a of ATTRS) if (root.hasAttribute(a)) { const v = root.getAttribute(a), n = tr(v); if (n !== v) root.setAttribute(a, n); }
    if (root.tagName === 'OPTION' || root.tagName === 'BUTTON' || root.tagName === 'INPUT') {
      if (root.type === 'button' || root.type === 'submit') { const n = tr(root.value); if (n !== root.value) root.value = n; }
    }
    for (const c of root.childNodes) walk(c);
  }
  const obs = new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') walk(m.target);
      else if (m.type === 'attributes') walk(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  const go = () => {
    walk(document.body);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const ti = document.querySelector('title');
    if (ti) ti.textContent = tr(ti.textContent);
  };
  document.body ? go() : document.addEventListener('DOMContentLoaded', go);
})();
