/* =========================================================
   Ikadou — page de recherche des biens (liste + carte)
   ========================================================= */
import {
  CONFIG, $, $$, esc, norm, reduced, fine, fmtX, fmtE, fmtShort, humanMonths,
  BIENS, byRef, KINDS, KIND_ALIAS, cloud, bienUrl, ctx, monthsFor, initWhatsApp, track, secHTML, loadLeaflet, tiles,
  fmtM, saveProjet,
} from './common.js';
import { projetByKind, MODELES, TERRAIN_OFFRE, PROGRAMMES } from './offres.js';

initWhatsApp();

const BUDGETS = { XOF: [10e6, 15e6, 25e6, 50e6, 75e6, 100e6, 150e6], EUR: [15000, 25000, 50000, 75000, 100000, 150000, 250000] };
const SURFACES = [0, 250, 300, 500];
const SORTERS = {
  'price-asc': (a, b) => a.prix_num - b.prix_num,
  'price-desc': (a, b) => b.prix_num - a.prix_num,
  'surface-desc': (a, b) => (b.surface_m2 || 0) - (a.surface_m2 || 0),
  security: (a, b) => b.sec.level - a.sec.level || a.prix_num - b.prix_num,
};
const DEFAULTS = { q: '', kind: 'all', max: Infinity, surf: 0, tf: false, sort: 'price-asc', cur: 'XOF' };
const st = { ...DEFAULTS };
let area = null;              // zone de carte choisie par le visiteur (LatLngBounds Leaflet)
let base = [], shown = [];    // biens filtrés (hors zone) / biens affichés dans la liste
let openRef = null, pushed = false;
const baseTitle = document.title;

// index de recherche + position sur la carte (quartier, léger décalage si plusieurs biens au même point)
{
  const seen = {};
  BIENS.forEach((b) => {
    b.hay = norm([b.ref, b.zone, b.city, b.title, b.label].join(' '));
    if (b.lat == null || b.lng == null) return;
    const key = b.lat.toFixed(3) + ',' + b.lng.toFixed(3);
    const k = (seen[key] = (seen[key] || 0) + 1);
    const a = k * 2.4, d = k > 1 ? 0.0022 * Math.ceil(k / 5) : 0;
    b.ll = [b.lat + Math.cos(a) * d, b.lng + Math.sin(a) * d];
  });
}

// ---------------------------------------------------------------- adresse de la page ↔ filtres
function readURL() {
  const p = new URLSearchParams(location.search);
  st.q = (p.get('q') || '').trim().slice(0, 60);
  const t = KIND_ALIAS[p.get('type')] || p.get('type');
  st.kind = KINDS.some((k) => k.id === t) ? t : 'all';
  const m = Number(p.get('max')); st.max = m > 0 ? Math.round(m) : Infinity;
  const s = Number(p.get('surface')); st.surf = SURFACES.indexOf(s) > 0 ? s : 0;
  st.tf = p.get('tf') === '1';
  st.sort = SORTERS[p.get('tri')] ? p.get('tri') : 'price-asc';
  st.cur = p.get('devise') === 'EUR' ? 'EUR' : 'XOF';
  const ref = p.get('bien');
  return ref && byRef[ref] ? ref : null;
}
function urlFor(ref) {
  const p = new URLSearchParams();
  if (st.q) p.set('q', st.q);
  if (st.kind !== 'all') p.set('type', st.kind);
  if (st.max !== Infinity) p.set('max', String(st.max));
  if (st.surf) p.set('surface', String(st.surf));
  if (st.tf) p.set('tf', '1');
  if (st.sort !== 'price-asc') p.set('tri', st.sort);
  if (st.cur === 'EUR') p.set('devise', 'EUR');
  if (ref) p.set('bien', ref);
  const qs = p.toString();
  return location.pathname + (qs ? '?' + qs : '');
}
const syncURL = () => history.replaceState({ bien: openRef }, '', urlFor(openRef));

