// Vlastná stránka: heslo, dešifrovanie receptov, režim bez internetu, záloha, displej.
// Recepty sú v kucharka.enc: „KK1\0“, počet opakovaní (4 B), soľ (16 B), IV (12 B), AES-256-GCM.
{
const $ = s => document.querySelector(s), SUBOR = 'kucharka.enc?v=77bdeffe5743';
let hlaska = () => {};
// jazyk je spoločný s app.js (kk.jaz); prvý raz podľa zariadenia
const L = (sk, cz) => { let j = null; try { j = JSON.parse(localStorage.getItem('kk.jaz')) } catch {} return (j || (/^cs/i.test(navigator.language || '') ? 'cz' : 'sk')) === 'cz' ? cz : sk };

// kľúč ostáva v zariadení ako neexportovateľný, samotné heslo sa neukladá
const sklad = (rezim, co) => new Promise((ok, zle) => {
  const o = indexedDB.open('kucharka', 1); o.onupgradeneeded = () => o.result.createObjectStore('kluc'); o.onerror = () => zle(o.error);
  o.onsuccess = () => { const t = o.result.transaction('kluc', rezim), r = co(t.objectStore('kluc')); t.oncomplete = () => { o.result.close(); ok(r.result) }; t.onerror = t.onabort = () => zle(t.error) };
});
const enc = new TextEncoder;
async function zHesla(heslo, b) {
  const z = await crypto.subtle.importKey('raw', enc.encode(heslo.normalize('NFC').trim()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b.slice(8, 24), iterations: new DataView(b.buffer).getUint32(4) }, z, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
async function odomkni(k, b) {
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(24, 36), additionalData: b.slice(0, 24) }, k, b.slice(36)))) } catch { return null }
}
function prihlas(b) {
  $('nav').hidden = true;
  $('#app').innerHTML = `<form id="prihl" class="w" style="padding-block:14vh 40px"><h1 style="font-size:38px;font-weight:700">${L('Rodinná kuchárka', 'Rodinná kuchařka')}</h1><p class="mut">${L('Na tomto zariadení zadáš heslo len raz.', 'Na tomto zařízení zadáš heslo jen jednou.')}</p>
  <input type="text" name="username" autocomplete="username" value="kucharka" hidden><input class="pole" id="heslo" type="password" autocomplete="current-password" aria-label="Heslo" placeholder="Heslo" required>
  <button class="btn" id="otvor">${L('Otvoriť', 'Otevřít')}</button><p role="alert" id="chyba"></p></form>`;
  return new Promise(ok => $('#prihl').addEventListener('submit', async e => {
    e.preventDefault(); e.stopPropagation(); const t = $('#otvor'), ch = $('#chyba'); if (t.disabled) return;
    t.disabled = true; t.textContent = L('Otváram…', 'Otevírám…'); ch.textContent = '';
    const k = await zHesla($('#heslo').value, b), d = await odomkni(k, b);
    if (!d) { t.disabled = false; t.textContent = L('Otvoriť', 'Otevřít'); ch.textContent = L('Heslo nesedí, skús to znova.', 'Heslo nesedí, zkus to znovu.'); $('#heslo').select(); return }
    try { await sklad('readwrite', s => s.put(k, 'k')) } catch {}
    navigator.storage?.persist?.().catch(() => {}); $('nav').hidden = false; scrollTo(0, 0); ok(d);
  }));
}

// displej pri varení
let svieti = null, chce = false; try { chce = localStorage.getItem('kk.svetlo') === '1' } catch {}
async function svetlo(klik) {
  const ma = chce && location.hash.startsWith('#r-') && document.visibilityState === 'visible';
  if (!ma) { svieti?.release().catch(() => {}); svieti = null; return }
  if (svieti && !svieti.released) return;
  try { svieti = await navigator.wakeLock.request('screen') } catch { if (klik) { chce = false; hlaska(L('Zariadenie to teraz nepovolilo, možno je zapnutý úsporný režim.', 'Zařízení to teď nepovolilo, možná je zapnutý úsporný režim.')) } }
}

