// Saubere Listentexte: Markdown-Reste raus, #tags und (von …) als kleine Marken
(function () {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function parts(text) {
    let t = String(text || '');
    const tags = [], src = [];
    t = t.replace(/\(von ([^)]+)\)/g, (_, w) => { src.push(w.trim()); return ''; });
    t = t.replace(/(^|\s)#([\p{L}\d_/-]+)/gu, (_, sp, w) => { tags.push(w); return sp; });
    t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (_, p) => p.split('/').pop().replace(/\.md$/, ''));
    t = t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1').replace(/`([^`]+)`/g, '$1');
    t = t.replace(/\s{2,}/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
    return { t, tags, src };
  }
  const plain = (text) => parts(text).t;
  function into(node, text) {
    const p = parts(text);
    node.textContent = p.t;
    for (const g of p.tags.slice(0, 3)) node.append(el('span', 'pchip', g));
    for (const s of p.src.slice(0, 1)) node.append(el('span', 'pchip src', s));
    return node;
  }
  window.UBPretty = { plain, into };
})();
