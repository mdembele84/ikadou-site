/* =========================================================
   Ikadou — interface
   ========================================================= */
window.IKADOU_UI = true;

import {
  imgIssue, CONFIG, $, $$, clamp, esc, reduced, fine, nf, fmtX, fmtE, fmtShort, humanMonths, withArticle, place,
  BIENS, KINDS, cloud, bienUrl, ctx, saveName, saveSim, sanitizeName, monthsFor, initWhatsApp, secHTML, fmtM, saveProjet,
} from './common.js';
import { PROJETS, projetById, MODELES, TERRAIN_OFFRE, PROGRAMMES } from './offres.js';

const html = document.documentElement;
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
initWhatsApp();

// ---------------------------------------------------------------- papiers (outil « Mon terrain »)
const sim = ctx.sim;
const PAPERS = [
  { id: 'tf', tab: 'Titre foncier', name: 'Titre foncier', msg: 'un titre foncier', level: 0.95, label: 'Sécurité maximale',
    what: "Acte inscrit au livre foncier. Depuis la réforme de 2021, c'est le seul document qui fait de vous le propriétaire, opposable à tous.",
    advice: "vérifiez quand même qu'il est bien au nom du vendeur, à jour, sans hypothèque ni opposition. C'est l'objet de notre diagnostic.", cta: 'Faire vérifier ce titre foncier' },
  { id: 'cuh', tab: 'Concession (CUH / CRH)', name: 'Concession urbaine ou rurale', msg: 'une concession (CUH / CRH)', level: 0.66, label: 'Forte, mais pas définitive',
    what: "Un droit réel accordé par l'État. Solide, mais ce n'est pas encore la pleine propriété : la concession se convertit en titre foncier.",
    advice: 'lancez la conversion en titre foncier avant de construire. Nous pilotons toute la procédure.', cta: 'Convertir en titre foncier' },
  { id: 'la', tab: "Lettre d'attribution", name: "Lettre d'attribution", msg: "une lettre d'attribution", level: 0.32, label: 'Faible',
    what: "Un acte administratif de la mairie. Beaucoup de familles se croient propriétaires avec ce papier : depuis 2021, il ne vaut plus titre.",
    advice: "diagnostic d'abord (origine de la lettre, chevauchements, servitudes), puis transformation en titre foncier.", cta: 'Régulariser ma lettre' },
  { id: 'po', tab: "Permis d'occuper", name: "Permis d'occuper", msg: "un permis d'occuper", level: 0.18, label: 'Très faible',
    what: "Une autorisation d'occupation précaire et révocable. Elle ne fait pas de vous le propriétaire.",
    advice: 'ne versez plus rien sans un plan de régularisation écrit et vérifié.', cta: 'Faire le point sur mon permis' },
  { id: 'recu', tab: 'Reçu ou acte coutumier', name: 'Reçu ou acte coutumier', msg: 'un reçu ou un acte coutumier', level: 0.05, label: 'Aucune',
    what: "Un reçu prouve un paiement, pas une propriété. L'acte coutumier est une reconnaissance traditionnelle, sans valeur de propriété tant que la parcelle n'est pas immatriculée.",
    advice: "faites vérifier la parcelle avant tout nouveau versement. C'est la situation la plus risquée.", cta: 'Faire vérifier avant de payer' },
];
let paper = PAPERS[0];

// ---------------------------------------------------------------- défilement doux
let lenis = null;
if (window.Lenis && !reduced) {
  lenis = new window.Lenis({ lerp: 0.085, smoothWheel: true });
  const loop = (t) => { lenis.raf(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
function scrollToEl(target) {
  if (!target) return;
  if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.8 });
  else target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.hasAttribute('data-wa')) return;
  const id = a.getAttribute('href');
  if (id === '#') return;
  e.preventDefault();
  scrollToEl(id === '#top' ? document.body : $(id));
});