window.KK = {
  async data() {
    if (!window.crypto?.subtle) throw 'https';
    const r = await fetch(SUBOR); if (!r.ok) throw r.status; const b = new Uint8Array(await r.arrayBuffer());
    if (new TextDecoder().decode(b.slice(0, 3)) !== 'KK1') throw 'format';
    let k = null; try { k = await sklad('readonly', s => s.get('k')) } catch {}
    const d = k && await odomkni(k, b) || await prihlas(b); return [d.r, d.s, d.t, d.c];
  },
  recept: () => 'wakeLock' in navigator ? `<button type="button" class="btn b2 svetlo" data-kk="svetlo" aria-pressed="${chce}">${L('Nechať displej svietiť', 'Nechat displej svítit')}</button>` : '',
  nastavenia: () => `<section class="nast"><h2>Záloha</h2><p class="mut">${L('Poznámky, obľúbené a nákup sú len v tomto zariadení. Zálohou ich uchováš alebo prenesieš inam.', 'Poznámky, oblíbené a nákup jsou jen v tomto zařízení. Zálohou je uchováš nebo přeneseš jinam.')}</p><div class="akcie"><button type="button" class="btn b2" data-kk="uloz">${L('Uložiť zálohu', 'Uložit zálohu')}</button><button type="button" class="btn b2" data-kk="nacitaj">${L('Načítať zálohu', 'Načíst zálohu')}</button><button type="button" class="btn b2" data-kk="odhlas">${L('Zabudnúť heslo', 'Zapomenout heslo')}</button></div><input type="file" id="zaloha" accept="application/json,.json" hidden></section>`,
  hotovo(h) { hlaska = h; svetlo() }
};
const D = () => { try { return JSON.parse(localStorage.getItem('kk.D')) || {} } catch { return {} } };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-kk]'); if (!b) return; const a = b.dataset.kk;
  if (a === 'svetlo') { chce = !chce; await svetlo(true); try { localStorage.setItem('kk.svetlo', chce ? '1' : '0') } catch {} b.setAttribute('aria-pressed', chce) }
  if (a === 'uloz') {
    const n = new Date, f = new File([JSON.stringify({ kucharka: 1, D: D() })], `kucharka-zaloha-${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, 0)}-${String(n.getDate()).padStart(2, 0)}.json`, { type: 'application/json' });
    if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [f] })) return void navigator.share({ files: [f] }).catch(() => {});
    const u = URL.createObjectURL(f), l = document.createElement('a'); l.href = u; l.download = f.name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 9000);
  }
  if (a === 'nacitaj') $('#zaloha').click();
  if (a === 'odhlas') { if (b.dataset.isto) { try { await sklad('readwrite', s => s.delete('k')) } catch {} location.reload() } else { b.dataset.isto = 1; b.textContent = L('Naozaj zabudnúť?', 'Opravdu zapomenout?'); setTimeout(() => { delete b.dataset.isto; b.textContent = L('Zabudnúť heslo', 'Zapomenout heslo') }, 4000) } }
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'zaloha' || !e.target.files[0]) return;
  try {
    const z = JSON.parse(await e.target.files[0].text()); if (z.kucharka !== 1 || typeof z.D !== 'object') throw 0;
    const s = D(), n = {}; for (const c of ['oblubene', 'poznamky', 'nakup']) { n[c] = { ...s[c] }; for (const [k, v] of Object.entries(z.D[c] || {})) if (/^[\w-]{1,200}$/.test(k) && v && typeof v === 'object' && (!n[c][k] || (v.cas || 0) >= (n[c][k].cas || 0))) n[c][k] = v }
    localStorage.setItem('kk.D', JSON.stringify(n)); location.reload();
  } catch { hlaska(L('Toto nie je záloha kuchárky.', 'Toto není záloha kuchařky.')) } finally { e.target.value = '' }
});
addEventListener('hashchange', () => svetlo());
document.addEventListener('visibilitychange', () => svetlo());

// bez internetu + nová verzia na pozadí
if ('serviceWorker' in navigator) {
  const mal = !!navigator.serviceWorker.controller; let raz = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (mal && !raz) { raz = true; hlaska(L('Kuchárka má novú verziu.', 'Kuchařka má novou verzi.'), L('Načítať', 'Načíst'), () => location.reload()) } });
  navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}) })).catch(() => {});
}
}