// ---------------------------------------------------------------- filtrage
function baseList() {
  const words = norm(st.q).split(/\s+/).filter(Boolean);
  return BIENS.filter((b) => (st.kind === 'all' || b.kind === st.kind)
    && b.prix_num <= st.max
    && (!st.surf || (b.surface_m2 || 0) >= st.surf)
    && (!st.tf || b.sec.level === 3)
    && words.every((w) => b.hay.indexOf(w) >= 0)).sort(SORTERS[st.sort]);
}
const inArea = (b) => !area || (b.ll && area.contains(b.ll));
const isFiltered = () => !!(st.q || st.kind !== 'all' || st.max !== Infinity || st.surf || st.tf);

// ---------------------------------------------------------------- rendus
const priceHTML = (b) => (st.cur === 'EUR'
  ? `<strong>${fmtE(b.eur)}</strong><span>${fmtX(b.prix_num)}</span>`
  : `<strong>${fmtX(b.prix_num)}</strong><span>≈ ${fmtE(b.eur)}</span>`);
const placeName = (b) => (norm(b.zoneS).indexOf(norm(b.city)) >= 0 ? b.zoneS : b.zoneS + ' · ' + b.city);
const pinPrice = (b) => fmtShort(st.cur === 'EUR' ? b.eur : b.prix_num, st.cur);

function cardHTML(b, i) {
  const imgs = b.imgs.slice(0, 6);
  const media = imgs.length
    ? imgs.map((u, k) => `<img ${i < 4 && !k ? '' : 'loading="lazy" '}decoding="async" alt="${k ? '' : esc(b.title + ', ' + b.zoneS)}" src="${esc(cloud(u, 'c_fill,w_640,ar_4:3,g_auto,f_auto,q_auto'))}">`).join('')
    : '<span class="noimg">Photo sur demande</span>';
  const nav = imgs.length > 1
    ? `<button type="button" class="rc-nav rc-prev" aria-label="Photo précédente"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg></button>
       <button type="button" class="rc-nav rc-next" aria-label="Photo suivante"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg></button>
       <span class="rc-dots" aria-hidden="true">${imgs.map((_, k) => `<i${k ? '' : ' class="is-on"'}></i>`).join('')}</span>`
    : '';
  return `<article class="rcard" data-ref="${esc(b.ref)}" style="--i:${Math.min(i, 10)}">
    <div class="rc-media" data-open="${esc(b.ref)}">
      <div class="rc-track">${media}</div>
      <span class="card-type">${esc(b.label)}</span>${nav}
    </div>
    <div class="rc-body">
      <div class="rc-row"><span class="rc-place">${esc(placeName(b))}</span>${secHTML(b.sec)}</div>
      <h2 class="rc-title"><a class="rc-link" href="${esc(bienUrl(b.ref))}" data-open="${esc(b.ref)}">${esc(b.title)}</a></h2>
      <p class="rc-meta">${esc(b.label)}${b.surface_m2 ? ' · ' + b.surface_m2 + '&nbsp;m²' : ''}</p>
      <p class="rc-price">${priceHTML(b)}</p>
    </div>
  </article>`;
}
function emptyHTML() {
  if (area && base.length) {
    return `<div class="s-empty"><h2>Aucun bien dans cette zone de la carte.</h2>
      <p>${base.length > 1 ? base.length + ' biens correspondent' : '1 bien correspond'} à vos critères ailleurs.</p>
      <button type="button" class="btn btn-dark" data-action="all-map">Voir toute la carte</button></div>`;
  }
  return `<div class="s-empty"><h2>Aucun bien avec ces critères.</h2>
    <p>Élargissez la recherche, ou dites-nous ce que vous cherchez : on vous répond sur WhatsApp.</p>
    <div class="s-empty-ctas"><button type="button" class="btn btn-dark" data-action="reset">Tout effacer</button>
    <a class="btn btn-wa" data-wa="search" href="#" target="_blank" rel="noopener">Décrire mon projet</a></div></div>`;
}
function wherePhrase() {
  if (area) return 'dans cette zone de la carte';
  if (st.q) return `pour « ${st.q} »`;
  const cities = ['Bamako', 'Kati', 'Ségou'].filter((c) => base.some((b) => b.city === c));
  if (!cities.length) return '';
  return 'à ' + (cities.length > 1 ? cities.slice(0, -1).join(', ') + ' et ' + cities[cities.length - 1] : cities[0]);
}

