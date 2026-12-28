{
const $ = (s, e = document) => e.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nrm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe');
const slug = s => s.replace(/_/g, '-');
const farba = f => /^#[0-9a-f]{6}$/i.test(f) ? f : '#546E7A';
const mnoz = (n, a, b, c) => n + ' ' + (n === 1 ? a : n > 1 && n < 5 ? b : c);
const MES = { sk: ['januári','februári','marci','apríli','máji','júni','júli','auguste','septembri','októbri','novembri','decembri'], cz: ['lednu','únoru','březnu','dubnu','květnu','červnu','červenci','srpnu','září','říjnu','listopadu','prosinci'] };
const RIM = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];

// ---------- trvalé údaje v zariadení (pohodlie: rozvarený recept, časovače, kópia spoločných údajov)
const lok = { get(k, d) { try { return JSON.parse(localStorage.getItem('kk.' + k)) ?? d } catch { return d } },
  set(k, v) { try { localStorage.setItem('kk.' + k, JSON.stringify(v)) } catch {} } };

// ---------- jazyk: slovenčina je hlavná, čo ešte nie je preložené, ostane po slovensky
let jaz = lok.get('jaz', null); if (jaz !== 'sk' && jaz !== 'cz') jaz = /^cs/i.test(navigator.language || '') ? 'cz' : 'sk';
const L = (sk, cz) => jaz === 'cz' ? cz : sk;
const ZNAK = { 'Použitie': 'Použití', 'Výber': 'Výběr' };   // značky v slovníku; ostatné sú rovnaké
const BEZNE = { vajcia: 'vejce', 'žĺtky': 'žloutky', bielky: 'bílky', mlieko: 'mléko', cesnak: 'česnek', 'cibuľa': 'cibule' };
const velke = t => t ? t[0].toUpperCase() + t.slice(1) : t;
// údaje v hlavičke receptu, od ktorých závisí výpočet (v oboch jazykoch)
const JE = { porcie: /^(Porcie|Porce)$/, vytaz: /^(Výťažnosť|Výtěžnost)$/, davka: /^(Porcie|Porce|Výťažnosť|Výtěžnost)$/, pecie: /Rúra|Pečenie|Trouba|Pečení/, zoznam: /Spolu|Pečenie|Varenie|Dusenie|Porcie|Výťažnosť|Celkem|Pečení|Vaření|Dušení|Porce|Výtěžnost/ };

// ---------- dáta kuchárky; KK = prístup na vlastnej stránke (heslo, záloha), v Claude chýba
const KK = window.KK; let TITUL = {}, DATA = null;
const KAT = [], POD = new Map, REC = new Map, KAP = new Map, HES = new Map, STI = new Map, CESTA = new Map, POUZ = new Map;

// ---------- vykreslenie textu; q = prepočet, inak len bezpečné značky
const holy = ns => ns.map(n => typeof n === 'string' ? n : n[0] === 't' || n[0] === 'k' ? n[1] : n[0] === 'r' ? (REC.get(n[1])?.nazov ?? '') : holy(n.slice(n[0] === 's' ? 2 : 1))).join('');
// c = {i, gi, gs}: množstvá v surovinách sú tlačidlá, ktorými sa zadá, koľko mám
function T(ns, f = 1, c = null) {
  return ns.map(n => {
    if (typeof n === 'string') return esc(n);
    const z = n[0];
    if (z === 'q') { const g = c ? c.gi[c.i++] : null, t = esc(prepocet(holy(n.slice(1)), f)); return g == null ? '<b>' + t + '</b>' : `<button type="button" class="mn${c.mam.has(g) ? ' mam' : ''}" data-mn="${g}" title="${L('Zadať, koľko mám', 'Zadat, kolik mám')}">${(c.vaj += vajGram(c.gs[g], holy(n.slice(1)), f), t)}</button>`; }
    if (z === 'm' || z === 'n') { if (f === 1) return esc(n[1]); return '<b class="pm">' + esc(z === 'm' ? prepocet(n[1], f) : String(Math.max(1, Math.round(n[1] * f)))) + '</b>' }
    if (z === 'b') return '<b>' + T(n.slice(1), f, c) + '</b>';
    if (z === 'i') return '<em>' + T(n.slice(1), f, c) + '</em>';
    if (z === 'g') return '<span class="poz">' + T(n.slice(1), f, c) + '</span>';
    if (z === 'k') return '<span class="k">' + esc(L(n[1], ZNAK[n[1]] || n[1])) + ':</span> ';
    if (z === 't') return `<button type="button" class="cas" data-cas="${+n[2]}" aria-label="${L('Spustiť časovač', 'Spustit časovač')} ${esc(n[1])}">${esc(n[1])}</button>`;
    if (z === 's') return `<button type="button" class="s" data-sur="${esc(n[1])}">${T(n.slice(2), f, c)}</button>`;
    if (z === 'r') { const r = REC.get(n[1]); return r ? `<a class="r" href="#r-${slug(r.id)}">${esc(r.nazov)}</a>` : POD.has(n[1]) ? `<a class="r" href="#k-${slug(n[1])}">${esc(POD.get(n[1]).nazov)}</a>` : ''; }
    return '';
  }).join('');
}

// ---------- prepočet množstiev
const ZL = {'½':.5,'¼':.25,'¾':.75};
const hod = s => { let v = 0; for (const z in ZL) if (s.includes(z)) { v += ZL[z]; s = s.replace(z, '') } return v + (s ? parseFloat(s.replace(',', '.')) : 0) };
const des = (v, n) => String(+v.toFixed(n)).replace('.', ',');
function zlomok(v) {
  if (v >= 20) return String(Math.round(v));
  if (v < .12) return des(v, 2);
  const c = Math.floor(v + .06), z = v - c, m = [[0,''],[.25,'¼'],[1/3,'⅓'],[.5,'½'],[2/3,'⅔'],[.75,'¾'],[1,'+']].reduce((a, b) => Math.abs(b[0] - z) < Math.abs(a[0] - z) ? b : a)[1];
  return m === '+' ? String(c + 1) : (c || !m ? c : '') + m;
}
const jemne = v => v >= 200 ? String(Math.round(v / 5) * 5) : v >= 10 ? String(Math.round(v)) : des(v, 1);
const CIS = '(?:\\d+(?:,\\d+)?[½¼¾]?|[½¼¾])';
const RX = new RegExp(`(${CIS})(?:(\\s*–\\s*)(${CIS}))?(?:([\\s\\u00a0]*)(kg|g|ml|l)(?![\\p{L}]))?`, 'gu');
function prepocet(s, f) {
  if (f === 1 || s.includes('%')) return s;
  return s.replace(RX, (_, a, p, b, m, j) => {
    let x = hod(a) * f, y = b ? hod(b) * f : x, fmt = zlomok;
    if (j === 'g' || j === 'ml') { fmt = jemne; if (x >= 1000) { j = j === 'g' ? 'kg' : 'l'; x /= 1000; y /= 1000; fmt = v => des(v, 2) } }
    else if (j) { fmt = v => des(v, 2); if (y < 1) { j = j === 'kg' ? 'g' : 'ml'; x *= 1000; y *= 1000; fmt = jemne } }
    const u = fmt(x), w = fmt(y);
    return u + (b && w !== u ? p + w : '') + (j ? (m || '') + j : '');
  });
}
// porcie a výťažnosť: nemení rozmery („10 cm“) ani veľkosť pohára („po 350 ml“)
const porcie = (s, f) => f === 1 ? s : s.replace(new RegExp(`(po[\\s\\u00a0])?(${CIS}(?:–${CIS})?)([\\s\\u00a0]*(?:cm|mm|g|ml)(?![\\p{L}]))?`, 'gu'), (c, po, n, j) => po || /cm|mm/.test(j || '') ? c : prepocet(n + (j || ''), f));

