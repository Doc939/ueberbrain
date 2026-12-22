// Ordo – W16 Start-Klang (Rami 21.12.): eigene Audiodatei beim Öffnen abspielen.
// Die Datei liegt im App-Datenordner; seit W37 zusätzlich als Kopie in Privat/Ordo-Mobil (für Ordo Mobil).
(function () {
  const { invoke } = window.__TAURI__.core;
  const ON = 'ordo.sound.on', VOL = 'ordo.sound.vol';
  const isOn = () => localStorage.getItem(ON) !== '0';
  const vol = () => Math.max(0, Math.min(1, +(localStorage.getItem(VOL) ?? 0.6)));
  let url = null;
  async function load() {
    if (url) return url;
    const r = await invoke('sound_get').catch(() => null);
    if (!r) return null;
    const [ext, data] = r;
    url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: ext === 'mp3' ? 'audio/mpeg' : ext === 'm4a' ? 'audio/mp4' : 'audio/' + ext }));
    return url;
  }
  let cur = null;
  async function play() {
    const u = await load();
    if (!u) return false;
    cur?.pause();
    cur = new Audio(u);
    cur.volume = vol();
    try { await cur.play(); return true; }
    catch (_) {
      // Falls der Browser ohne Klick nicht abspielen darf: beim ersten Klick nachholen
      const once = () => { cur?.play().catch(() => {}); };
      window.addEventListener('pointerdown', once, { once: true });
      return false;
    }
  }
  async function setFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const data = Array.from(new Uint8Array(await file.arrayBuffer()));
    await invoke('sound_set', { ext, data });
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  async function clear() { await invoke('sound_clear'); if (url) URL.revokeObjectURL(url); url = null; }
  // Einstellungen: eine Zeile mit An/Aus, Lautstärke, Datei, Probehören
  function settingsControl() {
    const box = document.createElement('div');
    box.className = 'sndrow';
    const mk = (t, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small' + (cls ? ' ' + cls : ''); b.textContent = t; return b; };
    const sw = mk(isOn() ? 'An' : 'Aus', isOn() ? 'primary' : '');
    sw.title = 'Start-Klang an/aus';
    sw.onclick = () => { localStorage.setItem(ON, isOn() ? '0' : '1'); sw.textContent = isOn() ? 'An' : 'Aus'; sw.classList.toggle('primary', isOn()); };
    const range = document.createElement('input');
    range.type = 'range'; range.min = '0'; range.max = '100'; range.value = String(Math.round(vol() * 100));
    range.title = 'Lautstärke';
    range.oninput = () => { localStorage.setItem(VOL, String(range.value / 100)); if (cur) cur.volume = vol(); };
    const pick = document.createElement('input');
    pick.type = 'file'; pick.accept = '.mp3,.wav,.ogg,.m4a,audio/*'; pick.hidden = true;
    const choose = mk('Datei wählen');
    const name = document.createElement('span');
    name.className = 'muted small';
    invoke('sound_get').then((r) => { name.textContent = r ? 'Eigene Datei (' + r[0].toUpperCase() + ')' : 'Keine Datei'; }).catch(() => {});
    choose.onclick = () => pick.click();
    pick.onchange = async () => {
      const f = pick.files?.[0]; if (!f) return;
      try { await setFile(f); name.textContent = f.name; window.UBPanels?.toast('Start-Klang gespeichert'); } catch (e) { window.UBPanels?.toast(String(e), true); }
    };
    const test = mk('▶');
    test.title = 'Probehören';
    test.onclick = async () => { if (!(await play())) window.UBPanels?.toast('Noch keine Datei gewählt', true); };
    box.append(sw, range, choose, test, name, pick);
    return box;
  }
  window.OrdoSound = { play, setFile, clear, settingsControl };
  // ---------- Start-Animation im Takt des Klangs (Rami 21.12.) ----------
  // Ablauf auf 5 Schläge: Kern → Bahn + Punkt → Runde 1 → Runde 2 → Zoom durch den Punkt → Ordo
  const DEF = [0.34, 1.02, 1.78, 2.48, 3.10];
  function beats(buf) {
    const d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.round(sr * 0.02), env = [];
    for (let i = 0; i < d.length; i += win) { let q = 0; const e = Math.min(i + win, d.length); for (let j = i; j < e; j++) q += d[j] * d[j]; env.push(Math.sqrt(q / win)); }
    const fl = env.map((v, i) => (i ? Math.max(0, v - env[i - 1]) : 0)), mx = Math.max(...fl) || 1;
    const out = [];
    for (let i = 2; i < fl.length - 2; i++) {
      if (fl[i] < 0.6 * mx || fl[i] < Math.max(fl[i - 1], fl[i + 1], fl[i - 2], fl[i + 2])) continue;
      const t = i * 0.02;
      if (!out.length || t - out[out.length - 1] >= 0.5) out.push(t);
      if (out.length === 5) break;
    }
    if (out.length === 5) return out;
    const k = Math.min(buf.duration, 6) / 4.2;
    return DEF.map((t) => t * k);
  }
  function intro() {
    const sp = document.getElementById('splash');
    if (!sp) return;
    if (window.__ordoBlock || location.hash.startsWith('#block=')) { sp.remove(); return; } // Fix 22.12.: Baustein-Fenster ohne Startanimation
    const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const done = () => { if (!sp.isConnected) return; sp.classList.add('out'); setTimeout(() => sp.remove(), 450); };
    if (quick) { sp.classList.remove('hold'); setTimeout(done, 150); return; }
    let started = false;
    const go = (B, clock) => {
      if (started) return; started = true;
      const svg = sp.querySelector('svg'), sk = sp.querySelector('.sk'), sb = sp.querySelector('.sb'), dot = sp.querySelector('.sp'), name = sp.querySelector('.sname');
      const at = (t) => Math.max(0, (t - clock()) * 1000);
      sk.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.12)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 380, delay: at(B[0] - 0.16), fill: 'forwards', easing: 'ease-out' });
      sb.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: (B[1] - B[0]) * 1000, delay: at(B[0]), fill: 'forwards', easing: 'ease-out' });
      dot.animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1.35)', offset: 0.6 }, { opacity: 1, transform: 'scale(1)' }], { duration: 300, delay: at(B[1] - 0.1), fill: 'forwards' });
      name.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: at(B[1]), fill: 'forwards' });
      // zwei Runden: jede endet genau auf einem Schlag
      const pos = (a) => { dot.setAttribute('cx', (70 + 48 * Math.cos(a)).toFixed(2)); dot.setAttribute('cy', (70 - 18 * Math.sin(a)).toFixed(2)); };
      const spin = () => {
        const t = clock();
        if (t < B[1]) return requestAnimationFrame(spin);
        // W22: gleichmäßig kreisen (~1 Runde/Sek., ganze Runden), Zoom erst die letzten ~0,4 s
        const Z = Math.max(B[1] + 0.8, B[4] - 0.4), laps = Math.max(1, Math.round(Z - B[1]));
        if (t < Z) { pos(((t - B[1]) / (Z - B[1])) * laps * 2 * Math.PI); return requestAnimationFrame(spin); }
        pos(0);
        zoom();
      };
      // Zoom durch den Punkt auf die ganze Fläche, auf dem letzten Schlag öffnet sich Ordo
      const zoom = () => {
        const r = dot.getBoundingClientRect(), s = svg.getBoundingClientRect();
        svg.style.transformOrigin = `${r.left + r.width / 2 - s.left}px ${r.top + r.height / 2 - s.top}px`;
        const len = Math.max(0.3, B[4] - clock()) * 1000;
        name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
        svg.animate([{ transform: 'scale(1)' }, { transform: 'scale(6)' }], { duration: len, fill: 'forwards', easing: 'cubic-bezier(.55,0,.9,.4)' });
        // scharfe Kreisfläche wächst aus dem Punkt über den ganzen Bildschirm
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const fill = document.createElement('div');
        fill.className = 'spfill';
        fill.style.background = getComputedStyle(dot).fill || '#ffb887';
        sp.append(fill);
        fill.animate([{ clipPath: `circle(${r.width / 2}px at ${cx}px ${cy}px)` }, { clipPath: `circle(${Math.hypot(innerWidth, innerHeight)}px at ${cx}px ${cy}px)` }], { duration: len, fill: 'forwards', easing: 'cubic-bezier(.6,0,.85,.35)' });
        setTimeout(done, len);
      };
      sp.classList.remove('hold');
      requestAnimationFrame(spin);
    };
    const silent = () => { const t0 = performance.now(); go(DEF.map((t) => t * 0.55), () => (performance.now() - t0) / 1000); };
    if (!isOn()) return silent();
    const wait = setTimeout(silent, 1200); // Klang braucht zu lange → ohne Ton weiter
    (async () => {
      const r = await invoke('sound_get').catch(() => null);
      if (!r || started) { clearTimeout(wait); return silent(); }
      const ac = new AudioContext();
      const buf = await ac.decodeAudioData(new Uint8Array(r[1]).buffer).catch(() => null);
      if (ac.state === 'suspended') await Promise.race([ac.resume(), new Promise((z) => setTimeout(z, 150))]);
      if (!buf || ac.state !== 'running' || started) { clearTimeout(wait); return silent(); }
      clearTimeout(wait);
      const g = ac.createGain(); g.gain.value = vol(); g.connect(ac.destination);
      const src = ac.createBufferSource(); src.buffer = buf; src.connect(g);
      const T0 = ac.currentTime + 0.05;
      src.start(T0);
      src.onended = () => ac.close().catch(() => {});
      go(beats(buf), () => ac.currentTime - T0);
    })();
  }
  intro();

})();