// ---------------------------------------------------------------- 3D
const canvas = $('#scene');
const expEl = $('#experience'), heroEl = $('#hero'), finEl = $('#finale');
let scene = null;
let readyResolve; const sceneReady = new Promise((r) => { readyResolve = r; });
(async () => {
  try {
    const mod = await import('./scene.js');
    scene = await mod.createScene(canvas, { mobile, reduced });
  } catch (e) { console.warn('[Ikadou] 3D indisponible :', e); scene = null; }
  if (!scene) { html.classList.add('no-webgl'); readyResolve(); return; }
  scene.setName(ctx.familyName);
  if (/[?&]debug/.test(location.search)) {
    window.__ikadou = scene;
    const q = new URLSearchParams(location.search);
    if (q.has('s') || q.has('y')) {
      const st = $('#histoire');
      const y = q.has('y') ? $(q.get('y')).offsetTop : heroEl.offsetHeight + parseFloat(q.get('s')) * (st.offsetHeight - window.innerHeight);
      window.scrollTo(0, y); if (lenis) lenis.scrollTo(y, { immediate: true });
      onScroll(true); setTimeout(() => { onScroll(true); scene.snap(); }, 60);
    }
    if (q.has('name')) { nameInput.value = q.get('name'); nameInput.dispatchEvent(new Event('input')); }
  }
  onScroll(true);
  scene.ready.then(readyResolve);
})();

// ---------------------------------------------------------------- loader
(function loader() {
  const el = $('#loader'), count = $('#loaderCount'), t0 = performance.now();
  let shown = 0, target = 82, done = false;
  const step = () => {
    shown += (target - shown) * 0.08;
    count.textContent = Math.round(shown);
    if (!done || shown < 99.5) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  const finish = () => {
    if (done) return; done = true; target = 100;
    const wait = Math.max(0, 1150 - (performance.now() - t0));
    setTimeout(() => { el.classList.add('is-done'); document.body.classList.add('is-loaded'); }, wait + 260);
  };
  sceneReady.then(finish);
  setTimeout(finish, 4200);
  if (/[?&]debug/.test(location.search)) { el.style.transition = 'none'; sceneReady.then(() => { el.classList.add('is-done'); document.body.classList.add('is-loaded'); }); }
})();

// ---------------------------------------------------------------- nom sur le portail
const nameInput = $('#familyName');
nameInput.value = ctx.familyName;
function updateFinale() {
  const n = ctx.familyName.trim();
  $('#finaleTitle').innerHTML = n ? `La maison de la famille ${esc(n)} <em>vous attend.</em>` : 'Votre maison au pays <em>vous attend.</em>';
}
updateFinale();
nameInput.addEventListener('input', () => {
  const clean = sanitizeName(nameInput.value);
  if (clean !== nameInput.value) nameInput.value = clean;
  ctx.familyName = clean;
  if (scene) scene.setName(clean.trim());
  saveName();
  updateFinale();
});
nameInput.addEventListener('focus', () => { if (scene && window.scrollY < window.innerHeight * 0.5) scene.focusPlaque(true); });
nameInput.addEventListener('blur', () => { if (scene) scene.focusPlaque(false); });
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameInput.blur(); });

// ---------------------------------------------------------------- titres découpés
function splitWords(el) {
  let i = 0;
  const walk = (node) => {
    Array.from(node.childNodes).forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span'); w.className = 'w';
          const wi = document.createElement('span'); wi.className = 'wi'; wi.style.setProperty('--i', i++); wi.textContent = p;
          w.appendChild(wi); frag.appendChild(w);
        });
        node.replaceChild(frag, n);
      } else if (n.nodeType === 1) walk(n);
    });
  };
  walk(el);
}
$$('[data-split]').forEach(splitWords);