// ---------------------------------------------------------------- encadré « projet » : renvoie vers la partie du site la plus utile
const minTC = Math.min.apply(null, MODELES.map((m) => m.terrain.maison)) + TERRAIN_OFFRE.prix;
const HINTS = {
  terrain: { t: 'Un terrain et une maison neuve ?', s: `Parcelle de 300 m² et maison F2 à F5 clés en main, dès ${fmtM(minTC)}, terrain compris.`, href: 'construire.html?terrain=non', cta: 'Voir les maisons' },
  villa: { t: 'Vous préférez du neuf ?', s: `Maison F4 de 120 m² dans le programme de Kati (${fmtM(PROGRAMMES[0].prixMin).replace(' M FCFA', '')} à ${fmtM(PROGRAMMES[0].prixMax)}), ou maison construite pour vous.`, href: 'programmes.html', cta: 'Voir les programmes' },
  immeuble: { t: 'Peu d’immeubles en ce moment.', s: 'Dites-nous votre budget et le quartier : on vous envoie les nouveaux immeubles en premier.', wa: 'rare', cta: 'Être prévenu' },
  commerce: { t: 'Peu de locaux commerciaux en ce moment.', s: 'Dites-nous votre activité, votre budget et le quartier : on vous prévient dès qu’un local arrive.', wa: 'rare', cta: 'Être prévenu' },
  all: { t: 'Vous voulez faire construire ?', s: 'Sur votre terrain ou avec un terrain de 300 m² : maisons F2 à F5, prix et financement sur 20 ans.', href: 'construire.html', cta: 'Faire construire' },
};
function renderHint() {
  const el = $('#projetHint'); if (!el) return;
  const h = HINTS[st.kind] || HINTS.all, p = projetByKind(st.kind);
  if (p) saveProjet(p.id);
  el.innerHTML = `<p><b>${esc(h.t)}</b> ${esc(h.s)}</p>` + (h.wa
    ? `<a class="s-hint-go" data-wa="${h.wa}" data-projet="${p ? p.id : ''}" href="#" target="_blank" rel="noopener">${esc(h.cta)} →</a>`
    : `<a class="s-hint-go" href="${h.href}">${esc(h.cta)} →</a>`);
}

const resultsEl = $('#results');
function render(opts = {}) {
  base = baseList();
  shown = base.filter(inArea);
  const n = shown.length;
  $('#count').textContent = n;
  $('#countLabel').textContent = n > 1 ? 'biens' : 'bien';
  $('#whereLabel').textContent = wherePhrase();
  $('#allMap').hidden = !area;
  renderHint();
  resultsEl.innerHTML = n ? shown.map(cardHTML).join('') : emptyHTML();
  updateControls();
  drawPins();
  if (opts.fit) fitTo(base, true);
  updateToggle();
  syncURL();
}

