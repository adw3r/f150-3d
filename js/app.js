// Interface of the F-150 viewer: panels, bar, camera control and the frame loop. The 3D logic is in stage.js.
import { PARTS, CATS, UI, UIA, TRIMS, ENGINES } from './texts.js';
import { WEAK, DOCS, NCAP, UIX } from './docs.js';
import * as SV from './service.js';

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id), win = globalThis;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = { // localStorage can be blocked: fall back to memory
  mem: {}, ok: true,
  get(k) { try { const v = win.localStorage.getItem(k); return v === null ? this.mem[k] ?? null : v; } catch { this.ok = false; return this.mem[k] ?? null; } },
  set(k, v) { this.mem[k] = v; try { win.localStorage.setItem(k, v); } catch { this.ok = false; } },
};
const mq = q => { try { return win.matchMedia(q).matches; } catch { return false; } };
export const missing = new Set();
let lang = store.get('f150.lang') || (/^ru\b/i.test(win.navigator?.language || '') ? 'ru' : 'uk'); if (lang !== 'ru') lang = 'uk';
const T = k => { const v = UIA[lang][k] ?? UIX[lang][k] ?? UI[lang][k]; if (v === undefined) { missing.add(k); return k; } return v; };
const L = v => v == null ? '' : typeof v === 'object' ? v[lang] : String(v);
const h = (tag, a = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in a) { const v = a[k]; if (v == null || v === false) continue; if (k === 'on') for (const t in v) e.addEventListener(t, v[t]); else if (k === 'k') e.dataset.k = v; else if (k === 'class') e.className = v; else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(q => q != null && q !== false)); return e;
};
const ICONS = {
  explode: '<path d="M9 9h6v6H9zM12 6V2.5M12 21.5V18M6 12H2.5M21.5 12H18M10.5 4 12 2.5 13.5 4M10.5 20l1.5 1.5 1.5-1.5M4 10.5 2.5 12 4 13.5M20 10.5l1.5 1.5-1.5 1.5"/>',
  parts: '<path d="M4 6h.01M4 12h.01M4 18h.01M8 6h12M8 12h12M8 18h12"/>',
  xray: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  tune: '<path d="M5 4v7M5 15v5M12 4v3M12 11v9M19 4v9M19 17v3"/><circle cx="5" cy="13" r="2"/><circle cx="12" cy="9" r="2"/><circle cx="19" cy="15" r="2"/>',
  offroad: '<path d="m2.5 19 6-10 4 6 2.5-3.5 6.5 7.5z"/><circle cx="17" cy="6" r="2"/>',
  crash: '<path d="m12 3 1.8 5 5-1.8-1.8 5L22 13l-5 1.8 1 5-4.5-2.3L10 21l-.8-5L4 15.5l3.5-3.5L5 7.5l5 .8z"/>',
  weak: '<path d="M12 3.5 21.5 20h-19zM12 10v4.5M12 17.3v.01"/>',
  garage: '<path d="M3 20V9l9-5 9 5v11M7 20v-8h10v8M7 16h10"/>',
  service: '<path d="M14.5 6.5a4.5 4.5 0 0 1 5.8-1.7l-3 3 .3 1.7 1.7.3 3-3a4.5 4.5 0 0 1-6.3 5.5L8.5 20a2.1 2.1 0 0 1-3-3l7.5-7.5a4.5 4.5 0 0 1 1.5-3z" transform="translate(-1.5)"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>', back: '<path d="m14.5 5-7 7 7 7"/>', next: '<path d="m9.5 5 7 7-7 7"/>',
  home: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
};
const icon = n => { const s = h('span', { 'aria-hidden': 'true', style: 'display:flex' }); s.innerHTML = `<svg class="i" viewBox="0 0 24 24">${ICONS[n]}</svg>`; return s; };

/* ---------- state ---------- */
export const MODES = [['explode', 'mExplode'], ['parts', 'mParts'], ['xray', 'mXray'], ['tune', 'mTune'], ['offroad', 'mOff'], ['crash', 'mCrash'], ['weak', 'mWeak'], ['garage', 'mGarage'], ['service', 'mService'], ['menu', 'mMenu']];
const NEED3D = new Set(['explode', 'xray', 'tune', 'offroad']);
const HOME_CONF = { color: 0x1b4f8f, rim: 'steel', tyre: 'stock', lift: 0, extras: { eSteps: true }, trim: 'xl' };
export const COLOURS = [[0xeceeee, 'cWhite'], [0x1b4f8f, 'cBlue'], [0x6b6259, 'cStone'], [0xc9ccd0, 'cSilver'], [0x8f9499, 'cGrey'], [0x2b2e33, 'cGraph'], [0x0c0d0f, 'cBlack'], [0x7d1016, 'cRed'], [0x5c6b4a, 'cGreen'], [0xb35a22, 'cOrange']];
const RIMS = [['steel', 'wStock'], ['sport', 'wSport'], ['bead', 'wBead']], TYRES = [['stock', 'tStock', 816.6, 'tyreStock'], ['t33', 't33', 838, 'tyre33'], ['t35', 't35', 889, 'tyre35'], ['t37', 't37', 940, 'tyre37']];
const EXTRAS = ['eSteps', 'eFlares', 'eWinch', 'eSnorkel', 'eRack', 'eBar', 'eCanopy', 'eRoll', 'eHitch'], TRIMSET = { xl: ['steel', 'stock'], xlt: ['sport', 'stock'], lariat: ['sport', 'stock'], tremor: ['bead', 't33'], raptor: ['bead', 't35', true] };
const LAND = [['trail', 'oTrail'], ['rocks', 'oRocks'], ['dunes', 'oDunes'], ['ford', 'oFord'], ['side', 'oSide']], HITS = [['front', 'cFront'], ['offset', 'cOffset'], ['side', 'cSide'], ['rear', 'cRear']];
const XF = ['xAll', 'xEngine', 'xDrive', 'xChassis', 'xInterior'], SCN = [['dusk', 'sDusk'], ['day', 'sDay'], ['night', 'sNight'], ['studio', 'sceneStudio']];
export const SECTIONS = [['filters', 'svFilters'], ['fluids', 'svFluids'], ['plan', 'svPlan'], ['fuses', 'svFuses'], ['wheels', 'svWheels'], ['doubt', 'svDoubt']];
const cleanConf = c => { const o = structuredClone(HOME_CONF); if (!c || typeof c !== 'object') return o; if (Number.isInteger(c.color) && c.color >= 0 && c.color <= 0xffffff) o.color = c.color; if (RIMS.some(r => r[0] === c.rim)) o.rim = c.rim; if (TYRES.some(r => r[0] === c.tyre)) o.tyre = c.tyre; if (TRIMS.some(r => r.id === c.trim)) o.trim = c.trim; o.lift = clamp(Math.round(+c.lift || 0), 0, 150); o.extras = {}; for (const e of EXTRAS) o.extras[e] = !!c.extras?.[e]; return o; };
const touch = mq('(pointer:coarse)'), calm = mq('(prefers-reduced-motion:reduce)');
export const ui = { mode: null, open: false, part: null, sub: null, conf: structuredClone(HOME_CONF), q: '', cat: 'all', xl: .25, xf: 'xAll', ex: 0, land: 'trail', kmh: 8, hit: 'front', ckmh: 56, slow: true, hitDone: false, weak: null, eng: 0, sec: 'filters', box: 'hood', fq: '', scene: 'dusk', spin: false, dims: false, quality: store.get('f150.quality') || (touch ? 'low' : 'high'), no3d: false, edit: null, del: null };
let S = null, renderer = null, live = [], markers = [], portrait = true, W = 1, H = 1, returnTo = null;
const saves = { get: () => { try { const a = JSON.parse(store.get('f150.garage') || '[]'); return Array.isArray(a) ? a.filter(x => x && x.id && typeof x.name === 'string').map(x => ({ id: String(x.id), name: x.name.slice(0, 60), conf: cleanConf(x.conf) })) : []; } catch { return []; } }, set: a => store.set('f150.garage', JSON.stringify(a)) };