// ---------------------------------------------------------------- scroll → scène, étapes, nav
const steps = $$('.story-step'), railItems = $$('.story-rail li');
const STEP_AT = [-Infinity, 0.16, 0.32, 0.48, 0.66, 0.83];
let curStep = -1;
const nav = $('#nav'), bar = $('#progressBar'), waFloat = $('.wa-float');
const themed = $$('[data-theme]');
const navLinks = $$('.nav-links a');
const navTargets = navLinks.map((a) => (/^#/.test(a.getAttribute('href')) ? $(a.getAttribute('href')) : null));
let sceneVisible = true, ticking = false;

function onScroll(force) {
  if (ticking && force !== true) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const vh = window.innerHeight, y = window.scrollY;

    // progression de l'expérience 3D
    const ex = expEl.getBoundingClientRect();
    const total = Math.max(1, ex.height - vh);
    const p = clamp(-ex.top / total);
    const heroFrac = heroEl.offsetHeight / total;
    const S = (p - heroFrac) / (1 - heroFrac);
    if (scene) scene.setScroll(S);

    let idx = 0; for (let i = 0; i < STEP_AT.length; i++) if (S >= STEP_AT[i]) idx = i;
    if (idx !== curStep) {
      curStep = idx;
      steps.forEach((s, i) => { s.classList.toggle('is-active', i === idx); s.classList.toggle('is-past', i < idx); });
      railItems.forEach((li, i) => { li.classList.toggle('is-active', i === idx); li.classList.toggle('is-done', i < idx); });
    }

    // visibilité de la scène
    const fin = finEl.getBoundingClientRect();
    const expVis = ex.bottom > 0 && ex.top < vh;
    const finVis = fin.top < vh && fin.bottom > 0;
    const vis = expVis || finVis;
    if (vis !== sceneVisible) { sceneVisible = vis; html.classList.toggle('scene-off', !vis); }
    if (scene) { scene.setActive(vis); scene.setFinale(fin.top < vh * 0.9); }

    // nav
    nav.classList.toggle('is-scrolled', y > 30);
    let theme = 'dark';
    for (const s of themed) { const r = s.getBoundingClientRect(); if (r.top <= 36 && r.bottom > 36) { theme = s.dataset.theme; break; } }
    nav.classList.toggle('is-light', theme === 'light');
    let current = -1;
    navTargets.forEach((t, i) => { if (!t) return; const r = t.getBoundingClientRect(); if (r.top <= vh * 0.4 && r.bottom > vh * 0.4) current = i; });
    navLinks.forEach((a, i) => a.classList.toggle('is-current', i === current));

    // barre de progression + bouton WhatsApp
    const max = document.documentElement.scrollHeight - vh;
    bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    waFloat.classList.toggle('is-on', y > vh * 0.9);
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', () => onScroll(true));

// ---------------------------------------------------------------- apparitions & compteurs
const io = new IntersectionObserver((entries) => entries.forEach((en) => {
  if (!en.isIntersecting) return;
  en.target.classList.add('is-in');
  io.unobserve(en.target);
}), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
$$('[data-reveal]').forEach((el) => io.observe(el));

function animateCount(el) {
  const to = parseFloat(el.dataset.count) || 0, t0 = performance.now(), dur = reduced ? 1 : 1600;
  const step = (t) => { const k = clamp((t - t0) / dur), e = 1 - Math.pow(1 - k, 4); el.textContent = Math.round(to * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const tfCount = BIENS.filter((b) => b.sec.level === 3).length;
$('#statBiens').dataset.count = BIENS.length;
$('#statTF').dataset.count = BIENS.length ? Math.round((tfCount / BIENS.length) * 100) : 0;
$$('[data-count-biens]').forEach((el) => { el.textContent = BIENS.length; });
const ioCount = new IntersectionObserver((entries) => entries.forEach((en) => {
  if (!en.isIntersecting) return; animateCount(en.target); ioCount.unobserve(en.target);
}), { threshold: 0.5 });
$$('[data-count]').forEach((el) => ioCount.observe(el));

// bandeau des quartiers
{
  const zones = Array.from(new Set(BIENS.map((b) => b.zoneS)));
  const row = zones.map((z) => `<span>${esc(z)}</span>`).join('');
  $('#marquee').innerHTML = row + row;
}

// heure de Bamako
function tickClock() {
  try { $('#bamakoTime').textContent = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Bamako', hour: '2-digit', minute: '2-digit' }).format(new Date()); } catch (e) { /* ancien navigateur */ }
}
tickClock(); setInterval(tickClock, 20000);
$('#year').textContent = new Date().getFullYear();

// ---------------------------------------------------------------- ancrage prix
{
  const ref = BIENS.filter((b) => b.kind === 'terrain' && b.sec.level === 3 && /^Parcelle/.test(b.title)).sort((a, b) => a.prix_num - b.prix_num)[0];
  if (ref) $('#anchorLine').innerHTML = `Une parcelle de ${ref.surface_m2}&nbsp;m² en titre foncier à ${esc(ref.zoneS)}&nbsp;: <b>≈&nbsp;${fmtE(ref.eur)}</b>. Moins qu'une place de parking à Paris.`;
}

// ---------------------------------------------------------------- VITRINE (la recherche complète est sur biens.html)
const grid = $('#grid');
const setFill = (input) => input.style.setProperty('--p', ((input.value - input.min) / (input.max - input.min)) * 100 + '%');
// une sélection variée : un bien de chaque type, titre foncier et photo d'abord
function featured() {
  const pool = BIENS.filter((b) => b.imgs.length && !imgIssue(b.imgs[0])).sort((a, b) => b.sec.level - a.sec.level || a.prix_num - b.prix_num);
  const picks = [];
  for (let round = 0; round < 2; round++) KINDS.forEach((k) => {
    const b = pool.find((x) => x.kind === k.id && picks.indexOf(x) < 0);
    if (b && picks.length < 6) picks.push(b);
  });
  pool.forEach((b) => { if (picks.length < 6 && picks.indexOf(b) < 0) picks.push(b); });
  return picks;
}
function cardHTML(b, i) {
  const img = b.imgs[0];
  return `<a class="card" href="${esc(bienUrl(b.ref))}" aria-label="${esc(b.label + ' — ' + b.title + ', ' + b.zone)}" style="--i:${i}">
    <div class="card-media">
      ${img ? `<img loading="lazy" decoding="async" alt="${esc(b.title + ', ' + b.zone)}" src="${esc(cloud(img, 'c_fill,w_720,ar_4:3,g_auto,f_auto,q_auto'))}">` : '<span class="noimg">Photo sur demande</span>'}
      <span class="card-type">${esc(b.label)}</span>
      ${img ? '<span class="badge-photo">Photo du bien</span>' : ''}
    </div>
    <div class="card-body">
      <p class="card-zone">${esc(b.zone)}</p>
      <h3 class="card-title">${esc(b.title)}</h3>
      <p class="card-price"><strong>${fmtX(b.prix_num)}</strong><span>≈ ${fmtE(b.eur)}</span></p>
      <div class="card-foot">${secHTML(b.sec)}<span class="card-surface">${b.surface_m2 ? b.surface_m2 + ' m²' : ''}</span></div>
    </div>
  </a>`;
}
function renderFeatured() {
  grid.innerHTML = featured().map(cardHTML).join('');
  $$('img', grid).forEach((img) => { if (img.complete) img.classList.add('is-ready'); else img.addEventListener('load', () => img.classList.add('is-ready'), { once: true }); img.addEventListener('error', () => img.classList.add('is-ready'), { once: true }); });
  if (fine && !reduced) $$('.card', grid).forEach(tilt);
  const count = (f) => BIENS.filter(f).length;
  $('#catShortcuts').innerHTML = KINDS.map((k) => ({ href: 'biens.html?type=' + k.id, label: k.label, n: count((b) => b.kind === k.id) }))
    .concat([{ href: 'biens.html?tf=1', label: 'Titre foncier uniquement', n: count((b) => b.sec.level === 3), tf: true }])
    .filter((x) => x.n)
    .map((x) => `<a class="chip${x.tf ? ' chip-tf' : ''}" href="${x.href}">${esc(x.label)} <b>${x.n}</b></a>`).join('');
}
function tilt(card) {
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    card.style.setProperty('--rx', (-y * 5).toFixed(2) + 'deg'); card.style.setProperty('--ry', (x * 6).toFixed(2) + 'deg');
  });
  card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
}
// un bien cliqué ailleurs sur l'accueil (simulateur) ouvre sa fiche sur la page des biens
document.addEventListener('click', (e) => { const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); location.href = bienUrl(o.dataset.open); } });

// ---------------------------------------------------------------- PEURS
const FEARS = [
  { q: "Je ne sais pas si le terrain qu'on me propose est vraiment titré.", h: 'Le papier, en toutes lettres', a: "Chaque fiche affiche le document exact (titre foncier, permis d'occuper, lettre d'attribution) et son niveau de sécurité. Même quand ce n'est pas un titre foncier.", link: 'biens.html?tf=1', tag: 'Voir les biens en titre foncier →' },
  { q: "Et si le terrain avait déjà été vendu à quelqu'un d'autre ?", h: 'Vérifié avant de payer', a: "Contrôle du titre aux Domaines et à la mairie, historique de la parcelle, repérage des servitudes. La double attribution se repère avant, pas après.", link: '#papiers', tag: 'Le diagnostic, étape 1 →' },
  { q: "On ne m'envoie que des photos WhatsApp dont je ne connais pas la date.", h: 'Des preuves, pas des promesses', a: 'Un interlocuteur unique pilote votre dossier et vous transmet des preuves à chaque étape. Vous décidez sur pièces.' },
  { q: "La surface réelle n'est jamais celle du papier.", h: 'Bornage contradictoire', a: 'Un géomètre agréé pose les bornes en présence des voisins. Les limites sont fixées sur le terrain, devant tout le monde.' },
  { q: "J'ai une lettre d'attribution. Je croyais être propriétaire.", h: "Depuis 2021, ça ne suffit plus", a: 'Seul le titre foncier vaut propriété. Ikadou transforme votre papier en titre foncier, en cinq étapes.', link: '#papiers', tag: 'Évaluer mon papier →' },
  { q: 'Je suis en France. Je ne peux rien contrôler moi-même.', h: 'Vos yeux sur place', a: 'Un conseiller unique, joignable sur WhatsApp, suit votre dossier au Mali et vous rend compte. Vous décidez à distance.', wa: true, tag: 'Écrire à un conseiller →' },
];
$('#fearGrid').innerHTML = FEARS.map((f, i) => `
  <div class="fear" role="button" tabindex="0" aria-pressed="false" data-reveal style="--d:${(i % 3) * 0.08}s">
    <div class="fear-inner">
      <div class="fear-face fear-front"><q>${esc(f.q)}</q><span class="fear-hint">Notre réponse</span></div>
      <div class="fear-face fear-back"><h3>${esc(f.h)}</h3><p>${esc(f.a)}</p>
        ${f.tag ? (f.wa ? `<a class="fear-tag" data-wa="general" href="#">${esc(f.tag)}</a>` : `<a class="fear-tag" href="${f.link}">${esc(f.tag)}</a>`) : '<span></span>'}
      </div>
    </div>
  </div>`).join('');
$$('#fearGrid .fear').forEach((el) => {
  io.observe(el);
  const flip = () => { const on = !el.classList.contains('is-flipped'); el.classList.toggle('is-flipped', on); el.setAttribute('aria-pressed', on); };
  el.addEventListener('click', (e) => { if (!e.target.closest('a')) flip(); });
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); flip(); } });
});