// ---------------------------------------------------------------- contrôles
const qIn = $('#q');
$('#kinds').innerHTML = [{ id: 'all', label: 'Tous' }].concat(KINDS)
  .map((k) => `<button type="button" class="fchip" role="radio" data-kind="${k.id}" aria-checked="false">${esc(k.label)}</button>`).join('');
{
  const zones = Array.from(new Set(BIENS.map((b) => b.zoneS))).filter((z) => ['Bamako', 'Kati', 'Ségou'].indexOf(z) < 0).sort((a, b) => a.localeCompare(b, 'fr'));
  $('#zonesList').innerHTML = ['Bamako', 'Kati', 'Ségou'].concat(zones).map((z) => `<option value="${esc(z)}"></option>`).join('');
}
function buildBudget() {
  const vals = BUDGETS[st.cur].map((v) => (st.cur === 'EUR' ? Math.round(v * CONFIG.eur) : v));
  if (st.max !== Infinity && vals.indexOf(st.max) < 0) { vals.push(st.max); vals.sort((a, b) => a - b); }
  const label = (v) => 'Jusqu’à ' + (st.cur === 'EUR' ? fmtE(Math.round(v / CONFIG.eur / 100) * 100) : fmtShort(v, 'XOF') + ' FCFA');
  const sel = $('#fMax');
  sel.innerHTML = '<option value="">Tous budgets</option>' + vals.map((v) => `<option value="${v}">${label(v)}</option>`).join('');
  sel.value = st.max === Infinity ? '' : String(st.max);
}
function updateControls() {
  $$('#kinds [data-kind]').forEach((c) => { const on = c.dataset.kind === st.kind; c.classList.toggle('is-on', on); c.setAttribute('aria-checked', on); });
  buildBudget();
  $('#budgetChip').classList.toggle('is-on', st.max !== Infinity);
  $('#fSurf').value = String(st.surf);
  $('#surfChip').classList.toggle('is-on', !!st.surf);
  $('#fTf').classList.toggle('is-on', st.tf); $('#fTf').setAttribute('aria-pressed', st.tf);
  $('#fSort').value = st.sort;
  $$('[data-cur]').forEach((x) => { const on = x.dataset.cur === st.cur; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); });
  $('#reset').hidden = !(isFiltered() || area);
  $('#qClear').hidden = !qIn.value;
}
const refilter = () => render({ fit: !area });

$('#kinds').addEventListener('click', (e) => { const c = e.target.closest('[data-kind]'); if (!c) return; st.kind = c.dataset.kind; refilter(); });
$('#fMax').addEventListener('change', (e) => { st.max = e.target.value ? Number(e.target.value) : Infinity; refilter(); });
$('#fSurf').addEventListener('change', (e) => { st.surf = Number(e.target.value) || 0; refilter(); });
$('#fTf').addEventListener('click', () => { st.tf = !st.tf; refilter(); });
$('#fSort').addEventListener('change', (e) => { st.sort = e.target.value; render(); });
$$('[data-cur]').forEach((x) => x.addEventListener('click', () => { st.cur = x.dataset.cur; render(); }));