/* ---------- controls used in panels ---------- */
const btn = (k, label, on, o = {}) => h('button', { type: 'button', class: 'b' + (o.pr ? ' pr' : ''), k, disabled: o.off, on: { click: on } }, label);
const seg = (k, list, cur, on, label, nw) => h('div', { class: 'seg' + (nw ? ' nw' : ''), role: 'group', 'aria-label': label }, list.map(([id, t]) => h('button', { type: 'button', k: k + id, 'aria-pressed': String(id === cur), on: { click: () => on(id) } }, t)));
const sw = (k, label, val, on, off) => h('button', { type: 'button', role: 'switch', class: 'sw', k, 'aria-checked': String(!!val), disabled: off, on: { click: () => on(!val) } }, h('span', {}, label), h('i', { 'aria-hidden': 'true' }));
const range = (k, label, [min, max, step], val, fmt, on) => { const b = h('b', {}, fmt(val)), i = h('input', { type: 'range', k, min, max, step, value: String(val), 'aria-label': label, 'aria-valuetext': fmt(val), on: { input: e => { const v = +e.target.value; b.textContent = fmt(v); i.setAttribute('aria-valuetext', fmt(v)); on(v); } } }); return h('label', { class: 'rg' }, h('span', {}, h('span', {}, label), b), i); };
const h3 = t => h('h3', {}, t), note = t => h('p', { class: 'note' }, t), warn = t => h('p', { class: 'warn' }, t);
const link = (url, label, small) => h('a', { class: 'lk', href: url, target: '_blank', rel: 'noopener noreferrer' }, label, small ? h('small', {}, small) : null);
const stats = list => h('div', { class: 'st' }, list.map(([k, v]) => h('div', {}, h('b', {}, v), k)));
const row = (k, title, small, on, lead) => h('button', { type: 'button', class: 'li', k, on: { click: on } }, lead, h('span', {}, title, small ? h('small', {}, small) : null), icon('next'));
const dl = rows => h('dl', {}, rows.map(([k, v, s]) => h('div', {}, h('dt', {}, k), h('dd', {}, v, s ? h('small', {}, s) : null))));
const badge = w => h('i', { class: 'nb' + (w.kind === 'recall' ? ' r' : '') }, String(WEAK.indexOf(w) + 1));
const low = s => s.toLocaleLowerCase().replace(/ё/g, 'е');

/* ---------- panels ---------- */
export const matchPart = (id, q) => { q = low(q.trim()); return !q || [PARTS[id].uk[0], PARTS[id].ru[0], id].some(s => low(s).includes(q)); };
function partList(box) {
  const ids = Object.keys(PARTS).filter(id => (ui.cat === 'all' || PARTS[id].cat === ui.cat) && matchPart(id, ui.q)); box.replaceChildren();
  for (const c in CATS) { const g = ids.filter(id => PARTS[id].cat === c); if (!g.length) continue; box.append(h3(L(CATS[c])), ...g.map(id => row('p-' + id, PARTS[id][lang][0], S?.hidden.has(id) ? T('hidden') : null, () => showPart(id, true)))); }
  if (!ids.length) box.append(note(T('nothing')));
}
const trimTexts = () => note(TRIMS.find(t => t.id === ui.conf.trim)[lang][1]);
const engineCard = e => [h('p', {}, e[lang]), stats([[T('power'), `${e.hp} ${T('hp')}`], [T('torque'), `${Math.round(e.lbft * 1.35582)} ${T('nm')}`]])];
const tyre = () => TYRES.find(t => t[0] === ui.conf.tyre);
const setConf = c => { Object.assign(ui.conf, c); if (S) S.apply(ui.conf); render(); };
const only3d = () => ui.no3d ? [warn(T('only3d'))] : null;