// ---------------------------------------------------------------- SIMULATEUR
const apportIn = $('#apport'), epargneIn = $('#epargne');
if (sim.saved) { apportIn.value = sim.apport; epargneIn.value = sim.epargne; }
function renderSim() {
  sim.apport = +apportIn.value; sim.epargne = +epargneIn.value;
  setFill(apportIn); setFill(epargneIn);
  $('#apportOut').innerHTML = `${fmtE(sim.apport)}<small>${fmtShort(sim.apport * CONFIG.eur, 'XOF')} FCFA</small>`;
  $('#epargneOut').innerHTML = `${fmtE(sim.epargne)}<small>${nf.format(Math.round(sim.epargne * CONFIG.eur / 1000) * 1000)} FCFA</small>`;
  const rows = BIENS.map((b) => ({ b, m: monthsFor(b) })).sort((x, y) => x.m - y.m || y.b.sec.level - x.b.sec.level);
  const now = rows.filter((r) => r.m === 0);
  $('#simNow').textContent = now.length;
  $('#simNowLabel').textContent = now.length > 1 ? "biens accessibles aujourd'hui" : "bien accessible aujourd'hui";
  let head;
  if (now.length) {
    const best = now.slice().sort((x, y) => y.b.sec.level - x.b.sec.level || y.b.prix_num - x.b.prix_num)[0].b;
    head = `Avec ${fmtE(sim.apport)}, vous pouvez déjà viser <strong>${esc(withArticle(best.title))}</strong>${esc(place(best))}.`;
  } else if (rows.length) {
    const first = rows[0].b, firstTF = rows.find((r) => r.b.sec.level === 3);
    head = `Dans <strong>${humanMonths(rows[0].m)}</strong>, vous pouvez viser ${esc(withArticle(first.title))}${esc(place(first))}.`;
    if (firstTF && firstTF.b !== first) head += ` En titre foncier&nbsp;: <strong>${humanMonths(firstTF.m)}</strong>.`;
  }
  $('#simHeadline').innerHTML = head || '';

  // frise 5 ans
  const W = 600, X0 = 26, X1 = 574, AX = 84, x = (m) => X0 + (Math.min(m, 60) / 60) * (X1 - X0);
  const firstTF = rows.find((r) => r.b.sec.level === 3);
  const stacks = {}; let dots = '', beyond = 0;
  rows.forEach((r) => {
    if (r.m > 60) { beyond++; return; }
    const cx = x(r.m), key = Math.round(cx / 12), k = (stacks[key] = (stacks[key] || 0) + 1) - 1;
    const color = r.b.sec.level === 3 ? '#5be38f' : r.b.sec.level === 2 ? '#e9a23b' : '#ff7a59';
    dots += `<g class="tl-dot" data-open="${esc(r.b.ref)}"><title>${esc(r.b.title + ' — ' + r.b.zoneS + ' · ' + humanMonths(r.m))}</title><circle cx="${cx.toFixed(1)}" cy="${AX - 16 - k * 13}" r="5.5" fill="${color}"/></g>`;
  });
  const ticks = [0, 12, 24, 36, 48, 60].map((m, i) => `<text class="tl-tick" x="${x(m)}" y="${AX + 24}" text-anchor="${i === 0 ? 'start' : i === 5 ? 'end' : 'middle'}">${i === 0 ? "Aujourd'hui" : i + (i > 1 ? ' ans' : ' an')}</text><line x1="${x(m)}" x2="${x(m)}" y1="${AX - 4}" y2="${AX + 4}" class="tl-axis"/>`).join('');
  const fillTo = firstTF ? x(firstTF.m) : X0;
  $('#timeline').innerHTML = `<svg viewBox="0 0 ${W} 116" role="img" aria-label="Biens accessibles sur cinq ans">
    <line class="tl-axis" x1="${X0}" x2="${X1}" y1="${AX}" y2="${AX}"/>
    <line class="tl-fill" x1="${X0}" x2="${fillTo.toFixed(1)}" y1="${AX}" y2="${AX}"/>
    ${ticks}${dots}
    ${beyond ? `<text class="tl-more" x="${X1}" y="${AX - 30}" text-anchor="end">+${beyond} au-delà de 5 ans</text>` : ''}
  </svg>`;

  $('#simList').innerHTML = rows.slice(0, 5).map((r) => `<li data-open="${esc(r.b.ref)}">
      <span class="when ${r.m === 0 ? 'now' : ''}">${r.m === 0 ? 'Maintenant' : 'Dans ' + humanMonths(r.m)}</span>
      <span class="what">${esc(r.b.title)}<small>${esc(r.b.zoneS)} · ${esc(r.b.sec.name)}</small></span>
      <span class="price">${fmtE(r.b.eur)}</span></li>`).join('');
}
const onSim = () => { renderSim(); saveSim(); };
apportIn.addEventListener('input', onSim); epargneIn.addEventListener('input', onSim);