const davky = lok.get('davky', {});   // číslo = porcie alebo násobok; {mam:[{g,h,b}],cele} = podľa toho, čo mám
const CELE = { 50: ['rozšľahaného vajca', 'rozšlehaného vejce'], 18: ['žĺtka', 'žloutku'], 32: ['bielka', 'bílku'] };
// z časti vajca spraví aj gramy: 0,8 vajca = asi 40 g rozšľahaného
function vajGram(g, t, f) { if (!g?.e || f === 1) return ''; const v = hod(t) * f; return Math.abs(v - Math.round(v)) < .06 ? '' : ` <span class="poz">(asi ${jemne(v * g.e)} g ${L(...CELE[g.e])})</span>` }
// pomer k množstvu v recepte; pri rozsahu 225–350 g je všetko medzi tým jedna dávka
const pomer = (g, h) => h < g.a ? h / g.a : h > g.b ? h / g.b : 1;
const mamV = r => { const d = davky[r.id]; return d?.mam ? d.mam.filter(x => r.gs[x.g] && r.gs[x.g].a === x.b) : [] };
const nsd = (a, b) => b ? nsd(b, a % b) : a;
function spocitaj(r, mam, cele) {
  const p = mam.map(x => pomer(r.gs[x.g], x.h)), f0 = Math.min(...p), v = r.gs.flatMap(g => g.k || []);
  const d = v.length ? v.reduce(nsd) : 0, k = d ? Math.floor(f0 * d + 1e-6) : 0, fc = k ? k / d : 0;
  return { f: cele && fc ? fc : f0, f0, urci: mam[p.indexOf(f0)]?.g, fc: fc && Math.abs(fc - f0) > .004 ? fc : 0 };
}
const vJedn = (h, u, pr) => u === 'g' || u === 'ml' ? (h >= 1000 ? des(h / 1000, pr ? 3 : 2) + (u === 'g' ? ' kg' : ' l') : (pr ? des(h, 1) : jemne(h)) + ' ' + u) : zlomok(h) + (u ? ' ' + u : '');
function menoSk(r, i) { const g = r.gs[i], h = g.s && HES.get(STI.get(g.s)); return h ? h.meno : g.n ? velke(L(g.n, BEZNE[g.n] || g.n)) : velke(g.t[0].replace(/^(?:asi |cca )?[\d½¼¾,–\s\u00a0]+(?:(?:kg|g|ml|l|PL|ČL)(?=[\s\u00a0]))?[\s\u00a0]*/, '').split(/[,(]/)[0].trim() || g.t[0]) }
function davka(r) {
  const mam = mamV(r);
  if (mam.length) {
    const s = spocitaj(r, mam, davky[r.id].cele), i = r.info.find(i => JE.porcie.test(i[0])), v = r.info.find(i => JE.vytaz.test(i[0]));
    return { ...s, mam, cele: !!davky[r.id].cele, z: 0, text: des(s.f, 2) + '× dávka', pod: i ? L('Porcie: ', 'Porce: ') + porcie(holy(i.slice(1)), s.f) : v ? porcie(holy(v.slice(1)), s.f) : '' };
  }
  const i = r.info.find(i => JE.porcie.test(i[0])), v = r.info.find(i => JE.vytaz.test(i[0])), t = i ? holy(i.slice(1)) : '';
  const m = t.match(/^(\d+)(?!\d*\s*–)/), z = m ? +m[1] : 0, d = typeof davky[r.id] === 'number' ? davky[r.id] : 0;
  if (z) { const p = d || z; return { f: p / z, p, z, text: mnoz(p, ...L(['porcia', 'porcie', 'porcií'], ['porce', 'porce', 'porcí'])), min: p <= 1, max: p >= z * 5 } }
  const f = d || 1; return { f, p: f, z: 0, text: zlomok(f) + '× dávka', pod: t ? L('Porcie: ', 'Porce: ') + porcie(t, f) : v ? porcie(holy(v.slice(1)), f) : '', min: f <= .5, max: f >= 5 };
}

// ---------- spoločné údaje: obľúbené, poznámky, nákup (db); bez neho len v zariadení
const D = lok.get('D', null) || { oblubene: {}, poznamky: {}, nakup: {} }, caka = lok.get('caka', {});
let db = null, sync = 'cakam', posiela = false;
function poloz(c, id, v) {
  if (v) D[c][id] = v; else delete D[c][id];
  lok.set('D', D); if (KK) return odznak();
  caka[c + '/' + id] = v || 0; lok.set('caka', caka); posli(); odznak();
}
async function posli() {
  if (!db || posiela || sync === 'citam') return; posiela = true;
  for (let k; (k = Object.keys(caka)[0]);) {
    const v = caka[k], bolo = JSON.stringify(v);
    try { v ? await db.doc(k).set(v) : await db.doc(k).delete(); if (JSON.stringify(caka[k]) === bolo) delete caka[k]; lok.set('caka', caka) }
    catch (e) { if (e?.code === 'invalid_argument') { sync = 'citam'; stavy() } else setTimeout(posli, 8000); break }
  }
  posiela = false;
}
const SYNC = {   // [slovensky, česky]
  cakam: ['Pripájam úložisko…', 'Připojuji úložiště…'], ok: ['Ukladá sa automaticky, uvidíš to na všetkých zariadeniach.', 'Ukládá se automaticky, uvidíš to na všech zařízeních.'],
  len: KK ? ['Uložené len v tomto zariadení. Zálohu urobíš v Obľúbených.', 'Uloženo jen v tomto zařízení. Zálohu uděláš v Oblíbených.'] : ['Úložisko sa neozýva, zatiaľ je to uložené len v tomto zariadení.', 'Úložiště se neozývá, zatím je to uložené jen v tomto zařízení.'],
  citam: ['Máš prístup len na čítanie, tvoje zmeny ostanú v tomto zariadení.', 'Máš přístup jen pro čtení, tvoje změny zůstanou v tomto zařízení.'] };
const stavy = () => document.querySelectorAll('[data-sync]').forEach(e => e.textContent = L(...SYNC[sync]));
async function pripoj() {
  if (KK) { sync = 'len'; return stavy() }
  const cas = setTimeout(() => { if (sync === 'cakam') { sync = 'len'; stavy() } }, 10000);
  try { db = await window.claude?.use?.('db') ?? null } catch { db = null }
  if (!db) { clearTimeout(cas); sync = 'len'; return stavy() }
  for (const c of ['oblubene', 'poznamky', 'nakup']) db.collection(c).onSnapshot(s => {
    if (s.metadata.fromCache && !s.docs.length) return;
    if (!s.metadata.fromCache) { clearTimeout(cas); if (sync !== 'citam') sync = 'ok'; stavy(); posli() }
    const n = {}; for (const d of s.docs) n[d.id] = { ...d.data() };
    for (const k in caka) { const [cc, id] = k.split('/'); if (cc === c) { if (caka[k]) n[id] = caka[k]; else delete n[id] } }
    if (JSON.stringify(n) === JSON.stringify(D[c])) return;
    D[c] = n; lok.set('D', D); odznak(); obnov(c);
  }, () => { clearTimeout(cas); sync = 'len'; stavy() });
}
function odznak() { const n = Object.values(D.nakup).filter(x => !x.hotovo).length; $('#pocetnakup').textContent = n ? n : '' }
function obnov(c) {   // zmena z iného zariadenia: prekreslí len to, čoho sa týka
  if (c === 'nakup' && cesta === 'nakup') $('#nakzoz').innerHTML = nakupZoz();
  if (c === 'oblubene' && cesta === 'oblubene') kresli();
  if (cesta.startsWith('r-')) { const r = CESTA.get(cesta); if (!r) return;
    if (c === 'oblubene') $('[data-obl]')?.setAttribute('aria-pressed', !!D.oblubene[r.id]);
    const p = $('#poznamka'); if (c === 'poznamky' && p && document.activeElement !== p) p.value = D.poznamky[r.id]?.text || ''; }
}

// ---------- kresby
const GL = {
  predjedla_a_polievky: '<path fill="#fff" d="M5 31h54c0 13-8 21-15 24H20C13 52 5 44 5 31z"/><path d="M23 24c-5-5 4-8 0-14M34 24c-5-5 4-8 0-14M45 24c-5-5 4-8 0-14" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/><path d="M13 37c1 6 4 10 8 13" fill="none" stroke="var(--c)" stroke-width="3" stroke-linecap="round"/>',
  cestoviny_a_rizoto: '<path fill="#fff" d="M29 34h6v26h-6zM20 4h4v15h4V4h3v15h3V4h4v15h3V4h4v17c0 7-4 10-9 11h-7c-5-1-9-4-9-11z"/><ellipse cx="32" cy="36" rx="19" ry="12" fill="#fff"/><path d="M15 33c10 5 24 5 34-1M14 38c10 6 26 6 36 0M20 44c8 3 16 3 24 0" fill="none" stroke="var(--c)" stroke-width="2.600" stroke-linecap="round"/>',
  ryby_a_morske_plody: '<path fill="#fff" d="M4 33c9-15 28-18 41-4l14-10c-3 9-3 17 0 27L45 37C32 50 13 47 4 33z"/><circle cx="15" cy="30" r="2.600" fill="var(--c)"/><path d="M24 24c4 6 4 12 0 18M32 26c3 5 3 9 0 14" fill="none" stroke="var(--c)" stroke-width="2.600" stroke-linecap="round"/>',
  maso: '<path fill="#fff" d="M37 7c13-2 23 9 19 22-4 12-17 15-26 14l-9 9c1 5-3 9-7 7-2-1-2-3-3-4-1-1-4-1-5-3-2-4 2-8 7-7l8-9C19 25 24 9 37 7z"/><path d="M47 15c4 4 4 10 1 14" fill="none" stroke="var(--c)" stroke-width="3" stroke-linecap="round"/>',
  prilohy_a_omacky: '<path fill="#fff" d="M4 22c9 5 15 3 23 3h19c2-9 14-8 13 3-1 9-8 14-15 16-3 4-7 6-12 6H22C12 48 9 36 4 22zM18 53h28v5H18zM48 28c-1 4-1 6-2 9 4-1 7-5 7-9 0-3-4-3-5 0z"/>',
  sladka_kuchyna: '<path fill="#fff" d="M5 29 45 12c9 1 14 8 14 17v3H5zM5 36h54v7H5zM5 47h54v8H5z"/><circle cx="33" cy="11" r="6" fill="#fff" stroke="var(--c)" stroke-width="2"/>',
  zavaranie_a_kvasenie: '<path fill="#fff" d="M17 5h30v8H17zM15 17h34c3 3 5 7 5 12v23c0 5-3 8-8 8H18c-5 0-8-3-8-8V29c0-5 2-9 5-12z"/><path fill="var(--c)" d="M18 31h28v17H18z"/><path d="M24 40h16" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  slovnik: '<path fill="#fff" d="M8 56C3 24 22 6 58 6c1 36-16 55-46 50z"/><path d="M8 58 42 22M22 43V29M31 34h14" fill="none" stroke="var(--c)" stroke-width="3" stroke-linecap="round"/>' };
const list = r => `<g transform="translate(5 5.800) rotate(${r})"><path d="M0 0Q.5-1.300 1.300-1.500 2.200-1 2.900-1.300 3.600-.800 4.200-1.200 5-.700 5.600 0 5 .700 4.200 1.200 3.600.800 2.900 1.300 2.200 1 1.300 1.500.5 1.300 0 0z" fill="#8BC34A" stroke="#fff" stroke-width=".150"/><path d="M.3 0h4.500" stroke="#fff" stroke-width=".150"/></g>`;
const IK = {
  Cezmina: list(-35) + list(-145) + [[4,6.4],[6,6.4],[5,7.9]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="1.100" fill="#E53935" stroke="#fff" stroke-width=".150"/>`).join(''),
  Stromcek: '<path fill="#C68642" d="M4.300 8.400h1.400V10H4.300z"/><path fill="#8BC34A" stroke="#fff" stroke-width=".150" d="M1.200 8.600h7.600L5 4.600zM2 6.200h6L5 2.800zM2.800 4h4.400L5 1z"/><circle cx="5" cy=".9" r=".8" fill="#FFC93C"/>' + [[3.6,7.7],[6.2,7.5],[5,5.3],[5.4,3.2]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r=".450" fill="#E53935"/>`).join(''),
  Pernik: '<g stroke="#C68642" stroke-linecap="round" fill="none"><path stroke-width="2.200" d="M5 5 3.100 8.500M5 5l1.900 3.500"/><path stroke-width="2" d="M2 4.800h6"/></g><circle cx="5" cy="2.100" r="2" fill="#C68642"/><path fill="#C68642" d="M3.600 3.600h2.800v3.200H3.600z"/><g fill="#fff"><circle cx="4.300" cy="1.700" r=".280"/><circle cx="5.700" cy="1.700" r=".280"/></g><path d="M4.200 2.600q.8.700 1.600 0M1.800 4.100v1.400M8.200 4.100v1.400" stroke="#fff" stroke-width=".180" fill="none"/><circle cx="5" cy="4.600" r=".4" fill="#E53935"/><circle cx="5" cy="6" r=".4" fill="#E53935"/>',
  Ul: [[1,3.9],[2.9,3.6],[4.8,2.9],[6.7,2]].map(([y, s]) => `<rect x="${5-s}" y="${8-y}" width="${2*s}" height="2" rx=".8" fill="#FFC93C" stroke="#6B3E12" stroke-width=".150"/>`).join('') + '<path fill="#6B3E12" d="M4.100 9V7.900a.9.900 0 0 1 1.800 0V9z"/>',
  Srdce: '<path fill="#EC6B69" stroke="#fff" stroke-width=".280" d="M5 8.800C1.500 6.200.3 4.600.9 2.800 1.500 1 4.100.7 5 2.900 5.900.7 8.500 1 9.100 2.800 9.700 4.600 8.500 6.200 5 8.800z"/>',
  Pomaranc: '<circle cx="5" cy="5" r="4.400" fill="#FB8C00"/><circle cx="5" cy="5" r="3.800" fill="#fff"/>' + [0,45,90,135,180,225,270,315].map(u => `<path transform="rotate(${u} 5 5)" d="M5.500 5.200 8.500 5.450Q8.300 6.700 7.550 7.300z" fill="#FCA326" stroke="#FCA326" stroke-width=".3" stroke-linejoin="round"/>`).join(''),
  Rybka: '<path fill="#FFC93C" stroke="#fff" stroke-width=".180" d="M6.600 5 9.600 2.600 9 5l.6 2.400zM.5 5C2.200 1.800 5.600 1.800 7.600 5 5.600 8.200 2.200 8.200.5 5"/><circle cx="2.200" cy="4.400" r=".4" fill="#6B3E12"/><path d="M3.600 3.400q1 1.600 0 3.200M5.100 3.700q.9 1.300 0 2.600" stroke="#fff" stroke-width=".220" fill="none"/>' };
const ikona = k => Object.hasOwn(IK, k || '') ? `<svg viewBox="0 0 10 10" aria-hidden="true">${IK[k]}</svg>` : '';
const glyf = k => Object.hasOwn(GL, k) ? `<svg viewBox="0 0 64 64" aria-hidden="true">${GL[k]}</svg>` : '';
const SPAT = '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg>', SRD = '<svg viewBox="0 0 24 24"><path d="M12 20S3.500 14.800 3.500 8.800A4.600 4.600 0 0 1 12 6.300a4.600 4.600 0 0 1 8.500 2.500C20.500 14.800 12 20 12 20z"/></svg>';

// ---------- časti obrazoviek
// prepínač jazyka; ukáže sa, len ak sú v dátach české texty
const prep = () => !DATA?.c ? '' : `<span class="jaz" role="group" aria-label="Jazyk">${['sk', 'cz'].map(j => `<button type="button" data-jaz="${j}" lang="${j === 'cz' ? 'cs' : 'sk'}" aria-label="${j === 'cz' ? 'Česky' : 'Slovensky'}" aria-pressed="${jaz === j}">${j.toUpperCase()}</button>`).join('')}</span>`;
const riadokR = (r, pod) => `<li><a class="f" style="--c:${farba(POD.get(r.pod).farba)}" href="#r-${slug(r.id)}"><i class="stv"></i><span><b>${esc(r.nazov)}</b><small>${r.bezcz ? '<em class="skz" title="Zatím jen slovensky">SK</em> ' : ''}${esc(pod ?? POD.get(r.pod).nazov)}</small></span></a></li>`;
const pas = (href, nazov, maly, f, g) => `<a class="pas f" style="--c:${farba(f)}" href="#${href}"><span><span><b>${esc(nazov)}</b><small>${esc(maly)}</small></span>${g}</span></a>`;
const hlava = (cestaT, nazov, f, extra = '', ik = '') => `<header class="hl f" style="--c:${farba(f)}"><div class="w"><div class="riad"><button type="button" class="ib" data-spat>${SPAT}${L('Späť', 'Zpět')}</button><span class="vpravo">${prep()}${extra}</span></div><p class="cesta">${esc(cestaT)}</p><div class="tit"><h1>${esc(nazov)}</h1>${ik}</div></div></header>`;
const mesiac = () => new Date().getMonth();
function vSezone(h, m = mesiac()) { const x = (h.sez || '').match(/^([IVX]+)–([IVX]+)$/); if (!x) return false; const a = RIM.indexOf(x[1]), b = RIM.indexOf(x[2]); return a <= b ? m >= a && m <= b : m >= a || m <= b }
const heslo = h => `<button type="button" class="heslo" data-sur="${esc(h.id)}"><span class="a"><b>${esc(h.meno)}</b>${h.sez ? `<span${vSezone(h) ? ' class="teraz"' : ''}>${esc(h.sez)}</span>` : ''}</span><i lang="fr">${esc(h.fr)}</i><small>${esc(L(h.cz, h.sk))} · ${esc(h.en)}</small></button>`;

// ---------- hľadanie: začiatky slov bez diakritiky; ak nič, skúsi kratší tvar slova („pórom“ → pór)
function hladaj(q) {
  const slova = nrm(q).split(/[^a-z0-9]+/).filter(Boolean); if (!slova.length) return null;
  const skus = sl => {
    const v = (t, s) => (' ' + t).includes(' ' + s);
    const r = [...REC.values()].map(r => { let b = 0; const zh = new Set; for (const s of sl) { if (v(r.hn, s)) b += 10; else { const z = r.hs.find(x => v(x[0], s) && (!x[2] || s.length > 3 || (' ' + x[0] + ' ').includes(' ' + s + ' '))); if (!z) return null; b += 1; zh.add(z[1]) } } return { r, b, zh: [...zh] } }).filter(Boolean).sort((a, b) => b.b - a.b);
    const h = [...HES.values()].map(h => { let b = 0; for (const s of sl) { if ((' ' + h.h1 + ' ').includes(' ' + s + ' ')) b += 9; else if (v(h.h1, s)) b += 5; else if (v(h.h2, s)) b += 1; else return null } return { h, b } }).filter(Boolean).sort((a, b) => b.b - a.b).map(x => x.h);
    return { r, h };
  };
  for (let u = 0; u < 4; u++) { const sl = slova.map(s => s.length - u >= 3 ? s.slice(0, s.length - u) : s), x = skus(sl); if (x.r.length || x.h.length) return x }
  return { r: [], h: [] };
}
function vysledky(q, len) {
  const x = hladaj(q); if (!x) return '';
  const rec = !len && x.r.length ? `<h2>${mnoz(x.r.length, ...L(['recept', 'recepty', 'receptov'], ['recept', 'recepty', 'receptů']))}</h2><ul class="zoz">${x.r.map(o => riadokR(o.r, o.zh.length ? 'obsahuje: ' + o.zh.join(', ') : null)).join('')}</ul>` : '';
  const hes = x.h.length ? `<h2 style="margin-top:26px">${len ? mnoz(x.h.length, ...L(['surovina', 'suroviny', 'surovín'], ['surovina', 'suroviny', 'surovin'])) : L('V slovníku surovín', 'Ve slovníku surovin')}</h2><div class="f" style="--c:#546E7A">${x.h.slice(0, len ? 80 : 12).map(heslo).join('')}</div>` : '';
  return `<div class="w sekcia">${rec + hes || `<h2>${L('Nič som nenašiel', 'Nic jsem nenašel')}</h2><p class="mut">${L('Skús kratšie slovo alebo názov v inom jazyku, napríklad „poireau“.', 'Zkus kratší slovo nebo název v jiném jazyce, například „poireau“.')}</p>`}</div>`;
}

// ---------- obrazovky
const hore = () => { const p = prep(); return p && `<div class="hore">${p}</div>` };
let hladane = lok.get('hladane', ''), hladaneS = '';
function domov() {
  const sez = [...POUZ].map(([id, s]) => [HES.get(id), s.size]).filter(x => vSezone(x[0])).sort((a, b) => b[1] - a[1] || a[0].meno.localeCompare(b[0].meno, L('sk', 'cs')));
  const pocet = k => [...REC.values()].filter(r => POD.get(r.pod).kat === k).length;
  return `<div class="w uvod">${hore()}<h1>${L('Rodinná kuchárka', 'Rodinná kuchařka')}</h1>${TITUL.rodina ? `<p>${esc(TITUL.rodina)}</p>` : ''}<input class="pole" id="hladaj" type="search" enterkeyhint="search" autocomplete="off" aria-label="${L('Hľadať recept alebo surovinu', 'Hledat recept nebo surovinu')}" placeholder="${L('Hľadaj recept alebo surovinu', 'Hledej recept nebo surovinu')}" value="${esc(hladane)}"></div>
  <div id="vys">${vysledky(hladane)}</div><div id="bezhl"${hladane.trim() ? ' hidden' : ''}><div class="pasy">${KAT.filter(k => k.id !== 'slovnik').map(k => pas('k-' + slug(k.id), k.nazov, mnoz(pocet(k.id), ...L(['recept', 'recepty', 'receptov'], ['recept', 'recepty', 'receptů'])), k.farba, glyf(k.id))).join('')}</div>
  <section class="w sekcia"><h2>${jaz === 'cz' ? 'V ' + MES.cz[mesiac()] + ' má sezónu' : 'V' + (mesiac() === 1 ? 'o' : '') + ' ' + MES.sk[mesiac()] + ' má sezónu'}</h2><p class="mut">${L('Suroviny, ktoré sa teraz dorábajú vo Francúzsku, a koľko receptov ich používa.', 'Suroviny, které se teď pěstují ve Francii, a kolik receptů je používá.')}</p><div class="cipy">${sez.map(([h, n]) => `<button type="button" class="cip" data-sur="${esc(h.id)}">${esc(h.kratko)} <small>${n}</small></button>`).join('')}</div></section>
  ${TITUL.venovanie ? `<p class="w sekcia mut" style="font-style:italic">${esc(TITUL.venovanie)}</p>` : ''}</div>`;
}
function kategoria(k) {
  const pp = [...POD.values()].filter(p => p.kat === k.id);
  return hlava(L('Rodinná kuchárka', 'Rodinná kuchařka'), k.nazov, k.farba, '', glyf(k.id)) + pp.map(p => { const rr = [...REC.values()].filter(r => r.pod === p.id); return rr.length ? `<section class="w sekcia f" style="--c:${farba(p.farba)}"><h2 style="color:var(--ct)">${esc(p.nazov)}</h2><ul class="zoz">${rr.map(r => riadokR(r, holy((r.info.find(i => JE.zoznam.test(i[0])) || ['', '']).slice(0, 1).concat(' ', (r.info.find(i => JE.zoznam.test(i[0])) || ['']).slice(1))).trim())).join('')}</ul></section>` : '' }).join('');
}
const hotove = lok.get('hotove', {});
const jeHot = (r, k) => !!hotove[r.id]?.[k];
function surovinyHtml(r) {
  const d = davka(r), c = { i: 0, gi: r.gi, gs: r.gs, mam: new Set((d.mam || []).map(x => x.g)) }; let n = -1;
  return `<h2>Suroviny</h2><div class="davka"><button type="button" data-dav="-1" aria-label="${L('Menej', 'Méně')}"${d.min ? ' disabled' : ''}>−</button><output>${esc(d.text)}</output><button type="button" data-dav="1" aria-label="${L('Viac', 'Víc')}"${d.max ? ' disabled' : ''}>+</button>${d.f !== 1 ? `<button type="button" class="zas" data-dav="0">${L('Pôvodné', 'Původní')}</button>` : ''}</div>
  ${d.pod ? `<p class="mut">${esc(d.pod)}</p>` : ''}${d.mam ? mamHtml(r, d) : ''}<p class="mut rada">${d.mam ? L('Ťukni na ďalšie množstvo a pridaj, čo máš.', 'Ťukni na další množství a přidej, co máš.') : L('Máš niečoho menej alebo viac? Ťukni na množstvo a zadaj, koľko máš.', 'Máš něčeho méně nebo víc? Ťukni na množství a zadej, kolik máš.')}</p>${d.f !== 1 ? `<p class="mut rada">${L('Prepočítané sú suroviny aj množstvá v postupe. Teploty, časy a slovné údaje („lyžica“) sú pre pôvodnú dávku', 'Přepočítané jsou suroviny i množství v postupu. Teploty, časy a slovní údaje („lžíce“) platí pro původní dávku')}${JE.pecie.test(r.info.map(i => i[0]).join()) ? L(', pečenie preto priebežne kontroluj', ', pečení proto průběžně kontroluj') : ''}.</p>` : ''}
  ${r.sur.map(g => (g.n.length ? `<h3>${T(g.n, d.f)}</h3>` : '') + '<ul>' + g.p.map(p => { n++; const h = jeHot(r, 's' + n); return `<li class="${h ? 'hot' : ''}"><button type="button" class="fajka" data-hot="s${n}" aria-pressed="${h}" aria-label="Mám: ${esc(holy(p))}"></button><div>${(c.vaj = '', T(p, d.f, c)) + c.vaj}</div></li>` }).join('') + '</ul>').join('')}
  <div class="pata"><button type="button" class="btn" data-donak>${L('Pridať do nákupu', 'Přidat do nákupu')}</button><p>${L('Pridá len to, čo nemáš odškrtnuté', 'Přidá jen to, co nemáš odškrtnuté')}${d.mam ? ' ani zadané' : ''}.</p></div>`;
}
function mamHtml(r, d) {
  const cl = x => { const g = r.gs[x.g], zv = x.h - g.b * d.f, V = h => vJedn(g.u === 'g' || g.u === 'ml' ? Math.round(h) || +des(h, 1).replace(',', '.') : h, g.u, 1), tr = zv > g.a * .02 ? `${L('treba', 'potřeba')} ${V(g.a * d.f)}${g.b > g.a ? '–' + V(g.b * d.f) : ''}, ${L('zvýši', 'zbude')} ${V(zv)}` : d.mam.length > 1 ? L('určuje dávku', 'určuje dávku') : ''; return `<li><button type="button" data-mn="${x.g}"><b>${esc(menoSk(r, x.g))}</b> mám ${esc(vJedn(x.h, g.u, 1))}${tr ? `<small>${esc(tr)}</small>` : ''}</button><button type="button" class="kos" data-nemam="${x.g}" aria-label="${L('Zrušiť', 'Zrušit')}: ${esc(menoSk(r, x.g))}">×</button></li>` };
  return `<ul class="mamz">${d.mam.map(cl).join('')}</ul>${d.fc || d.cele ? `<button type="button" class="btn b2 cele" data-cele aria-pressed="${d.cele}">${d.cele ? L('Späť na ', 'Zpět na ') + des(d.f0, 2) + '× dávku' : L('Len celé vajcia: ', 'Jen celá vejce: ') + des(d.fc, 2) + '× dávka'}</button>` : ''}`;
}
// forma alebo plech: rovnaká výška cesta znamená plochu v pomere dávky
function formaHtml(i, f) {
  if (!/^(Forma|Plech)$/.test(i[0]) || f === 1) return '';
  const m = holy(i.slice(1)).match(/^(\d+)(?:[\s\u00a0]*(–|×)[\s\u00a0]*(\d+))?[\s\u00a0]*cm/); if (!m) return '';
  const k = Math.sqrt(f), a = Math.round(m[1] * k), b = m[3] ? Math.round(m[3] * k) : 0; if (a === +m[1] && (!b || b === +m[3])) return '';
  return `<small>${L('pri tejto dávke asi', 'při této dávce asi')} ${a}${b ? m[2] === '×' ? ' × ' + b : '–' + b : ''} cm</small>`;
}
const infoHtml = (r, f) => r.info.map(i => `<div>${i[0] && i.length > 1 ? `<dt>${esc(i[0])}</dt>` : ''}<dd>${JE.davka.test(i[0]) ? esc(porcie(holy(i.slice(1)), f)) : i.length > 1 ? T(i.slice(1)) : esc(i[0])}${formaHtml(i, f)}</dd></div>`).join('');
const krokyHtml = (r, f) => r.kroky.map((s, n) => { const h = jeHot(r, 'k' + n); return `<li class="${h ? 'hot' : ''}"><button type="button" class="num" data-hot="k${n}" aria-pressed="${h}" aria-label="Krok ${n + 1} hotový"><span>${n + 1}</span></button><div><h3>${T(s.n)}</h3>${s.p.map(x => `<p>${T(x, f)}</p>`).join('')}</div></li>` }).join('');
function recept(r) {
  const p = POD.get(r.pod), k = KAT.find(k => k.id === p.kat), d = davka(r);
  return hlava(k.nazov + ' · ' + p.nazov, r.nazov, p.farba, `<button type="button" class="ib" data-obl="${esc(r.id)}" aria-pressed="${!!D.oblubene[r.id]}" aria-label="${L('Obľúbený recept', 'Oblíbený recept')}">${SRD}</button>`, ikona(r.ikona)) +
  `<article class="w f" style="--c:${farba(p.farba)}"${r.bezcz ? ' lang="sk"' : ''}>${r.bezcz ? '<p class="prekl" lang="cs">Tento recept zatím není přeložený, je slovensky.</p>' : r.stare ? '<p class="prekl">Slovenská verze je novější, překlad se může trochu lišit.</p>' : ''}<p class="zdroj">${T(r.zdroj)}</p>${r.unas ? `<p class="unas"><b>U nás doma:</b> ${T(r.unas)}</p>` : ''}
  <dl class="info" id="info">${infoHtml(r, d.f)}</dl>
  <div class="telo"><section class="sur" id="suroviny">${surovinyHtml(r)}</section><section class="kroky"><h2>Postup</h2><p class="mut u">${L('Hotový krok odškrtneš ťuknutím na číslo, čas spustí časovač.', 'Hotový krok odškrtneš ťuknutím na číslo, čas spustí časovač.')}</p>${KK?.recept() ?? ''}<ol id="kroky">${krokyHtml(r, d.f)}</ol>
  <p style="margin-top:14px"><button type="button" class="btn b2" data-zrus>${L('Začať odznova', 'Začít znovu')}</button></p></section></div>
  <section class="pozn"><h2><label for="poznamka">Naše poznámky</label></h2><textarea class="pole" id="poznamka" placeholder="${L('Napríklad: nabudúce menej cukru, piecť o 5 minút dlhšie.', 'Například: příště méně cukru, péct o 5 minut déle.')}">${esc(D.poznamky[r.id]?.text || '')}</textarea><p class="mut" data-sync>${esc(L(...SYNC[sync]))}</p></section></article>`;
}
function oblubene() {
  const rr = [...REC.values()].filter(r => D.oblubene[r.id]);
  return `<div class="w uvod">${hore()}<h1>${L('Obľúbené', 'Oblíbené')}</h1></div><div class="w">${rr.length ? `<ul class="zoz">${rr.map(r => riadokR(r)).join('')}</ul>` : `<div class="prazdne"><h2>${L('Zatiaľ tu nič nie je', 'Zatím tu nic není')}</h2><p>${L('Otvor recept a ťukni na srdiečko vpravo hore.', 'Otevři recept a ťukni na srdíčko vpravo nahoře.')}</p></div>`}${KK?.nastavenia() ?? ''}</div>`;
}
function nakupSkup() {
  const sk = new Map;
  for (const [id, x] of Object.entries(D.nakup).sort((a, b) => (a[1].cas || 0) - (b[1].cas || 0) || a[0].localeCompare(b[0], 'sk', { numeric: true }))) { const h = HES.get(STI.get(x.sur)), k = h ? h.kap : ''; if (!sk.has(k)) sk.set(k, []); sk.get(k).push([id, x, h]) }
  return [...KAP.keys(), ''].filter(k => sk.has(k)).map(k => [k ? POD.get(k).nazov : L('Ostatné', 'Ostatní'), sk.get(k), k ? POD.get(k).farba : '#546E7A']);
}
function nakupZoz() {
  const s = nakupSkup(); if (!s.length) return `<div class="prazdne"><h2>${L('Zoznam je prázdny', 'Seznam je prázdný')}</h2><p>${L('V recepte odškrtni, čo máš doma, a zvyšok pridaj jedným ťuknutím. Pri surovinách uvidíš aj francúzsky názov.', 'V receptu odškrtni, co máš doma, a zbytek přidej jedním ťuknutím. U surovin uvidíš i francouzský název.')}</p></div>`;
  return s.map(([n, p]) => `<h2>${esc(n)}</h2><ul>${p.map(([id, x, h]) => `<li class="${x.hotovo ? 'hot' : ''}"><button type="button" class="fajka" data-kup="${esc(id)}" aria-pressed="${!!x.hotovo}" aria-label="${L('Kúpené', 'Koupeno')}: ${esc(x.text)}"></button><div>${esc(x.text)}<small>${h ? `<em lang="fr">${esc(h.fr)}</em>` : ''}${h && x.recept ? ' · ' : ''}${esc(REC.get(x.recept)?.nazov || '')}</small></div><button type="button" class="kos" data-prec="${esc(id)}" aria-label="${L('Odstrániť', 'Odstranit')} ${esc(x.text)}">×</button></li>`).join('')}</ul>`).join('') +
  `<div class="akcie">${KK && navigator.share ? `<button type="button" class="btn" data-posli>${L('Poslať zoznam', 'Poslat seznam')}</button>` : ''}<button type="button" class="btn b2" data-kopia>${L('Kopírovať zoznam', 'Kopírovat seznam')}</button><button type="button" class="btn b2" data-vycisti="1">${L('Vymazať kúpené', 'Vymazat koupené')}</button><button type="button" class="btn b2" data-vycisti="0">${L('Vymazať všetko', 'Vymazat všechno')}</button></div>`;
}
const nakup = () => `<div class="w uvod nak f" style="--c:#2C6E63">${hore()}<h1>Nákup</h1><form id="pridaj"><input class="pole" id="novapol" autocomplete="off" aria-label="${L('Pridať položku', 'Přidat položku')}" placeholder="${L('Pridaj položku', 'Přidej položku')}" value="${esc(lok.get('novapol', ''))}"><button class="btn">${L('Pridať', 'Přidat')}</button></form><div id="nakzoz">${nakupZoz()}</div><p class="mut" style="font-size:15px;margin-top:18px;font-style:normal" data-sync>${esc(L(...SYNC[sync]))}</p></div>`;
function slovnik() {
  return `<div class="w uvod">${hore()}<h1>${L('Slovník surovín', 'Slovník surovin')}</h1><p>${L('slovensky, česky, anglicky, francúzsky', 'česky, slovensky, anglicky, francouzsky')}</p><input class="pole" id="hladajs" type="search" autocomplete="off" aria-label="${L('Hľadať surovinu', 'Hledat surovinu')}" placeholder="${L('Názov z obalu alebo z pultu', 'Název z obalu nebo z pultu')}" value="${esc(hladaneS)}"></div><div id="vys">${vysledky(hladaneS, 1)}</div>
  <div id="bezhl" class="pasy"${hladaneS.trim() ? ' hidden' : ''}>${[...KAP.keys()].map(id => pas('k-' + slug(id), POD.get(id).nazov, mnoz([...HES.values()].filter(h => h.kap === id).length, ...L(['surovina', 'suroviny', 'surovín'], ['surovina', 'suroviny', 'surovin'])), POD.get(id).farba, '')).join('')}</div>`;
}
function kapitola(k) {
  const cast = o => typeof o === 'string' ? heslo(HES.get(o)) : o.typ === 'pod' ? `<h3 class="ps">${esc(o.n)}</h3>` : o.typ === 'text' ? `<p class="mut" style="font-size:15px;margin-top:10px">${T(o.t)}</p>` : o.typ === 'tab' ? `<div class="scroll"><table><thead><tr>${o.h.map(b => `<th>${esc(b)}</th>`).join('')}</tr></thead><tbody>${o.r.map(r => `<tr>${r.map(b => `<td>${T(b)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="tip"><h3>${L('Dobré vedieť', 'Dobré vědět')}</h3>${o.t.length > 1 ? `<ul>${o.t.map(x => `<li>${T(x)}</li>`).join('')}</ul>` : `<p>${T(o.t[0])}</p>`}</div>`;
  const p = POD.get(k.id);
  return hlava(L('Slovník surovín', 'Slovník surovin'), p.nazov, p.farba) + `<div class="w kap f" style="--c:${farba(p.farba)}">${k.bezcz ? '<p class="prekl">Názvy jsou česky, poznámky zatím slovensky.</p>' : ''}<p class="zdroj">${T(k.uvod)}</p>${k.sezona ? `<details style="margin-top:12px"><summary class="u" style="min-height:44px;padding:10px 0;cursor:pointer">${L('Ako čítať sezónu', 'Jak číst sezónu')}</summary><p class="mut" style="font-size:16px">${T(k.sezona)}</p></details>` : ''}${k.casti.map(c => c.obsah ? `<h2>${esc(c.n)}</h2>${c.obsah.map(cast).join('')}` : cast(c)).join('')}</div>`;
}
function otvorSur(st) {
  const h = HES.get(STI.get(st)); if (!h) return; const rr = [...(POUZ.get(h.id) || [])].map(i => REC.get(i)), d = $('#list');
  d.innerHTML = `<div class="li f" style="--c:${farba(POD.get(h.kap).farba)}"><div class="vrch"><h2>${esc(h.meno)}${h.upr ? ` <span class="mut" style="font-size:18px;font-weight:500">(${esc(h.upr)})</span>` : ''}</h2><button type="button" class="btn b2" data-zavri autofocus>${L('Zavrieť', 'Zavřít')}</button></div>
  <dl><dt>FR</dt><dd class="fr" lang="fr">${esc(h.fr)}</dd><dt>${L('CZ', 'SK')}</dt><dd>${esc(L(h.cz, h.sk))}</dd><dt>EN</dt><dd lang="en">${esc(h.en)}</dd>${h.sez ? `<dt>Sezóna</dt><dd>${esc(h.sez)}${vSezone(h) ? ` <b style="color:var(--ct)">${L('(práve teraz)', '(právě teď)')}</b>` : ''}</dd>` : ''}</dl>${h.pozn ? `<p>${T(h.pozn)}</p>` : ''}
  <p style="margin-top:16px"><button type="button" class="btn" data-nakh="${esc(h.id)}">${L('Pridať do nákupu', 'Přidat do nákupu')}</button></p>${rr.length ? `<h3>Recepty s touto surovinou</h3><ul class="zoz" style="display:block">${rr.map(r => riadokR(r)).join('')}</ul>` : ''}</div>`;
  d.classList.remove('hore'); if (!d.open) d.showModal(); d.scrollTop = 0;
}

// ---------- hlásenie dole
let hlT; function hlaska(t, akcia, fn) { const e = $('#hlaska'); clearTimeout(hlT); e.textContent = t; if (akcia) { const b = document.createElement('button'); b.type = 'button'; b.textContent = akcia; b.onclick = () => { e.hidden = true; fn() }; e.append(b) } e.hidden = false; hlT = setTimeout(() => e.hidden = true, akcia ? 7000 : 3000) }

// ---------- časovače: počítajú podľa hodín, prežijú prechod medzi receptami aj obnovenie
let tim = lok.get('tim', []).filter(t => t.koniec > Date.now() - 36e5), zvuk = null, tikT;
const mmss = s => (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0');
function pip() { if (!zvuk) return; try { for (let i = 0; i < 3; i++) { const o = zvuk.createOscillator(), g = zvuk.createGain(), t = zvuk.currentTime + i * .22; o.frequency.value = 880; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(zvuk.destination); o.start(t); o.stop(t + .2) } } catch {} }
function tik() {
  const c = $('#casy'), n = Date.now(); let kon = false;
  if (c.children.length !== tim.length || [...c.children].some((e, i) => e.dataset.id != tim[i].id)) { c.textContent = ''; for (const t of tim) { const e = document.createElement('div'); e.className = 'tm'; e.dataset.id = t.id; e.innerHTML = `<span></span><b></b><button type="button" data-stop>${L('Zrušiť', 'Zrušit')}</button>`; e.firstChild.textContent = t.nazov; c.append(e) } }
  tim.forEach((t, i) => { const z = Math.max(0, Math.ceil((t.koniec - n) / 1000)), e = c.children[i], k = !z; e.children[1].textContent = k ? 'Hotovo' : mmss(z); if (k && !e.classList.contains('kon')) { e.classList.add('kon'); e.children[2].textContent = L('Zastaviť', 'Zastavit') } if (k && n - t.koniec < 60000) kon = true });
  if (kon && Math.floor(n / 1000) % 2 === 0) { pip(); try { navigator.vibrate?.(300) } catch {} }
  document.title = tim.length ? (kon ? 'Hotovo!' : mmss(Math.max(0, Math.ceil((Math.min(...tim.map(t => t.koniec)) - n) / 1000)))) + ' · ' + L('Rodinná kuchárka', 'Rodinná kuchařka') : L('Rodinná kuchárka', 'Rodinná kuchařka');
  document.body.style.setProperty('--tm', tim.length * 64 + 'px');
  clearTimeout(tikT); if (tim.length) tikT = setTimeout(tik, 1000 - n % 1000 + 5);
}
function casovac(sek, nazov) { try { zvuk ??= new (window.AudioContext || window.webkitAudioContext)(); zvuk.resume() } catch {} tim.push({ id: Date.now(), koniec: Date.now() + sek * 1000, nazov }); lok.set('tim', tim); tik() }

// ---------- cesta a prekreslenie
let cesta = '', zas = []; const posuv = new Map;
function kresli() {
  const x = CESTA.get(cesta);
  app.innerHTML = !x ? ({ oblubene, nakup, slovnik }[cesta] || domov)() : x.typ === 'recept' ? recept(x) : x.typ === 'kap' ? kapitola(x) : kategoria(x);
  const n = !x ? (['oblubene', 'nakup', 'slovnik'].includes(cesta) ? cesta : 'recepty') : x.typ === 'kap' ? 'slovnik' : 'recepty';
  document.querySelectorAll('nav a').forEach(a => a.dataset.n === n ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
function chod() {
  const h = location.hash.slice(1) || 'recepty', spat = zas.length > 1 && zas.at(-2) === h;
  if (spat) zas.pop(); else if (zas.at(-1) !== h) zas.push(h);
  if ($('#list').open) $('#list').close();
  cesta = h; kresli(); scrollTo(0, spat ? posuv.get(h) || 0 : 0);
}
addEventListener('scroll', () => posuv.set(cesta, scrollY), { passive: true });
const teraz = () => CESTA.get(cesta);
function prekresliSur() { const r = teraz(), f = davka(r).f, y = $('#suroviny').scrollTop; $('#suroviny').innerHTML = surovinyHtml(r); $('#suroviny').scrollTop = y; $('#info').innerHTML = infoHtml(r, f); $('#kroky').innerHTML = krokyHtml(r, f) }
function ulozDavku(r, v) { if (v == null) delete davky[r.id]; else davky[r.id] = v; lok.set('davky', davky); if (teraz() === r) prekresliSur() }
// ---------- „Koľko toho máš?“
const cisloZ = t => { t = t.trim().replace(/\s+/g, ' ').replace('.', ','); let m = t.match(/^(?:(\d+) )?(\d+)\/(\d+)$/); if (m) return +m[3] ? (+m[1] || 0) + m[2] / m[3] : NaN; t = t.replace(/ (?=[½¼¾])/, ''); return new RegExp('^' + CIS + '$').test(t) ? hod(t) : NaN };
let mnO = null;
function otvorMn(i) {
  const r = teraz(), g = r.gs[i], d = $('#list'), stare = mamV(r).find(x => x.g === i), velke = (g.u === 'g' || g.u === 'ml'), V = { g: 'kg', ml: 'l' }[g.u], uV = velke && (stare ? stare.h : g.a) >= 1000;
  mnO = { r, i };
  d.innerHTML = `<form class="li f" id="mnform" style="--c:${farba(POD.get(r.pod).farba)}"><div class="vrch"><h2>${L('Koľko toho máš?', 'Kolik toho máš?')}</h2><button type="button" class="btn b2" data-zavri>${L('Zavrieť', 'Zavřít')}</button></div>
  <p style="margin-top:8px">${L('V recepte', 'V receptu')}: ${esc(g.t.join(' + '))}${g.t.length > 1 ? `, <b>${L('spolu', 'celkem')} ${esc(vJedn(g.a, g.u, 1))}${g.b > g.a ? '–' + esc(vJedn(g.b, g.u, 1)) : ''}</b>` : ''}</p>
  <div class="mnr"><input class="pole" id="mnpol" inputmode="${velke ? 'decimal' : 'text'}" autocomplete="off" aria-label="${L('Koľko mám', 'Kolik mám')}" value="${stare ? esc(velke ? des(stare.h / (uV ? 1000 : 1), 3) : zlomok(stare.h)) : ''}" placeholder="${esc(velke ? des(g.a / (uV ? 1000 : 1), 3) : zlomok(g.a))}">${velke ? `<select class="pole" id="mnj" aria-label="Jednotka"><option value="1">${g.u}</option><option value="1000"${uV ? ' selected' : ''}>${V}</option></select>` : g.u ? `<span class="u">${g.u}</span>` : ''}</div>
  <p id="mnn" class="mut" aria-live="polite">${L('Zvyšok receptu sa prepočíta podľa toho.', 'Zbytek receptu se přepočítá podle toho.')}</p>
  <div class="akcie" style="margin-top:16px"><button class="btn">${L('Prepočítať', 'Přepočítat')}</button>${stare ? `<button type="button" class="btn b2" data-nemam="${i}">${L('Zrušiť túto surovinu', 'Zrušit tuto surovinu')}</button>` : ''}</div></form>`;
  d.classList.add('hore'); if (!d.open) d.showModal(); $('#mnpol').focus(); $('#mnpol').select();
}
function mnCita() { const h = cisloZ($('#mnpol').value) * +($('#mnj')?.value || 1), g = mnO.r.gs[mnO.i], p = pomer(g, h); return h > 0 && p >= .02 && p <= 50 ? { g: mnO.i, h, b: g.a } : null }
function mnNahlad() {
  const x = mnCita(), e = $('#mnn'), { r, i } = mnO; if (!x) return e.textContent = cisloZ($('#mnpol').value) > 0 ? L('To je oproti receptu príliš málo alebo príliš veľa. Skontroluj číslo a jednotku.', 'To je oproti receptu příliš málo nebo příliš mnoho. Zkontroluj číslo a jednotku.') : $('#mnpol').value.trim() ? L('Zadaj množstvo ako číslo, napríklad 200 alebo 0,5.', 'Zadej množství jako číslo, například 200 nebo 0,5.') : L('Zvyšok receptu sa prepočíta podľa toho.', 'Zbytek receptu se přepočítá podle toho.');
  const s = spocitaj(r, [...mamV(r).filter(m => m.g !== i), x], false);
  e.textContent = 'Vyjde ' + des(s.f0, 2) + '× dávka.' + (s.urci !== i ? L(' V pomere máš najmenej: ', ' V poměru máš nejméně: ') + menoSk(r, s.urci) + '.' : '');
}
const prvaSur = ns => { for (const n of ns) if (Array.isArray(n)) { if (n[0] === 's') return n[1]; const x = prvaSur(n.slice(1)); if (x) return x } return '' };

document.addEventListener('click', e => {
  if (e.target.id === 'list') return e.target.close();
  const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.jaz) { if (s.jaz !== jaz) { const y = scrollY; jaz = s.jaz; lok.set('jaz', jaz); zostav(); kresli(); tik(); scrollTo(0, y); $(`[data-jaz="${jaz}"]`)?.focus({ preventScroll: true }) } }
  else if ('spat' in s) { if (zas.length > 1) history.back(); else { const x = teraz(); location.hash = x?.typ === 'recept' ? 'k-' + slug(POD.get(x.pod).kat) : x?.typ === 'kap' ? 'slovnik' : 'recepty' } }
  else if ('zavri' in s) $('#list').close();
  else if (s.mn) otvorMn(+s.mn);
  else if (s.nemam) { const r = teraz(), m = mamV(r).filter(x => x.g !== +s.nemam); $('#list').close(); ulozDavku(r, m.length ? { mam: m, cele: davky[r.id].cele } : null) }
  else if ('cele' in s) { const r = teraz(), d = davky[r.id]; ulozDavku(r, { mam: d.mam, cele: !d.cele }) }
  else if (s.sur) otvorSur(s.sur);
  else if (s.cas) { const k = b.closest('li')?.querySelector('h3')?.textContent || ''; casovac(+s.cas, (k ? k.replace(/\.$/, '') + ' – ' : '') + (teraz()?.nazov || '')) }
  else if ('stop' in s) { const id = +b.parentNode.dataset.id; tim = tim.filter(t => t.id !== id); lok.set('tim', tim); tik() }
  else if (s.obl) { const v = !D.oblubene[s.obl]; poloz('oblubene', s.obl, v ? { cas: Date.now() } : null); b.setAttribute('aria-pressed', v) }
  else if (s.hot) { const r = teraz(), h = hotove[r.id] ??= {}, v = !h[s.hot]; if (v) h[s.hot] = 1; else delete h[s.hot]; lok.set('hotove', hotove); b.setAttribute('aria-pressed', v); b.closest('li').classList.toggle('hot', v) }
  else if ('zrus' in s) { const r = teraz(), st = hotove[r.id]; delete hotove[r.id]; lok.set('hotove', hotove); kresli(); hlaska(L('Odškrtnutia sú zrušené.', 'Odškrtnutí jsou zrušená.'), L('Vrátiť', 'Vrátit'), () => { if (st) hotove[r.id] = st; lok.set('hotove', hotove); if (teraz() === r) kresli() }) }
  else if (s.dav) {
    const r = teraz(), d = davka(r), k = +s.dav, st = davky[r.id];
    if (d.mam && k) {   // z „mám“ späť na celé porcie alebo polovice dávky
      delete davky[r.id]; const z = davka(r).z, j = z || 2, v = Math.max(1, k > 0 ? Math.floor(d.f * j + 1.001) : Math.ceil(d.f * j - 1.001));
      davky[r.id] = z ? v : v / 2;
    } else if (!k) delete davky[r.id]; else davky[r.id] = d.z ? d.p + k : d.p + k * .5;
    if (davka(r).f === 1) delete davky[r.id]; ulozDavku(r, davky[r.id]);
    if (d.mam) hlaska(L('Zadané suroviny sú zrušené.', 'Zadané suroviny jsou zrušené.'), L('Vrátiť', 'Vrátit'), () => ulozDavku(r, st));
    $(`[data-dav="${k || 1}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
  else if ('donak' in s) { const r = teraz(), d = davka(r), f = d.f, c = { i: 0, gi: r.gi, gs: r.gs, mam: new Set, vaj: '' }, mam = new Set((d.mam || []).map(m => m.g)); let n = -1, p = 0; const cas = Date.now(); for (const g of r.sur) for (const x of g.p) { n++; const i0 = c.i, ht = T(x, f, c); if (jeHot(r, 's' + n) || c.i > i0 && mam.has(r.gi[i0])) continue; const div = document.createElement('div'); div.innerHTML = ht; poloz('nakup', r.id + '-' + n, { text: div.textContent, sur: prvaSur(x), recept: r.id, cas }); p++ } hlaska(p ? L('V nákupe: ', 'V nákupu: ') + mnoz(p, ...L(['položka', 'položky', 'položiek'], ['položka', 'položky', 'položek'])) + '.' : L('Všetko máš odškrtnuté.', 'Všechno máš odškrtnuté.'), p ? L('Otvoriť', 'Otevřít') : '', () => location.hash = 'nakup') }
  else if (s.nakh) { const h = HES.get(s.nakh); poloz('nakup', 'h-' + h.id, { text: h.meno + (h.upr ? ` (${h.upr})` : ''), sur: h.id, cas: Date.now() }); $('#list').close(); hlaska(L('Pridané do nákupu: ', 'Přidáno do nákupu: ') + h.meno + '.') }
  else if (s.kup) { const x = D.nakup[s.kup]; if (!x) return; const v = !x.hotovo; poloz('nakup', s.kup, { ...x, hotovo: v }); b.setAttribute('aria-pressed', v); b.closest('li').classList.toggle('hot', v) }
  else if (s.prec) { zmaz([s.prec]) }
  else if (s.vycisti) zmaz(Object.keys(D.nakup).filter(k => s.vycisti === '0' || D.nakup[k].hotovo));
  else if ('kopia' in s || 'posli' in s) { const t = nakupSkup().map(([n, p]) => { const z = p.filter(x => !x[1].hotovo); return z.length ? n + '\n' + z.map(([, x, h]) => '- ' + x.text + (h ? ' (' + h.fr + ')' : '')).join('\n') : '' }).filter(Boolean).join('\n\n'); if ('posli' in s) return void navigator.share({ text: t }).catch(() => {}); Promise.resolve().then(() => navigator.clipboard.writeText(t)).then(() => hlaska(L('Zoznam je skopírovaný.', 'Seznam je zkopírovaný.')), () => hlaska(L('Kopírovanie tu nie je povolené.', 'Kopírování tu není povolené.'))) }
  else if ('znova' in s) start();
});
function zmaz(ids) { if (!ids.length) return hlaska(L('Nič nie je odškrtnuté.', 'Nic není odškrtnuté.')); const st = ids.map(i => [i, D.nakup[i]]); ids.forEach(i => poloz('nakup', i, null)); $('#nakzoz').innerHTML = nakupZoz(); hlaska(L('Vymazané: ', 'Vymazáno: ') + mnoz(ids.length, ...L(['položka', 'položky', 'položiek'], ['položka', 'položky', 'položek'])) + '.', L('Vrátiť', 'Vrátit'), () => { st.forEach(([i, x]) => poloz('nakup', i, x)); if (cesta === 'nakup') $('#nakzoz').innerHTML = nakupZoz() }) }
let pozT;
document.addEventListener('input', e => {
  const v = e.target.value; if (e.target.id === 'mnpol' || e.target.id === 'mnj') return mnNahlad();
  if (e.target.id === 'hladaj' || e.target.id === 'hladajs') { const S = e.target.id === 'hladajs'; if (S) hladaneS = v; else lok.set('hladane', hladane = v); $('#vys').innerHTML = vysledky(v, S); $('#bezhl').hidden = !!v.trim() }
  if (e.target.id === 'novapol') lok.set('novapol', v);
  if (e.target.id === 'poznamka') { const id = teraz().id; clearTimeout(pozT); const u = () => poloz('poznamky', id, v.trim() ? { text: v.slice(0, 20000), cas: Date.now() } : null); D.poznamky[id] = { text: v }; lok.set('D', D); if (KK) { clearTimeout(pozT); pozT = setTimeout(() => { if (!v.trim()) delete D.poznamky[id]; lok.set('D', D) }, 800); return } caka['poznamky/' + id] = v.trim() ? { text: v.slice(0, 20000), cas: Date.now() } : 0; lok.set('caka', caka); pozT = setTimeout(u, 800) }
});
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'mnform') { const x = mnCita(), r = mnO.r; if (!x) return mnNahlad(), $('#mnpol').focus(); ulozDavku(r, { mam: [...mamV(r).filter(m => m.g !== x.g), x], cele: false }); return $('#list').close() } const i = $('#novapol'), t = i.value.trim(); if (!t) return; const x = hladaj(t), h = x?.h.find(h => [h.sk, h.cz].some(m => nrm(m) === nrm(t))); poloz('nakup', 'x-' + Date.now().toString(36), { text: t.slice(0, 300), sur: h?.id || '', cas: Date.now() }); i.value = ''; lok.set('novapol', ''); $('#nakzoz').innerHTML = nakupZoz(); i.focus() });

// ---------- zostaví dáta v zvolenom jazyku; štítky, čísla a poradie krokov sú v oboch rovnaké
const slova = t => nrm(t).replace(/[^a-z0-9]+/g, ' ');
function zostav() {
  const { a, b, t, c } = DATA, C = jaz === 'cz' ? c : null;
  TITUL = C?.titul || t || {}; KAT.length = 0; for (const m of [POD, REC, KAP, HES, STI, CESTA, POUZ]) m.clear();
  document.documentElement.lang = L('sk', 'cs');
  document.querySelectorAll('nav [data-cz]').forEach(e => e.textContent = L(e.dataset.sk, e.dataset.cz));
  const cs = (x, y) => x.localeCompare(y, L('sk', 'cs')), recepty = [];
  for (const x of a)
    if (x.typ === 'kat') { const k = { ...x, nazov: C?.kat[x.id] || x.nazov }; KAT.push(k); CESTA.set('k-' + slug(k.id), k) }
    else if (x.typ === 'pod') POD.set(x.id, { ...x, nazov: C?.pod[x.id] || x.nazov });
    else { const p = C?.r[x.id]; recepty.push(p ? { ...x, ...p, stare: c.stare.includes(x.id) } : { ...x, bezcz: !!C }) }
  if (C) recepty.sort((x, y) => x.pod === y.pod ? cs(x.nazov, y.nazov) : 0);   // v slovenčine je poradie už správne
  for (const r of recepty) { REC.set(r.id, r); CESTA.set('r-' + slug(r.id), r) }
  for (const x of b) {
    if (x.typ === 'kap') { const k = C ? C.kap[x.id] ? { ...x, ...C.kap[x.id] } : { ...x, bezcz: true } : x; KAP.set(k.id, k); CESTA.set('k-' + slug(k.id), k); continue }
    const h = { ...x, ...(C?.h[x.id] || {}) }; h.meno = velke(L(h.sk, h.cz)); h.kratko = h.meno.split(/[;(,]/)[0].trim();
    HES.set(h.id, h); [h.id, ...(h.alias || [])].forEach(s => STI.set(s, h.id)); h.h1 = slova([h.sk, h.cz, h.en, h.fr].join(' ')); h.h2 = slova(h.pozn ? holy(h.pozn) : '');
  }
  for (const x of a) if (x.typ === 'recept') {   // hľadá sa v oboch jazykoch naraz, ukáže sa názov v zvolenom
    const r = REC.get(x.id), p = c?.r[x.id], ukaz = r.sur.flatMap(g => g.p); r.hn = slova(x.nazov + ' ' + (p?.nazov || '')); r.hs = [];
    for (const v of p ? [x, p] : [x]) v.sur.flatMap(g => g.p).forEach((l, n) => {
      r.hs.push([slova(holy(l)), holy(ukaz[n]).replace(/^[\d½¼¾,–\s]+(?:(?:kg|g|ml|l|PL|ČL)(?=\s))?\s*/, '').split(/[,(]/)[0].trim()]);
      const od = ns => ns.forEach(n => { if (!Array.isArray(n)) return; if (n[0] === 's') { const h = HES.get(STI.get(n[1])); r.hs.push([h.h1, h.kratko.toLowerCase(), 1]); if (!POUZ.has(h.id)) POUZ.set(h.id, new Set); POUZ.get(h.id).add(r.id) } od(n.slice(1)) }); od(l);
    });
  }
}

// ---------- štart
async function start() {
  const st = $('#stav');
  try {
    const [a, b, t, c] = KK ? await KK.data() : await Promise.all(['recepty.json', 'slovnik.json', 'titul.json', 'cz.json'].map(async (f, i) => { const r = await fetch(f); if (!r.ok) { if (i > 1) return null; throw r.status } return r.json() }));
    DATA = { a, b, t, c: c || null }; if (!DATA.c) jaz = 'sk'; zostav();
  } catch (e) { if (st) { st.textContent = L('Recepty sa nepodarilo načítať. Skontroluj pripojenie. ', 'Recepty se nepodařilo načíst. Zkontroluj připojení. '); const b = document.createElement('button'); b.className = 'btn'; b.dataset.znova = ''; b.textContent = L('Skúsiť znova', 'Zkusit znovu'); st.append(b) } return }
  addEventListener('hashchange', chod); chod(); odznak(); tik(); pripoj(); KK?.hotovo(hlaska);
}
start();
}