const PANELS = {
  explode: () => only3d() || [range('ex', T('mExplode'), [0, 100, 1], Math.round(ui.ex * 100), v => v === 0 ? T('whole') : v === 100 ? T('apart') : v + '%', v => setExplode(v / 100)), note(T('explodeNote')), S && (S.hidden.size || S.iso) ? btn('all', T('showAll'), showAll) : null],
  parts: () => {
    const box = h('div', { class: 'pl' }); partList(box);
    return [h('input', { class: 'in', type: 'search', k: 'q', placeholder: T('search'), 'aria-label': T('search'), value: ui.q, enterkeyhint: 'search', autocomplete: 'off', on: { input: e => { ui.q = e.target.value; partList(box); } } }),
      seg('c-', [['all', T('all')], ...Object.keys(CATS).map(c => [c, L(CATS[c])])], ui.cat, c => { ui.cat = c; render(); }, T('mParts'), true), box];
  },
  xray: () => only3d() || [h3(T('xWhat')), seg('x-', XF.map(k => [k, T(k)]), ui.xf, f => { ui.xf = f; S?.setXray({ level: ui.xl, focus: f }); render(); }, T('xWhat')),
    range('xl', T('xLevel'), [0, 100, 1], Math.round(ui.xl * 100), v => v + '%', v => { ui.xl = v / 100; S?.setXray({ level: ui.xl, focus: ui.xf }); }), note(T('xNote'))],
  tune: () => {
    if (ui.no3d) return only3d(); const c = ui.conf, t = tyre(), real = 100 * t[2] / TYRES[0][2];
    return [h3(T('color')), h('div', { class: 'cl', role: 'group', 'aria-label': T('color') }, COLOURS.map(([v, n]) => h('button', { type: 'button', k: 'col' + v, 'aria-label': T(n), title: T(n), 'aria-pressed': String(v === c.color), on: { click: () => setConf({ color: v }) } }, h('i', { style: 'background:#' + v.toString(16).padStart(6, '0') })))),
      h3(T('trimNow')), seg('t-', TRIMS.map(x => [x.id, x[lang][0]]), c.trim, id => { const [rim, ty, fl] = TRIMSET[id]; setConf({ trim: id, rim, tyre: ty, extras: { ...c.extras, eFlares: !!fl } }); }, T('trimNow')), trimTexts(), note(T('trimNote')),
      h3(T('wheels')), seg('r-', RIMS.map(([i, k]) => [i, T(k)]), c.rim, rim => setConf({ rim }), T('wheels')),
      h3(T('tyres')), seg('y-', TYRES.map(x => [x[0], T(x[1])]), c.tyre, ty => setConf({ tyre: ty }), T('tyres')), h('p', {}, T(t[3])),
      t[0] === 'stock' ? null : note(`${T('tyreGeneral')} ${T('speedo')} ${real.toFixed(1)} ${T('kmh')}.`),
      range('lift', T('lift'), [0, 150, 5], c.lift, v => `${v} ${T('mm')}`, v => { c.lift = v; S?.apply(c); fillGeo(); }),
      h3(T('sizes')), geoBox(), note(T('liftNote')),
      h3(T('extras')), ...EXTRAS.map(e => sw('e-' + e, T(e), c.extras[e], v => { const x = { ...c.extras, [e]: v }; if (v && e === 'eCanopy') x.eRoll = false; if (v && e === 'eRoll') x.eCanopy = false; setConf({ extras: x }); })),
      btn('reset', T('reset'), () => setConf(structuredClone(HOME_CONF)))];
  },
  offroad: () => {
    if (ui.no3d) return only3d(); const tr = ['wFL', 'wFR', 'wRL', 'wRR'].map(k => { const u = h('u'), n = h('span', {}, '0'); return { u, n, e: h('div', {}, h('i', {}, u), n, h('br'), T(k)) }; }), roll = h('b', {}, '0°'), pit = h('b', {}, '0°');
    live.push(() => { const o = S?.off; if (!o) return; o.travel.forEach((t, i) => { tr[i].u.style.transform = `translateY(${(-t / .16 * 20).toFixed(1)}px)`; tr[i].n.textContent = (t * 100).toFixed(0); }); roll.textContent = Math.abs(o.r * 57.3).toFixed(0) + '°'; pit.textContent = Math.abs(o.p * 57.3).toFixed(0) + '°'; });
    return [h3(T('terrain')), seg('l-', LAND.map(([i, k]) => [i, T(k)]), ui.land, l => { ui.land = l; S?.startOff(l); if (S?.off) S.off.speed = ui.kmh; render(); }, T('terrain'), true),
      range('kmh', T('speed'), [0, 40, 1], ui.kmh, v => `${v} ${T('kmh')}`, v => { ui.kmh = v; if (S?.off) S.off.speed = v; }),
      h('div', { class: 'st' }, h('div', {}, roll, T('roll')), h('div', {}, pit, T('pitch'))), h3(`${T('travel')}: ${T('maxTravel')}`), h('div', { class: 'tr' }, tr.map(t => t.e)), note(T('oNote'))];
  },
  crash: () => {
    const info = S?.cr?.info, C = ui.no3d ? [] : [warn(T('cNote'))];
    if (!ui.no3d) C.push(seg('h-', HITS.map(([i, k]) => [i, T(k)]), ui.hit, x => { ui.hit = x; if (ui.hitDone) { S?.endCrash(); ui.hitDone = false; } crashView(); render(); }, T('cType')),
      range('ck', T('speed'), [10, 100, 1], ui.ckmh, v => `${v} ${T('kmh')}`, v => { ui.ckmh = v; }), sw('slow', T('cSlow'), ui.slow, v => { ui.slow = v; render(); }),
      h('div', { class: 'bs' }, btn('go', ui.hitDone ? T('cReplay') : T('cGo'), runCrash, { pr: true, off: !S }), btn('fix', T('cRestore'), () => { S?.endCrash(); ui.hitDone = false; render(); }, { off: !ui.hitDone })),
      info ? stats([[T('energy'), `${Math.round(info.e)} ${T('kj')}`], [T('fall'), `${info.h.toFixed(1)} ${T('m')}`], [T('gload'), `${Math.round(info.g)} ${T('gUnit')}`]]) : null, info ? note(T('cAgain')) : null);
    C.push(h3(T('cReal')), h('p', {}, T('cRealText')), link(DOCS[3].url, DOCS[3].label), h3(T('nhtsaT')), h('p', {}, NCAP[lang]), link(DOCS[4].url, DOCS[4].label)); return C;
  },
  weak: () => {
    const w = WEAK.find(x => x.id === ui.weak); if (!w) return [...WEAK.map(x => row('w-' + x.id, x[lang][0], `${T(x.kind)} · ${x.years}`, () => showWeak(x.id), badge(x))), note(T('wNote')), link('https://www.nhtsa.gov/recalls', T('vinCheck'))];
    const [, what, todo] = w[lang]; return [dl([[T(w.kind), w.no], [T('years'), w.years]]), h3(T('symptom')), h('p', {}, what), todo ? h3(T('todo')) : null, todo ? h('p', {}, todo) : null, h3(T('source')), link(w.url, w.src), PARTS[w.part] ? row('wp', PARTS[w.part][lang][0], T('part'), () => showPart(w.part, true)) : null, note(T('wNote'))];
  },
  garage: () => {
    const list = saves.get();
    return [btn('save', T('gSave'), () => { const n = saves.get(); let i = n.length + 1; while (n.some(x => x.name === `${T('gName')} ${i}`)) i++; const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); n.unshift({ id, name: `${T('gName')} ${i}`, conf: cleanConf(ui.conf) }); saves.set(n); ui.edit = id; ui.del = null; render(); }, { pr: true }),
      h3(T('gSaved')), list.length ? null : note(T('gEmpty')),
      ...list.map(x => { const rn = v => { v = v.trim().slice(0, 60); if (v) saves.set(saves.get().map(y => y.id === x.id ? { ...y, name: v } : y)); ui.edit = null; render(); }; let inp;
        return h('div', { class: 'gs' }, ui.edit === x.id ? (inp = h('input', { class: 'in', k: 'nm', value: x.name, maxlength: 60, 'aria-label': T('gNameL'), on: { keydown: e => { if (e.key === 'Enter') rn(inp.value); } } })) : h('p', {}, h('b', {}, x.name), h('br'), h('span', { class: 'note' }, confLine(x.conf))),
          h('div', { class: 'seg', style: 'margin-top:8px' }, ui.edit === x.id ? btn('ok-' + x.id, T('gDone'), () => rn(inp.value)) : [btn('ld-' + x.id, T('gLoad'), () => { setConf(cleanConf(x.conf)); say(T('gLoaded')); }), btn('rn-' + x.id, T('gRename'), () => { ui.edit = x.id; render(); $('panel').querySelector('[data-k="nm"]')?.focus(); })],
            btn('rm-' + x.id, ui.del === x.id ? T('gSure') : T('gDelete'), () => { if (ui.del !== x.id) { ui.del = x.id; return render(); } saves.set(saves.get().filter(y => y.id !== x.id)); ui.del = null; render(); }))); }),
      note(store.ok ? T('gLocal') : T('gNoStore'))];
  },
  service: () => [seg('s-', SECTIONS.map(([i, k]) => [i, T(k)]), ui.sec, s => { ui.sec = s; render(true); }, T('svSection'), true), ...SERVICE[ui.sec]()],
  menu: () => {
    if (ui.sub === 'about') return [h('p', {}, T('aboutText')), note(T('est'))];
    if (ui.sub === 'sources') return [h3(T('docs')), ...DOCS.map(d => link(d.url, d.label, d[lang])), h3(T('srcDraw')), ...SV.DRAWINGS.map(d => link(d.url, d.label, d[lang])), h3(T('srcManual')), ...SV.MANUALS.map(m => link(m.url, m.label)), link(SV.GEARBOX.url, 'NHTSA, MC-11037559', T('gearboxT')), h3(T('srcFault')), ...WEAK.map(w => link(w.url, w.src, w[lang][0]))];
    const busy = !!(S?.off || S?.cr), op = (k, t) => sw('o-' + k, T(t), S?.open[k].to, v => { S.open[k].to = v ? 1 : 0; if (calm) S.open[k].v = S.open[k].to - .001; render(); }, busy || !S);
    return [h3(T('mLang')), seg('lg-', [['uk', 'Українська'], ['ru', 'Русский']], lang, setLang, T('mLang')),
      ...(ui.no3d ? [] : [h3(T('mScene')), seg('sc-', SCN.map(([i, k]) => [i, T(k)]), ui.scene, s => { ui.scene = s; S?.setScene(s); render(); }, T('mScene')),
        sw('lamps', T('mLights'), S?.lights, v => { S?.setLights(v); render(); }), op('doors', 'mDoors'), op('hood', 'mHood'), op('gate', 'mGate'),
        sw('dims', T('mDims'), ui.dims, v => { setDims(v); render(); }, busy), ui.dims ? note(T('factory')) : null, sw('spin', T('mSpin'), ui.spin, v => { ui.spin = v; render(); }),
        h3(T('quality')), seg('ql-', [['high', T('qHigh')], ['low', T('qLow')]], ui.quality, q => { ui.quality = q; store.set('f150.quality', q); setQuality(); render(); }, T('quality')), btn('home', T('resetView'), goHome)]),
      row('about', T('about'), null, () => { ui.sub = 'about'; render(true); }), row('sources', T('sources'), null, () => { ui.sub = 'sources'; render(true); })];
  },
};
const confLine = c => [TRIMS.find(t => t.id === c.trim)[lang][0], T((COLOURS.find(x => x[0] === c.color) || COLOURS[1])[1]), T(TYRES.find(t => t[0] === c.tyre)[1]), c.lift ? `${T('lift')} ${c.lift} ${T('mm')}` : null].filter(Boolean).join(' · ');
let geoEl = null; const geoBox = () => { geoEl = h('div'); fillGeo(); return geoEl; };
const fillGeo = () => { if (!geoEl) return; const g = S?.geometry(), c = ui.conf, byFord = g?.stock && c.trim !== 'raptor' && c.trim !== 'tremor' && !c.extras.eRack && !c.extras.eBar; geoEl.replaceChildren(...(g ? [stats([[T('clearance'), `${g.clear} ${T('mm')}`], [T('approach'), g.app.toFixed(1) + '°'], [T('departure'), g.dep.toFixed(1) + '°'], [T('heightL'), `${g.height} ${T('mm')}`]]), h('p', { class: 'note', style: 'margin-top:10px' }, byFord ? T('factory') : T('estimate'))] : [note(T('loading'))])); };