// ---------------------------------------------------------------- PAPIERS
const gaugeFg = $('#gaugeFg'), needle = $('#gaugeNeedle');
const gLen = gaugeFg.getTotalLength ? gaugeFg.getTotalLength() : 314;
gaugeFg.style.strokeDasharray = gLen; gaugeFg.style.strokeDashoffset = gLen;
needle.style.transform = 'rotate(-90deg)';
$('#paperTabs').innerHTML = PAPERS.map((p, i) => `<button role="tab" aria-selected="${i === 0}" data-paper="${p.id}">${esc(p.tab)}</button>`).join('');
let gaugeLive = false;
function setPaper(id) {
  paper = PAPERS.find((p) => p.id === id) || PAPERS[0];
  ctx.paperMsg = paper.msg;
  $$('#paperTabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.paper === paper.id));
  if (gaugeLive) { gaugeFg.style.strokeDashoffset = gLen * (1 - paper.level); needle.style.transform = `rotate(${-90 + 180 * paper.level}deg)`; }
  const lbl = $('#gaugeLabel'); lbl.textContent = paper.label;
  lbl.style.color = paper.level > 0.8 ? 'var(--ok)' : paper.level > 0.5 ? '#a46b14' : 'var(--bad)';
  $('#paperName').textContent = paper.name; $('#paperWhat').textContent = paper.what; $('#paperAdvice').textContent = paper.advice;
  $('#paperCta').textContent = paper.cta;
  const txt = $('.paper-text'); txt.classList.remove('paper-swap'); void txt.offsetWidth; txt.classList.add('paper-swap');
}
$('#paperTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setPaper(b.dataset.paper); });
new IntersectionObserver((entries, obs) => entries.forEach((en) => { if (en.isIntersecting) { gaugeLive = true; setPaper(paper.id); obs.disconnect(); } }), { threshold: 0.4 }).observe($('.paper-tool'));

// ---------------------------------------------------------------- curseur & boutons magnétiques
if (fine && !reduced) {
  html.classList.add('has-cursor');
  const dot = $('.cursor-dot'), ringEl = $('.cursor-ring'), label = $('.cursor-label');
  let x = -100, y = -100, rx = -100, ry = -100;
  window.addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; dot.style.transform = `translate(${x}px,${y}px)`; }, { passive: true });
  const loop = () => { rx += (x - rx) * 0.18; ry += (y - ry) * 0.18; ringEl.style.transform = `translate(${rx}px,${ry}px)`; requestAnimationFrame(loop); };
  loop();
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest('.card, .fear, [data-cursor], .tl-dot, .sim-list li');
    const link = e.target.closest('a, button, input, select, label');
    const txt = t ? (t.dataset.cursor || (t.classList.contains('fear') ? 'Retourner' : 'Voir')) : '';
    label.textContent = txt;
    ringEl.classList.toggle('is-big', !!t);
    ringEl.classList.toggle('is-hover', !t && !!link);
  });
  document.addEventListener('pointerleave', () => { x = y = -100; });
  $$('.magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

// ---------------------------------------------------------------- PROJETS (orientation du visiteur)
const pjGrid = $('#pjGrid');
function projetMeta(p) {
  if (p.kind) {
    const l = BIENS.filter((b) => b.kind === p.kind);
    if (!l.length) return 'Nouveaux biens sur demande';
    const min = Math.min.apply(null, l.map((b) => b.prix_num));
    return `${l.length} ${l.length > 1 ? 'biens' : 'bien'} · dès ${fmtM(min)}`;
  }
  if (p.id === 'terrain-construction') return `F2 à F5 · dès ${fmtM(Math.min.apply(null, MODELES.map((m) => m.terrain.maison)) + TERRAIN_OFFRE.prix)}, terrain compris`;
  if (p.id === 'construction') return `F2 à F5 · dès ${fmtM(Math.min.apply(null, MODELES.map((m) => m.construction.prix)))}, clôture comprise`;
  if (p.id === 'programme') { const k = PROGRAMMES[0]; return `${k.ville} · ${k.maisons} maisons F4 · ${fmtM(k.prixMin).replace(' M FCFA', '')} à ${fmtM(k.prixMax)}`; }
  return '';
}
function projetImg(p) {
  if (p.img) return p.img;
  const b = BIENS.filter((x) => x.kind === p.kind && x.imgs.length && !imgIssue(x.imgs[0])).sort((a, c) => c.sec.level - a.sec.level || a.prix_num - c.prix_num)[0];
  return b ? cloud(b.imgs[0], 'c_fill,w_640,ar_4:3,g_auto,f_auto,q_auto') : '';
}
const GUIDE = {
  start: { q: 'Avez-vous déjà un terrain&nbsp;?', a: [['Oui, titré à mon nom', 'construction'], ['Oui, mais pas encore titré', '=papiers'], ['Non', '>quoi']] },
  quoi: { q: 'Que cherchez-vous&nbsp;?', a: [['Une maison neuve', '>neuf'], ['Un terrain seulement', 'terrain'], ['Un bien déjà construit', '>ancien']] },
  neuf: { q: 'Comment&nbsp;?', a: [['Choisir mon plan et la faire construire', 'terrain-construction'], ['Réserver dans un programme', 'programme']] },
  ancien: { q: 'Pour quoi faire&nbsp;?', a: [['Y habiter', 'villa'], ['Le louer ou l’exploiter', 'immeuble'], ['Y installer mon activité', 'commerce']] },
};
function guideHTML(step) {
  if (step === '=papiers') {
    return `<p class="pj-q">Commencez par sécuriser votre terrain.</p>
      <p class="pj-r">Pour construire avec un prêt, la banque demande un titre foncier à votre nom. On regarde votre papier et on vous dit quoi faire.</p>
      <div class="pj-a"><a class="pj-go" href="#papiers">Quel papier avez-vous&nbsp;? →</a><a class="pj-go pj-go--soft" href="construire.html?terrain=oui">Voir les maisons à construire</a></div>
      <button type="button" class="pj-reset" data-guide="start">Recommencer</button>`;
  }
  if (step.charAt(0) !== '>' && step !== 'start') {
    const p = projetById(step);
    return `<p class="pj-q">Pour vous&nbsp;: ${esc(p.titre.toLowerCase())}.</p>
      <p class="pj-r">${esc(p.line)}</p>
      <div class="pj-a"><a class="pj-go" href="${esc(p.href)}" data-projet-go="${p.id}">Voir ce qui me correspond →</a></div>
      <button type="button" class="pj-reset" data-guide="start">Recommencer</button>`;
  }
  const g = GUIDE[step.replace('>', '')];
  return `<p class="pj-q">${g.q}</p><div class="pj-a">${g.a.map((x) => `<button type="button" class="pj-opt" data-guide="${x[1]}">${esc(x[0])}</button>`).join('')}</div>
    ${step !== 'start' ? '<button type="button" class="pj-reset" data-guide="start">Recommencer</button>' : ''}`;
}
function renderProjets() {
  if (!pjGrid) return;
  pjGrid.innerHTML = PROJETS.map((p, i) => {
    const img = projetImg(p);
    return `<a class="pj-card${ctx.projet === p.id ? ' is-mine' : ''}" href="${esc(p.href)}" data-projet-go="${p.id}" style="--i:${i}">
      <span class="pj-media">${img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">` : ''}<span class="pj-fam">${esc(p.famille)}</span>${ctx.projet === p.id ? '<span class="pj-mine">Votre projet</span>' : ''}</span>
      <span class="pj-body"><b>${esc(p.label)}</b><span class="pj-line">${esc(p.line)}</span><span class="pj-meta">${esc(projetMeta(p))}</span></span>
      <span class="pj-arrow" aria-hidden="true">→</span>
    </a>`;
  }).join('') + `<div class="pj-card pj-guide" id="pjGuide" aria-live="polite"><p class="pj-kick">Vous hésitez&nbsp;?</p><div id="pjGuideBody">${guideHTML('start')}</div></div>`;
}
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-projet-go]');
  if (go) saveProjet(go.dataset.projetGo);
  const g = e.target.closest('[data-guide]');
  if (g) {
    const step = g.dataset.guide;
    $('#pjGuideBody').innerHTML = guideHTML(step);
    $$('.pj-card[data-projet-go]').forEach((c) => c.classList.toggle('is-pick', c.dataset.projetGo === step));
  }
});

// ---------------------------------------------------------------- go
renderProjets();
renderFeatured();
renderSim();
setPaper('tf');
onScroll(true);