let qTimer = 0;
function applyQuery() {
  clearTimeout(qTimer);
  const v = qIn.value.trim().slice(0, 60);
  if (v === st.q) return;
  st.q = v; area = null;
  render({ fit: true });
}
qIn.addEventListener('input', () => { $('#qClear').hidden = !qIn.value; clearTimeout(qTimer); qTimer = setTimeout(applyQuery, 280); });
$('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); applyQuery(); qIn.blur(); });
$('#qClear').addEventListener('click', () => { qIn.value = ''; applyQuery(); qIn.focus(); });

function resetAll() {
  const cur = st.cur;
  Object.assign(st, DEFAULTS, { cur });
  qIn.value = ''; area = null;
  render({ fit: true });
}
function showAllMap() { area = null; $('#redo').hidden = true; render({ fit: true }); }
$('#reset').addEventListener('click', resetAll);
$('#allMap').addEventListener('click', showAllMap);
resultsEl.addEventListener('click', (e) => {
  const a = e.target.closest('[data-action]');
  if (!a) return;
  if (a.dataset.action === 'reset') resetAll(); else showAllMap();
});

// ---------------------------------------------------------------- photos des cartes (carrousel)
function slide(track, dir) {
  const n = track.children.length, w = track.clientWidth;
  const i = (Math.round(track.scrollLeft / w) + dir + n) % n;
  track.scrollTo({ left: i * w, behavior: reduced ? 'auto' : 'smooth' });
}
resultsEl.addEventListener('scroll', (e) => {
  const t = e.target;
  if (!t.classList || !t.classList.contains('rc-track')) return;
  const i = Math.round(t.scrollLeft / t.clientWidth);
  $$('.rc-dots i', t.parentNode).forEach((d, k) => d.classList.toggle('is-on', k === i));
}, true);

// ---------------------------------------------------------------- ouverture d'une fiche
document.addEventListener('click', (e) => {
  const nav = e.target.closest('.rc-nav');
  if (nav) { e.preventDefault(); e.stopPropagation(); slide($('.rc-track', nav.parentNode), nav.classList.contains('rc-next') ? 1 : -1); return; }
  const o = e.target.closest('[data-open]');
  if (!o || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // clic modifié : nouvel onglet natif
  e.preventDefault();
  openBien(o.dataset.open, 'push');
});

// ---------------------------------------------------------------- survol liste ↔ carte
let hotRef = null;
const cardOf = (ref) => resultsEl.querySelector(`.rcard[data-ref="${CSS.escape(ref)}"]`);
function markerHot(m, on) { const el = m.getElement(); if (el) el.classList.toggle('is-hot', on); m.setZIndexOffset(on ? 1000 : 0); }
function setHot(ref) {
  if (ref === hotRef) return;
  if (hotRef && markerOf[hotRef]) markerHot(markerOf[hotRef], false);
  hotRef = ref;
  if (ref && markerOf[ref]) markerHot(markerOf[ref], true);
}
function cardHot(ref, on) { const c = cardOf(ref); if (c) c.classList.toggle('is-hot', on); }
if (fine) {
  resultsEl.addEventListener('mouseover', (e) => { const c = e.target.closest('.rcard'); setHot(c ? c.dataset.ref : null); });
  resultsEl.addEventListener('mouseleave', () => setHot(null));
}

// ---------------------------------------------------------------- carte
let L = null, map = null, layer = null, markerOf = {}, userMove = false, ignoreUntil = 0, mapP = null;
function initMap() {
  if (!mapP) mapP = loadLeaflet().then((lib) => {
    L = lib;
    map = L.map('map', { zoomControl: false, minZoom: 6, maxZoom: 17 });
    L.control.zoom({ position: 'topright' }).addTo(map);
    tiles(L).addTo(map);
    layer = L.layerGroup().addTo(map);
    // on ne relance la recherche que si c'est le visiteur qui a bougé la carte
    const el = map.getContainer();
    ['mousedown', 'touchstart', 'wheel', 'keydown'].forEach((ev) => el.addEventListener(ev, (e) => {
      if (!e.target.closest('.leaflet-popup')) userMove = true;
    }, { passive: true }));
    map.on('zoomend', drawPins);
    map.on('moveend', onMoveEnd);
    fitTo(base, false);
    drawPins();
  }).catch(() => { $('#map').innerHTML = '<p class="s-mapfail">Carte indisponible pour le moment.</p>'; });
  return mapP;
}
function fitTo(list, animate) {
  if (!map) return;
  const pts = list.filter((b) => b.ll).map((b) => b.ll);
  if (!pts.length) return;
  // Ségou est à 230 km : on cadre sur Bamako et Kati quand il y en a, Ségou reste dans la liste
  const near = pts.filter((p) => p[1] < -7.3);
  const use = near.length ? near : pts;
  userMove = false;
  if (use.length === 1) map.setView(use[0], 14, { animate });
  else map.fitBounds(use, { padding: [56, 56], maxZoom: 14, animate });
}
function onMoveEnd() {
  if (!userMove || Date.now() < ignoreUntil) { userMove = false; return; }
  userMove = false;
  if ($('#followMap').checked) { area = map.getBounds(); $('#redo').hidden = true; render(); }
  else $('#redo').hidden = false;
}
function drawPins() {
  if (!map) return;
  layer.clearLayers(); markerOf = {};
  // regroupe les étiquettes qui se chevauchent à ce niveau de zoom
  const groups = [];
  base.forEach((b) => {
    if (!b.ll) return;
    const p = map.latLngToLayerPoint(b.ll);
    const g = groups.find((x) => Math.abs(x.p.x - p.x) < 64 && Math.abs(x.p.y - p.y) < 28);
    if (g) g.items.push(b); else groups.push({ p, items: [b] });
  });
  groups.forEach((g) => {
    const one = g.items.length === 1, b0 = g.items[0];
    const ll = one ? b0.ll : L.latLngBounds(g.items.map((b) => b.ll)).getCenter();
    const icon = L.divIcon({
      className: one ? 'spin spin-' + b0.sec.level : 'spin spin-group', iconSize: null,
      html: `<span>${one ? esc(pinPrice(b0)) : g.items.length + ' biens'}</span>`,
    });
    const m = L.marker(ll, { icon, title: one ? b0.title + ' — ' + b0.zoneS : g.items.length + ' biens', riseOnHover: true }).addTo(layer);
    m.on('click', () => (one || map.getZoom() >= 15 ? openPop(g.items, m) : map.fitBounds(L.latLngBounds(g.items.map((b) => b.ll)), { padding: [90, 90], maxZoom: Math.min(16, map.getZoom() + 4) })));
    if (fine) {
      m.on('mouseover', () => g.items.forEach((b) => cardHot(b.ref, true)));
      m.on('mouseout', () => g.items.forEach((b) => cardHot(b.ref, false)));
    }
    g.items.forEach((b) => { markerOf[b.ref] = m; });
  });
  if (hotRef && markerOf[hotRef]) markerHot(markerOf[hotRef], true);
}
const popCard = (b) => `<a class="spop-card" href="${esc(bienUrl(b.ref))}" data-open="${esc(b.ref)}">
  ${b.imgs[0] ? `<img src="${esc(cloud(b.imgs[0], 'c_fill,w_560,h_336,g_auto,f_auto,q_auto'))}" alt="">` : '<span class="spop-noimg">Photo sur demande</span>'}
  <span class="spop-body"><span class="spop-place">${esc(placeName(b))}</span><b>${esc(b.title)}</b>${secHTML(b.sec)}<span class="spop-price">${priceHTML(b)}</span></span></a>`;
const popRow = (b) => `<a class="spop-row" href="${esc(bienUrl(b.ref))}" data-open="${esc(b.ref)}">
  ${b.imgs[0] ? `<img src="${esc(cloud(b.imgs[0], 'c_fill,w_128,h_96,g_auto,f_auto,q_auto'))}" alt="">` : '<span class="spop-noimg"></span>'}
  <span><b>${esc(b.title)}</b><small>${esc(b.zoneS)} · ${st.cur === 'EUR' ? fmtE(b.eur) : fmtX(b.prix_num)}</small></span></a>`;
function openPop(items, m) {
  ignoreUntil = Date.now() + 900;   // le recadrage automatique du popup ne relance pas la recherche
  const one = items.length === 1;
  L.popup({ className: 'spop', maxWidth: 300, minWidth: one ? 260 : 280, offset: [0, -12], autoPanPaddingTopLeft: [16, 64], autoPanPaddingBottomRight: [16, 16] })
    .setLatLng(m.getLatLng())
    .setContent(one ? popCard(items[0]) : `<div class="spop-list">${items.map(popRow).join('')}</div>`)
    .openOn(map);
}
$('#redo').addEventListener('click', () => { if (!map) return; area = map.getBounds(); $('#redo').hidden = true; render(); });
$('#followMap').addEventListener('change', (e) => { if (e.target.checked && !$('#redo').hidden) $('#redo').click(); });

// ---------------------------------------------------------------- mobile : bascule liste / carte
const toggle = $('#mapToggle');
function updateToggle() {
  const on = document.body.classList.contains('show-map');
  $('#mapToggleLabel').textContent = on ? `Liste (${shown.length})` : 'Carte';
  toggle.classList.toggle('is-map', on);
  toggle.setAttribute('aria-pressed', on);
}
toggle.addEventListener('click', () => {
  const on = !document.body.classList.contains('show-map');
  document.body.classList.toggle('show-map', on);
  updateToggle();
  if (on) initMap().then(() => { if (map) { map.invalidateSize(); if (!area) fitTo(base, false); } });
});
const desktop = matchMedia('(min-width: 901px)');
const onLayout = () => {
  if (!desktop.matches) return;
  document.body.classList.remove('show-map'); updateToggle();
  initMap().then(() => map && map.invalidateSize());
};
if (desktop.addEventListener) desktop.addEventListener('change', onLayout); else desktop.addListener(onLayout);

// hauteur de la barre de recherche (la carte se cale dessous)
const sbar = $('#sbar');
const setBarH = () => { document.documentElement.style.setProperty('--barH', sbar.offsetHeight + 'px'); if (map) map.invalidateSize(); };
if (window.ResizeObserver) new ResizeObserver(setBarH).observe(sbar); else window.addEventListener('resize', setBarH);
setBarH();

// ---------------------------------------------------------------- FICHE (tiroir)
const drawer = $('#drawer'), drawerBody = $('#drawerBody'), drawerPanel = $('.drawer-panel', drawer);
let lastFocus = null, dMap = null;
function dreamLine(b) {
  const m = monthsFor(b);
  if (m === 0) return 'Avec votre apport actuel, <strong>ce bien est déjà à votre portée.</strong>';
  if (m <= 120) return `En épargnant ${fmtE(ctx.sim.epargne)} par mois, ce bien peut être à vous <strong>dans ${humanMonths(m)}.</strong>`;
  return 'Un beau projet à porter <strong>à plusieurs, en famille ou entre associés.</strong>';
}
function openBien(ref, how) {
  const b = byRef[ref]; if (!b) return;
  if (!openRef) lastFocus = document.activeElement;
  openRef = ref;
  const big = b.imgs.map((u) => cloud(u, 'c_limit,w_1400,f_auto,q_auto'));
  drawerBody.innerHTML = `
    <div class="d-media">${big[0] ? `<img id="dImg" src="${esc(big[0])}" alt="${esc(b.title)}">` : '<span class="noimg d-noimg">Photo sur demande</span>'}
      ${big.length > 1 ? `<div class="d-thumbs">${big.map((u, i) => `<button class="${i ? '' : 'is-on'}" data-src="${esc(u)}" aria-label="Photo ${i + 1}"><img src="${esc(cloud(b.imgs[i], 'c_fill,w_120,h_90,f_auto,q_auto'))}" alt=""></button>`).join('')}</div>` : ''}
    </div>
    <div class="d-content">
      <div><p class="d-kicker">${esc(b.label)} · ${esc(b.city)} · Réf. ${esc(b.ref)}</p><h2 class="d-title" id="drawerTitle">${esc(b.title)}</h2><p class="d-kicker d-zone">${esc(b.zone)}</p></div>
      <p class="d-price"><strong>${fmtX(b.prix_num)}</strong><span>≈ ${fmtE(b.eur)}</span></p>
      <div class="d-facts">
        <div class="d-fact"><small>Surface</small><b>${b.surface_m2 ? b.surface_m2 + ' m²' : 'À préciser'}</b></div>
        <div class="d-fact"><small>Ville</small><b>${esc(b.city)}</b></div>
        <div class="d-fact"><small>Statut</small><b>${b.disponibilite === 'available' ? 'Disponible' : 'À confirmer'}</b></div>
      </div>
      <div class="d-sec lvl-${b.sec.level}">${secHTML(b.sec)} <span class="d-secshort"> · ${esc(b.sec.short)}</span>
        <p>${esc(b.sec.note)} ${b.sec.level < 3 ? '<a href="./#papiers">Comprendre les papiers →</a>' : ''}</p></div>
      <div class="d-dream"><p>${dreamLine(b)}</p><small>${ctx.sim.saved ? 'Selon votre simulation' : 'Exemple'}&nbsp;: ${fmtE(ctx.sim.apport)} de côté, ${fmtE(ctx.sim.epargne)} par mois. <a href="./#simulateur">${ctx.sim.saved ? 'Modifier' : 'Faire ma simulation'}</a></small></div>
      ${b.desc ? `<p class="d-desc">${esc(b.desc)}</p>` : ''}
      ${b.equipements && b.equipements.length ? `<div class="d-tags">${b.equipements.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      ${b.lat != null ? '<div class="d-map" id="dMap"></div><p class="d-mapnote">Zone approximative. L\'emplacement exact est communiqué lors de la visite.</p>' : ''}
      <div class="d-ctas">
        <a class="btn btn-wa" data-wa="bien" data-ref="${esc(b.ref)}" href="#"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-wa"/></svg>Ce bien m'intéresse</a>
        <a class="btn btn-outline" data-wa="verify" data-ref="${esc(b.ref)}" href="#">Le faire vérifier avant tout engagement</a>
      </div>
      <p class="d-small">Prix vendeur communiqué par notre promoteur partenaire, hors frais de notaire et de mutation. Photo fournie par le vendeur.</p>
    </div>`;
  drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden', 'false');
  document.documentElement.classList.add('is-locked');
  drawerPanel.scrollTop = 0;
  $('.drawer-close', drawer).focus({ preventScroll: true });
  $$('.d-thumbs button', drawerBody).forEach((t) => t.addEventListener('click', () => {
    $('#dImg').src = t.dataset.src; $$('.d-thumbs button', drawerBody).forEach((x) => x.classList.toggle('is-on', x === t));
  }));
  if (dMap) { dMap.remove(); dMap = null; }
  if (b.lat != null) loadLeaflet().then((Lf) => {
    if (openRef !== ref || !$('#dMap')) return;
    dMap = Lf.map('dMap', { scrollWheelZoom: false, zoomControl: false, dragging: fine }).setView([b.lat, b.lng], 13);
    tiles(Lf).addTo(dMap);
    Lf.circle([b.lat, b.lng], { radius: 700, color: '#f26b1d', weight: 2, fillColor: '#f26b1d', fillOpacity: 0.15 }).addTo(dMap);
    setTimeout(() => dMap && dMap.invalidateSize(), 400);
  }).catch(() => {});
  if (how === 'push') { history.pushState({ bien: ref }, '', urlFor(ref)); pushed = true; }
  else if (how === 'replace') syncURL();
  document.title = `${b.title} — ${b.zoneS} | Ikadou`;
  track('ViewContent', { ref: b.ref });
}
function closeBien(fromHistory) {
  if (!openRef) return;
  openRef = null;
  drawer.classList.remove('is-open'); drawer.setAttribute('aria-hidden', 'true');
  document.documentElement.classList.remove('is-locked');
  document.title = baseTitle;
  if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  if (fromHistory) { pushed = false; return; }
  if (pushed) { pushed = false; history.back(); } else syncURL();
}
drawer.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeBien(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openRef) closeBien(false); });
window.addEventListener('popstate', () => {
  const ref = new URLSearchParams(location.search).get('bien');
  if (ref && byRef[ref]) { pushed = false; openBien(ref, 'none'); } else closeBien(true);
});

// ---------------------------------------------------------------- démarrage
if (/[?&]debug/.test(location.search)) window.__ikadouMap = () => map;   // diagnostic des captures
const startRef = readURL();
qIn.value = st.q;
if (!desktop.matches) qIn.placeholder = 'Quartier ou ville';
render();
if (desktop.matches) initMap();
if (startRef) openBien(startRef, 'replace');