/* service */
const engines = () => [...SV.FILTERS.cols.map((c, i) => [i, c]), [5, T('diesel')]];
const pages = r => r ? `${T('page')} ${r.replaceAll(' / ', ', ')} (2021, 2022, 2023)` : null;
const engPick = () => seg('g-', engines(), ui.eng, e => { ui.eng = e; render(); }, T('engineL'), true);
const engInfo = () => { const n = { 2: 'eb35', 3: 'v8', 4: 'pb' }[ui.eng]; return n ? engineCard(ENGINES.find(e => e.id === n)) : []; };
const sheet = (t, d) => ui.eng === 5 ? [note(L(SV.NOTES.diesel)), dl(d.map(r => [L(r.k), L(r.v), `${T('page')} ${r.p} (2021)`]))] : [dl(t.rows.slice(0, -1).map(r => [L(r.k), L(r.v[ui.eng])])), note(pages(L(t.rows.at(-1).v[ui.eng])))];
const srcNote = () => [note(L(SV.NOTES.src)), ...SV.MANUALS.map(m => link(m.url, m.label))];
export function findFuses(q, box) { // number, amps ("15 A") or words in either language
  q = low(q.trim()); const list = SV.FUSES[box]; if (!q) return list; const no = q.match(/^(?:№|#|f)\s*(\d+)$/), am = q.match(/^(\d+(?:[.,]\d+)?)\s*(?:а|a|amp|ампер\p{L}*)$/u), num = q.match(/^\d+(?:[.,]\d+)?$/), dot = s => s.replace(',', '.');
  const byNo = (f, n) => f.n.split(', ').includes(n), amps = f => (typeof f.a === 'string' ? f.a : f.a.ru).match(/\d+(?:\.\d+)?/g) || [];
  if (no) return list.filter(f => byNo(f, no[1])); if (am) return list.filter(f => amps(f).includes(dot(am[1]))); if (num) return [...list.filter(f => byNo(f, q)), ...list.filter(f => !byNo(f, q) && amps(f).includes(dot(q)))];
  return list.filter(f => q.split(/\s+/).every(w => typeof f.t === 'string' ? low(f.t).includes(w) : low(f.t.uk).includes(w) || low(f.t.ru).includes(w)));
}
const fuseRow = (f, box) => h('div', { class: 'fu' }, h('b', {}, f.n), h('span', {}, L(f.t), box === 'hood' && SV.FUSES.disputed.includes(f.n) ? h('small', {}, T('disputed')) : null), h('em', {}, /^[\d.]+$/.test(L(f.a)) ? `${L(f.a)} ${T('fAmp')}` : L(f.a)));
function fuseList(box) {
  box.replaceChildren(); const F = SV.FUSES, q = ui.fq.trim();
  for (const b of q ? ['hood', 'cabin'] : [ui.box]) { const r = findFuses(q, b); if (q) { box.append(h3(`${T(b === 'hood' ? 'fHood' : 'fCabin')}. ${T('fFound')}: ${r.length}`)); } else box.append(note(L(b === 'hood' ? F.whereHood : F.whereCabin))); box.append(...r.map(f => fuseRow(f, b))); if (!q) box.append(note(L(b === 'hood' ? F.relays : F.unused))); }
}
const SERVICE = {
  filters: () => [engPick(), ...engInfo(), h3(T('partNo')), ...sheet(SV.FILTERS, SV.DIESEL.filters), warn(L(SV.NOTES.vin)), ui.eng === 5 ? null : note(L(SV.NOTES.fuel)), ...srcNote()],
  fluids: () => [engPick(), ...sheet(SV.FLUIDS, SV.DIESEL.fluids), note(L(SV.NOTES.coolant)), h3(T('forAll')), dl(SV.OTHER.map(r => [L(r.k), L(r.v), pages(r.p)])), h3(T('gearboxT')), warn(L(SV.GEARBOX.t)), link(SV.GEARBOX.url, 'NHTSA, MC-11037559'), warn(L(SV.NOTES.vin)), ...srcNote()],
  plan: () => [dl(SV.INTERVALS.map(r => [L(r.k), L(r.v)])), note(L(SV.NOTES.dust)), warn(L(SV.CONFLICTS[0])), note(L(SV.NOTES.isrc)), ...srcNote()],
  wheels: () => [dl(SV.WHEELS.map(r => [L(r.k), L(r.v)])), warn(L(SV.NOTES.vin)), ...srcNote()],
  doubt: () => [h3(T('conflictsT')), ...SV.CONFLICTS.map(c => h('p', {}, L(c))), h3(T('gearboxT')), h('p', {}, L(SV.GEARBOX.t)), link(SV.GEARBOX.url, 'NHTSA, MC-11037559'), h3(T('svFuses')), ...SV.FUSES.conflicts.map(c => h('p', {}, L(c))), warn(L(SV.NOTES.vin))],
  fuses: () => { const box = h('div'); fuseList(box); const F = SV.FUSES;
    return [h('input', { class: 'in', type: 'search', k: 'fq', placeholder: T('fSearch'), 'aria-label': T('fSearch'), value: ui.fq, autocomplete: 'off', on: { input: e => { ui.fq = e.target.value; fuseList(box); } } }), note(T('fHint')),
      seg('b-', [['hood', T('fHood')], ['cabin', T('fCabin')]], ui.box, b => { ui.box = b; ui.fq = ''; render(); }, T('fBox')), warn(`${L(F.years)} ${T('fVin')}`), box, h3(T('conflictsT')), ...F.conflicts.map(c => note(L(c))), note(L(F.src)), link(SV.MANUALS[0].url, SV.MANUALS[0].label)]; },
};

/* part sheet */
function partPanel(id) {
  const p = PARTS[id], hid = S?.hidden.has(id), W2 = WEAK.filter(w => w.part === id);
  return [note(L(CATS[p.cat]) + (hid ? ' · ' + T('hidden') : '')), h('p', {}, p[lang][1]),
    S ? h('div', { class: 'bs' }, btn('foc', T('focus'), () => { S.focus(id, portrait); setFly(); }, { off: hid }), btn('iso', S.iso === id ? T('showRest') : T('isolate'), () => { S.isolate(S.iso === id ? null : id); if (S.iso) { S.focus(id, portrait); setFly(); } render(); }, { off: hid }),
      btn('hid', hid ? T('unhide') : T('hide'), () => { if (hid) { S.hidden.delete(id); S.select(id); } else { if (S.iso === id) S.isolate(null); S.hide(id); } render(); }), S.hidden.size || S.iso ? btn('all', T('showall'), showAll) : null) : null,
    ...(id === 'engine' ? ENGINES.flatMap(e => [h3(e.name), ...engineCard(e)]) : []),
    W2.length ? h3(T('faultsHere')) : null, ...W2.map(w => row('w-' + w.id, w[lang][0], `${T(w.kind)} · ${w.years}`, () => { ui.part = null; go('weak'); showWeak(w.id); }, badge(w)))];
}
const title = () => ui.part ? PARTS[ui.part][lang][0] : ui.mode === 'weak' && ui.weak ? WEAK.find(w => w.id === ui.weak)[lang][0] : ui.mode === 'menu' && ui.sub ? T(ui.sub) : T(MODES.find(m => m[0] === ui.mode)[1]);
const canBack = () => ui.part ? ui.mode !== null : (ui.mode === 'weak' && ui.weak) || (ui.mode === 'menu' && ui.sub);

/* ---------- drawing the interface ---------- */
export function render(top) {
  const P = $('panel'), old = P.querySelector?.('.pb'), scroll = top ? 0 : old?.scrollTop || 0, hs = top ? [] : [...(old?.querySelectorAll?.('.nw') || [])].map(e => e.scrollLeft), key = document.activeElement?.dataset?.k; live = []; geoEl = null;
  document.documentElement.lang = lang; document.title = T('title'); $('title').textContent = 'Ford F-150'; $('sub').textContent = ui.no3d ? `${T('nogl')} ${T('noGlNote')}` : T('sub'); $('loadt').textContent = T('loading'); $('view').setAttribute('aria-label', T('view3d')); $('view').setAttribute('role', 'application');
  const B = $('bar'), sx = B.scrollLeft || 0; B.setAttribute('aria-label', T('modes'));
  B.replaceChildren(...MODES.filter(m => !ui.no3d || !NEED3D.has(m[0])).map(([id, k]) => h('button', { type: 'button', k: 'm-' + id, 'aria-pressed': String(ui.mode === id), 'aria-expanded': String(ui.mode === id && ui.open), 'aria-controls': 'panel', on: { click: () => { if (ui.mode === id && ui.open && !ui.part && !canBack() && !ui.no3d) return closePanel(); go(id); } } }, icon(id), T(k)))); B.scrollLeft = sx;
  $('tools').replaceChildren(...(S ? [S.hidden.size || S.iso ? h('button', { type: 'button', k: 'tall', on: { click: showAll } }, icon('eye'), T('showAll')) : null, h('button', { type: 'button', k: 'thome', 'aria-label': T('resetView'), title: T('resetView'), on: { click: goHome } }, icon('home'))].filter(Boolean) : []));
  P.hidden = !ui.open; document.body.classList.toggle('open', ui.open);
  if (ui.open) {
    const kids = (ui.part ? partPanel(ui.part) : PANELS[ui.mode]()).flat().filter(x => x != null && x !== false);
    const head = h('div', { class: 'ph' }, canBack() ? h('button', { type: 'button', k: 'back', 'aria-label': T('back'), on: { click: back } }, icon('back')) : null, h('h2', { id: 'ptitle', tabindex: '-1' }, title()), ui.no3d ? null : h('button', { type: 'button', k: 'close', 'aria-label': T('close'), on: { click: closePanel } }, icon('close')));
    const body = h('div', { class: 'pb', k: 'pb' }, kids); dragHead(head); P.replaceChildren(head, body); P.style.transform = ''; body.scrollTop = scroll; [...(body.querySelectorAll?.('.nw') || [])].forEach((e, i) => { e.scrollLeft = hs[i] || 0; if (top || !hs.length) e.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); });
  } else P.replaceChildren();
  if (key) document.querySelector?.(`[data-k="${key}"]`)?.focus?.({ preventScroll: true });
  drawMarks(); wake(); live.forEach(f => f());
}
function dragHead(head) {
  let y0 = null, t0 = 0, d = 0; const P = $('panel'), end = () => { if (y0 === null) return; const fast = d > 24 && d / (performance.now() - t0) > .5; y0 = null; P.classList.remove('drag'); if (d > 80 || fast) closePanel(); else P.style.transform = ''; };
  head.addEventListener('pointerdown', e => { if (!portrait || ui.no3d || e.target.closest?.('button')) return; y0 = e.clientY; t0 = performance.now(); d = 0; P.classList.add('drag'); head.setPointerCapture?.(e.pointerId); });
  head.addEventListener('pointermove', e => { if (y0 === null) return; d = Math.max(0, e.clientY - y0); P.style.transform = `translateY(${d}px)`; }); head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
}
let sayT = 0; const say = t => { const e = $('hint'); e.textContent = t; e.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { e.hidden = true; }, 4500); sayT.unref?.(); };

