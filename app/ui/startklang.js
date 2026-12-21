// Ordo – W16 Start-Klang (Rami 21.12.): eigene Audiodatei beim Öffnen abspielen.
// Die Datei liegt nur im App-Datenordner (Rust sound_get/sound_set), nie im Vault oder Repo.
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
  // Beim Öffnen einmal abspielen
  if (isOn()) setTimeout(play, 400);
})();