/* ---------- moving between modes ---------- */
export function go(mode) {
  const changed = mode !== ui.mode; ui.part = null; ui.sub = null; if (mode !== 'garage') ui.edit = ui.del = null; if (mode === 'weak') ui.weak = null; ui.mode = mode; ui.open = true;
  if (S) sync(mode, changed); render(changed); const b = $('bar').querySelector?.(`[data-k="m-${mode}"]`); b?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
  if (changed) $('ptitle')?.focus?.({ preventScroll: true }); $('hint').hidden = true;
}
function sync(mode, changed) { // the menu keeps a running drive or crash so the scene can be changed meanwhile
  if (mode !== 'xray' && mode !== 'parts' && S.xray) S.setXray(null); if (mode !== 'weak' && S.weakMode) { S.setWeak(false); S.select(null); }
  if (mode !== 'menu') {
    if (mode !== 'offroad') S.stopOff(); if (mode !== 'crash' && S.cr) { S.endCrash(); ui.hitDone = false; }
    if (S.sel) S.select(null);
    if (['weak', 'offroad', 'crash', 'tune', 'garage'].includes(mode)) { const apart = ui.ex > .05; ui.ex = S.explode.to = 0; if (calm) S.explode.v = .001; if (apart) goHome(); }
    if (['weak', 'offroad', 'crash'].includes(mode)) { S.showAll(); setDims(false); for (const k in S.open) S.open[k].to = 0; }
  }
  if (mode === 'xray') S.setXray({ level: ui.xl, focus: ui.xf });
  if (mode === 'weak') { S.setWeak(true); if (changed) goHome(); }
  if (mode === 'offroad' && !S.off) { S.startOff(ui.land); S.off.speed = ui.kmh; goHome(); }
  if (mode === 'crash' && !S.cr) crashView();
}
function closePanel() { ui.open = false; if (ui.part) { ui.part = null; S?.select(null); } render(); $('bar').querySelector?.(`[data-k="m-${ui.mode}"]`)?.focus?.({ preventScroll: true }); }
function back() { if (ui.part) { ui.part = null; S?.select(null); const w = ui.mode === 'weak' && WEAK.find(x => x.id === ui.weak); if (w) S?.select(w.part); if (returnTo !== null) { const s = returnTo; returnTo = null; render(); const b = $('panel').querySelector?.('.pb'); if (b) b.scrollTop = s; return; } } else if (ui.mode === 'weak') { ui.weak = null; S?.select(null); } else ui.sub = null; render(); }
export function showPart(id, fromList) { if (!PARTS[id]) return; returnTo = fromList ? $('panel').querySelector?.('.pb')?.scrollTop || 0 : null; if (!ui.mode) { ui.mode = 'parts'; } ui.part = id; ui.open = true; if (S && S.t.parts[id]) { S.select(id); if (fromList && !S.hidden.has(id)) { S.focus(id, portrait); setFly(); } } render(true); }
export function showWeak(id) { const w = WEAK.find(x => x.id === id); if (!w) return; ui.part = null; ui.weak = id; ui.open = true; if (S) { S.select(w.part); S.flyTo(S.world2(w.at), 1.25, portrait); setFly(); } render(true); }
function showAll() { S?.showAll(); if (ui.part) S?.select(ui.part); render(); }
export function setLang(l) { lang = l === 'ru' ? 'ru' : 'uk'; store.set('f150.lang', lang); render(); }
function setDims(v) { ui.dims = v; if (!S) return; if (v) { const apart = ui.ex > .05; ui.ex = S.explode.to = 0; if (apart) goHome(); } S.setDims(v); drawMarks(); }
const setFly = () => { if (calm && S?.flight) S.flight.dur = .001; wake(); };
const V3 = (x, y, z) => S.camera.position.clone().set(x, y, z);
const view = (p, t) => { const a = V3(...p), b = V3(...t); if (portrait) a.sub(b).multiplyScalar(2.0).add(b); S.fly(a, b); setFly(); };
// on a phone the whole truck has to fit the narrow side of the screen
function homeView(st = S) { const o = st.home(portrait); if (portrait) o.p.set(.82, .175, -.55).normalize().multiplyScalar(clamp(2.75 * H / (.268 * W), 11, 27)).add(o.t); return o; }
const spread = () => portrait ? .5 : .38;
function goHome() { if (!S) return; if (S.cr) return crashView(); const o = homeView(); S.fly(o.p, o.t); setFly(); if (ui.ex > .02) { S.flight.p1.sub(o.t).multiplyScalar(1 + spread() * ui.ex); o.t.y += .85 * ui.ex; S.flight.p1.add(o.t); } }
function crashView() { if (!S) return; const [p, t] = { front: [[2.4, 3.0, -9.2], [1.3, .85, 0]], offset: [[1.6, 3.1, -9.2], [1.3, .85, 0]], side: [[4.4, 2.7, -7.6], [.3, .85, 0]], rear: [[-2.4, 2.9, -9.2], [-1.4, .85, 0]] }[ui.hit]; view(p, t); }
function runCrash() { if (!S) return; S.startCrash(ui.hit, ui.ckmh, ui.slow); ui.hitDone = true; crashView(); render(); }
function setExplode(v) { // step back as the parts spread
  const d = v - ui.ex; ui.ex = v; if (!S) return; if (ui.dims) setDims(false); S.explode.to = v; if (calm) S.explode.v = v + (v > .5 ? -.001 : .001); S.flight = null; const c = S.camera.position, t = S.target, k = (1 + spread() * v) / (1 + spread() * (v - d)); c.sub(t).multiplyScalar(k); t.y = clamp(t.y + d * .85, 0, 4); c.add(t);
}

/* ---------- camera control ---------- */
const spd = { a: 0, b: 0 }, pts = new Map(); let moved = 0, downAt = 0, multi = false, pinch = null;
export function orbit(a, b) { if (!S) return; const c = S.camera.position, t = S.target, v = c.clone().sub(t), r = v.length(), th = Math.atan2(v.x, v.z) - a, ph = clamp(Math.acos(clamp(v.y / r, -1, 1)) - b, .12, Math.min(2.0, Math.acos(clamp((.22 - t.y) / r, -1, 1)))); c.set(t.x + r * Math.sin(ph) * Math.sin(th), t.y + r * Math.cos(ph), t.z + r * Math.sin(ph) * Math.cos(th)); S.dirty = Math.max(S.dirty, 2); }
export function zoom(k) { if (!S) return; S.flight = null; const v = S.camera.position.clone().sub(S.target), r = clamp(v.length() * k, 1.4, 42); S.camera.position.copy(S.target).addScaledVector(v.normalize(), r); S.dirty = Math.max(S.dirty, 2); }
export function pan(dx, dy) { if (!S) return; S.flight = null; const c = S.camera, s = 2 * c.position.distanceTo(S.target) * Math.tan(c.fov * Math.PI / 360) / H, e = c.matrixWorld.elements, o = S.target.clone(); S.target.x = clamp(o.x + (-e[0] * dx + e[4] * dy) * s, -5, 5); S.target.y = clamp(o.y + (-e[1] * dx + e[5] * dy) * s, .1, 4); S.target.z = clamp(o.z + (-e[2] * dx + e[6] * dy) * s, -4, 4); c.position.add(S.target.clone().sub(o)); S.dirty = Math.max(S.dirty, 2); }
function bindView(el) {
  const two = () => { const [p, q] = [...pts.values()]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)) }; };
  el.addEventListener('pointerdown', e => { if (!S) return; el.setPointerCapture?.(e.pointerId); if (!pts.size) { moved = 0; multi = false; downAt = performance.now(); } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); spd.a = spd.b = 0; if (pts.size === 2) { multi = true; pinch = two(); } $('hint').hidden = true; });
  el.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p || !S) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); wake();
    if (pts.size === 2) { const n = two(); zoom(pinch.d / n.d); pan(n.x - pinch.x, n.y - pinch.y); pinch = n; return; } if (pts.size > 2 || moved < 6) return;
    S.flight = null; if (e.buttons === 2 || e.shiftKey) return pan(dx, dy); const k = 4.2 / Math.min(W, H); orbit(dx * k, dy * k); spd.a = dx * k * 60; spd.b = dy * k * 60; spd.t = performance.now();
  });
  const up = e => { if (!pts.delete(e.pointerId)) return; if (pts.size) { pinch = null; if (pts.size === 2) pinch = two(); return; } if (performance.now() - (spd.t || 0) > 60 || calm || multi) spd.a = spd.b = 0; if (e.type === 'pointerup' && !multi && moved < 8 && performance.now() - downAt < 500 && !e.button) tap(e); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -120, 120) * .0018)); wake(); }, { passive: false });
  el.addEventListener('keydown', e => { const m = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (m) { S && (S.flight = null); orbit(...m); } else if (e.key === '+' || e.key === '=') zoom(.88); else if (e.key === '-') zoom(1.14); else if (e.key === 'Home') goHome(); else return; e.preventDefault(); wake(); });
  document.addEventListener('gesturestart', e => e.preventDefault());
}
function tap(e) { if (!S || S.off || S.cr) return; const r = $('view').getBoundingClientRect(), id = S.pick((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); if (id && PARTS[id]) showPart(id); else if (ui.part) { if (ui.mode === 'parts') closePanel(); else back(); } }

/* ---------- markers over the picture ---------- */
function drawMarks() {
  const M = $('marks'); markers = []; if (S) {
    if (ui.mode === 'weak') for (const w of WEAK) markers.push({ at: () => S.world2(w.at), e: h('button', { type: 'button', class: 'mk', 'aria-label': w[lang][0], 'aria-pressed': String(ui.weak === w.id), k: 'mk-' + w.id, on: { click: () => showWeak(w.id) } }, badge(w)) });
    if (ui.dims) for (const [k, n, mm] of [['length', 'length', 5884], ['wheelbase', 'wheelbase', 3694], ['width', 'width', 2030], ['height', 'height', 1961]]) markers.push({ at: () => S.world2(S.dims.at[k], false), e: h('span', { class: 'dm' }, `${T(n)} ${mm} ${T('mm')}`), wide: true });
  } M.replaceChildren(...markers.map(m => m.e)); if (S) S.dirty = Math.max(S.dirty, 2); placeMarks();
}
function placeMarks() { for (const m of markers) { const p = S.project(m.at()), x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H; m.e.style.visibility = p.front ? '' : 'hidden'; m.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` + (m.wide ? ' translate(-50%,-50%)' : ''); } }

/* ---------- frame loop: runs only while something moves ---------- */
const off = { x: 0, y: 0 }; let raf = 0, last = 0, idle = 0, n = 0;
function want() { if (!ui.open || ui.no3d) return [0, portrait ? 20 : 26]; const r = $('panel').getBoundingClientRect(); return portrait ? [0, (H - r.top) / 2 - 24] : [-(r.right) / 2, 26]; }
export function wake() { idle = 0; if (S && !raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } }
function tick(t) {
  raf = 0; if (!S || document.hidden) return; const dt = clamp((t - last) / 1000, .001, .05); last = t;
  if (Math.abs(spd.a) + Math.abs(spd.b) > .02 && !pts.size) { orbit(spd.a * dt, spd.b * dt); const k = Math.exp(-dt * 6); spd.a *= k; spd.b *= k; } if (ui.spin && !pts.size && !S.flight) orbit(dt * .22, 0);
  const [x, y] = want(), k = calm ? 1 : Math.min(1, dt * 9); if (Math.abs(x - off.x) + Math.abs(y - off.y) > .5) { off.x += (x - off.x) * k; off.y += (y - off.y) * k; S.dirty = Math.max(S.dirty, 2); }
  if (S.update(dt)) { paint(); idle = 0; } else idle++; if (live.length && ++n % 6 === 0) live.forEach(f => f());
  if (idle < 20) raf = requestAnimationFrame(tick);
}
export function paint() {
  const c = S.camera, floor = .22 + (S.off ? Math.max(0, S.world.height(c.position.x, c.position.z)) : 0); if (c.position.y < floor) c.position.y = floor; c.lookAt(S.target); c.setViewOffset(W, H, off.x, off.y, W, H); c.updateMatrixWorld(); if (calm) S.shake = 0; S.render(); placeMarks();
}
function setQuality() { if (!renderer || !S) return; const hi = ui.quality === 'high'; renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, hi ? 2 : 1.5)); renderer.setSize(W, H, false); const s = S.world.sun.shadow, z = hi ? 2048 : 1024; if (s.mapSize.x !== z) { s.mapSize.set(z, z); s.map?.dispose(); s.map = null; } S.shadow(); wake(); }
export function resize() {
  W = Math.max(1, document.body.clientWidth || win.innerWidth || 390); H = Math.max(1, document.body.clientHeight || win.innerHeight || 844); const was = portrait; portrait = W < 720 && W / H < 1; const B = document.body.classList; B.toggle('side', !portrait); B.toggle('low', !portrait && H < 520);
  if (S) { renderer.setSize(W, H, false); S.dirty = Math.max(S.dirty, 3); if (was !== portrait) goHome(); wake(); }
}

/* ---------- start ---------- */
const pause = () => new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
export async function boot(o = {}) {
  resize(); render(); bindView($('view'));
  for (const t of ['pointerdown', 'input', 'click', 'keydown']) win.addEventListener(t, wake, { capture: true, passive: true });
  win.addEventListener('resize', resize); win.addEventListener('orientationchange', resize); document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (S) S.dirty = Math.max(S.dirty, 2); wake(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.open) { if (canBack()) back(); else if (!ui.no3d) closePanel(); } });
  const vv = win.visualViewport; vv?.addEventListener('resize', () => { const kb = Math.max(0, H - vv.height - vv.offsetTop); document.documentElement.style.setProperty('--kb', (kb > 120 ? kb - 60 : 0) + 'px'); wake(); });
  await pause();
  try {
    const THREE = await import('three'), { Stage } = await import('./stage.js'), cv = $('view'); renderer = o.renderer || new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); say(T('lost')); }); cv.addEventListener('webglcontextrestored', () => { S.shadow(); wake(); });
    const st = new Stage(renderer, { aspect: W / H, quality: ui.quality === 'high' ? 1 : .5 }); st.setScene(ui.scene); st.apply(ui.conf); const p = homeView(st); st.camera.position.copy(p.p); st.target.copy(p.t); S = st; setQuality(); if (ui.mode) sync(ui.mode, true);
    render(); if (!ui.open) say(T('hintTap'));
  } catch (e) { S = null; ui.no3d = true; document.body.classList.add('no3d'); if (!o.quiet) console.warn('3D is not available:', e?.message || e); if (!ui.mode || NEED3D.has(ui.mode)) go('parts'); else render(); }
  $('load').hidden = true; return S;
}
if (!win.F150_MANUAL_BOOT) boot();
