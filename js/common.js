/* =========================================================
   Ikadou — données et briques communes (accueil, biens, construire, programmes)
   ========================================================= */
import { projetById, modeleById, TERRAIN_OFFRE } from './offres.js';
export const CONFIG = {
  whatsapp: '22372489899',   // +223 72 48 98 99 (brochures Ikadou)
  eur: 655.957,              // parité fixe FCFA / euro
};

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// minuscules sans accents, pour la recherche
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------------------------------------------------------------- formats
export const nf = new Intl.NumberFormat('fr-FR');
export const fmtX = (n) => nf.format(Math.round(n)) + ' FCFA';
export const fmtE = (n) => nf.format(Math.round(n)) + ' €';
// 21 900 000 → « 21,9 M FCFA » ; 26 000 000 → « 26 M FCFA »
export const fmtM = (n) => String(Math.round(n / 1e5) / 10).replace('.', ',') + ' M FCFA';
export const toE = (x) => Math.round(x / CONFIG.eur / 100) * 100;
export function fmtShort(n, cur) {
  if (cur === 'EUR') return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M€' : Math.round(n / 1000) + ' k€';
  if (n >= 1e9) return (n / 1e9).toFixed(2).replace('.', ',') + ' Md';
  return (n / 1e6).toFixed(n < 1e8 ? 1 : 0).replace('.', ',').replace(',0', '') + ' M';
}
export function humanMonths(m) {
  if (m <= 0) return "aujourd'hui";
  if (m < 12) return m + ' mois';
  const y = Math.floor(m / 12), r = m % 12;
  return y + (y > 1 ? ' ans' : ' an') + (r ? ' et ' + r + ' mois' : '');
}
// « Parcelle de 300 m² » → « une parcelle de 300 m² » ; « 20 parcelles… » reste tel quel
export function withArticle(t) {
  const l = t.charAt(0).toLowerCase() + t.slice(1);
  if (/^(\d|deux|trois|quatre|cinq)/i.test(t)) return l;
  if (/^ex-/i.test(t)) return "l'" + l;
  if (/^(parcelle|villa|maison|concession|construction)/i.test(t)) return 'une ' + l;
  return 'un ' + l;
}
export const place = (b) => (b.title.indexOf(b.zoneS) >= 0 ? '' : ' à ' + b.zoneS);

// ---------------------------------------------------------------- données
export const SEC = {
  titre_foncier: { level: 3, name: 'Titre foncier', short: 'Sécurité maximale', note: "Le seul acte de propriété reconnu depuis la réforme foncière de 2021, opposable à tous. Avant de payer, on vérifie qu'il est à jour, au nom du vendeur, sans opposition." },
  permis_occuper: { level: 1, name: "Permis d'occuper", short: 'Titre provisoire', note: "Un droit d'occupation provisoire : il doit être converti en titre foncier pour faire de vous le propriétaire. C'est faisable, et Ikadou peut piloter cette conversion." },
  lettre_attribution: { level: 1, name: "Lettre d'attribution", short: 'À régulariser', note: "Depuis 2021, une lettre d'attribution ne vaut plus titre de propriété. Le bien doit être régularisé en titre foncier : c'est exactement notre service de mise en règle." },
  unknown: { level: 0, name: 'Papier à préciser', short: 'À vérifier', note: 'Demandez le diagnostic avant tout engagement.' },
};
// types du catalogue = projets « déjà construit » ou « terrain » (voir PROJETS dans offres.js)
export const KINDS = [
  { id: 'terrain', label: 'Terrains' },
  { id: 'villa', label: 'Villas et maisons' },
  { id: 'immeuble', label: 'Immeubles' },
  { id: 'commerce', label: 'Locaux commerciaux' },
];
// anciennes adresses (avant les projets) : ?type=maison
export const KIND_ALIAS = { maison: 'villa' };
function kindOf(b) {
  if (b.type === 'terrain' || b.type === 'programme') return 'terrain';
  if (b.type === 'villa' || b.type === 'concession') return 'villa';
  if (b.type === 'immeuble' && /^(Maison|Deux parcelles bâties)/.test(b.titre)) return 'villa';
  if (b.type === 'commerce') return 'commerce';
  return 'immeuble';
}
function typeLabel(b) {
  if (b.type === 'programme') return 'Lotissement';
  if (/^Maison/.test(b.titre)) return 'Maison';
  if (/parcelles bâties/.test(b.titre)) return 'Maisons';
  return { terrain: 'Terrain', villa: 'Villa', concession: 'Concession', immeuble: 'Immeuble', commerce: 'Commerce' }[b.type] || 'Bien';
}
const nbsp = (t) => t.replace(/(\d) (m²|FCFA|€)/g, '$1 $2');
const cleanTitle = (t) => nbsp(t.split(' — ')[0].trim());
const cleanDesc = (d) => d
  .replace(/titre foncier\s*(n°\s*)?\d+(\s*—\s*Parc[^.]*)?/gi, 'titre foncier')
  .replace(/\bTF\s*\d+(\s*et\s*\d+)?/g, 'titre foncier')
  .replace(/par TF\b/g, 'chacune')
  .replace(/(lettre d.attribution)\s*n°\s*[^\s.,]+/gi, '$1')
  .replace(/(\d) (m²|FCFA)/g, '$1 $2');
const zoneShort = (z) => z.split(' — ')[0].replace(/^Bamako\s+/, '');
const cityOf = (z) => (/Ségou/.test(z) ? 'Ségou' : /Kati/.test(z) ? 'Kati' : 'Bamako');
export const cloud = (url, t) => (url ? url.replace('/upload/', '/upload/' + t + '/') : '');

export const BIENS = (window.IKADOU_BIENS || []).map((b) => {
  const imgs = (b.images_ok && b.images_ok.length ? b.images_ok : b.images) || [];
  return {
    ...b,
    kind: kindOf(b), label: typeLabel(b), title: cleanTitle(b.titre), desc: cleanDesc(b.description || ''),
    eur: toE(b.prix_num), sec: SEC[b.tenure] || SEC.unknown, imgs, zoneS: zoneShort(b.zone), city: cityOf(b.zone),
  };
});
export const byRef = Object.fromEntries(BIENS.map((b) => [b.ref, b]));
// Images à ne pas mettre en avant : captures de cadastre (identifiant de parcelle + emplacement exact)
// ou affiche d'un autre bien (n° de titre foncier et prix différent). À trancher avec Ikadou.
const IMG_ISSUES = ['SG-M08-1', 'SG-P05-2', 'SG-M07-1', 'SG-P01-1', 'SG-P03-2', 'SG-1-H04-1'];
export const imgIssue = (url) => IMG_ISSUES.some((k) => url.indexOf('/' + k + '.') >= 0);
export const bienUrl = (ref) => 'biens.html?bien=' + encodeURIComponent(ref);

// ---------------------------------------------------------------- préférences gardées d'une page à l'autre
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* navigation privée */ } },
};
export const sanitizeName = (v) => v.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ' ’-]/g, '').replace(/\s{2,}/g, ' ').replace(/^\s+/, '').slice(0, 18);
function loadSim() {
  try {
    const s = JSON.parse(store.get('ikadou_sim') || 'null');
    if (s && s.apport >= 0 && s.epargne >= 50) return { apport: +s.apport, epargne: +s.epargne, saved: true };
  } catch (e) { /* valeur illisible */ }
  return { apport: 3000, epargne: 300, saved: false };
}
// état partagé : nom sur le portail, simulation, papier choisi (accueil), projet choisi
export const ctx = { familyName: sanitizeName(store.get('ikadou_nom') || ''), sim: loadSim(), paperMsg: 'un titre foncier', projet: projetById(store.get('ikadou_projet') || '') ? store.get('ikadou_projet') : '' };
export const saveName = () => store.set('ikadou_nom', ctx.familyName.trim());
export const saveProjet = (id) => { if (!projetById(id)) return; ctx.projet = id; store.set('ikadou_projet', id); };
export const saveSim = () => { ctx.sim.saved = true; store.set('ikadou_sim', JSON.stringify({ apport: ctx.sim.apport, epargne: ctx.sim.epargne })); };
export function monthsFor(b) { const need = b.eur - ctx.sim.apport; return need <= 0 ? 0 : Math.ceil(need / ctx.sim.epargne); }

// ---------------------------------------------------------------- WhatsApp
export const waUrl = (msg) => 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(msg);
function waMessage(kind, el) {
  const fam = ctx.familyName.trim(), sim = ctx.sim;
  const b = el && el.dataset.ref ? byRef[el.dataset.ref] : null;
  if (kind === 'sim') return `Bonjour Ikadou ! J'ai ${fmtE(sim.apport)} de côté et je peux épargner ${fmtE(sim.epargne)} par mois. Quels biens me conseillez-vous ?`;
  if (kind === 'bien' && b) return `Bonjour Ikadou ! Le bien ${b.ref} m'intéresse : ${withArticle(b.title)}${place(b)} (${fmtX(b.prix_num)}). Pouvez-vous m'en dire plus ?`;
  if (kind === 'verify' && b) return `Bonjour Ikadou ! Avant d'aller plus loin, je voudrais faire vérifier le bien ${b.ref} : ${withArticle(b.title)}${place(b)}.`;
  if (kind === 'papier') return `Bonjour Ikadou ! J'ai un terrain avec ${ctx.paperMsg}. Je voudrais savoir comment le sécuriser.`;
  if (kind === 'search') return "Bonjour Ikadou ! Je n'ai pas trouvé exactement ce que je cherche sur le site. Voici mon projet : ";
  const m = el && el.dataset.modele ? modeleById(el.dataset.modele) : null;
  if (kind === 'modele' && m && el.dataset.offre === 'construction')
    return `Bonjour Ikadou ! Je voudrais faire construire la maison ${m.id} (${m.chambres > 1 ? m.chambres + ' chambres' : '1 chambre'}, ${fmtM(m.construction.prix)} clôture comprise) sur mon terrain. Mon terrain se trouve à : `;
  if (kind === 'modele' && m)
    return `Bonjour Ikadou ! La maison ${m.id} avec terrain m'intéresse (${fmtM(m.terrain.maison + TERRAIN_OFFRE.prix)}, terrain de 6 M FCFA compris). Pouvez-vous m'envoyer la proposition et faire la simulation de mon prêt ?`;
  if (kind === 'programme') return "Bonjour Ikadou ! Le programme de Kati – Hèrèmakono m'intéresse (maisons F4 de 120 m²). Pouvez-vous m'envoyer les parcelles disponibles et les conditions de paiement ?";
  if (kind === 'programme-alerte') return "Bonjour Ikadou ! Prévenez-moi quand un nouveau programme de maisons neuves ouvre. Je cherche à : ";
  const p = projetById((el && el.dataset.projet) || (kind === 'projet' ? '' : ctx.projet));
  if (kind === 'projet' && p) return `Bonjour Ikadou ! Mon projet : ${p.titre.charAt(0).toLowerCase() + p.titre.slice(1)}. Pouvez-vous m'aider à trouver ce qu'il me faut ?`;
  if (kind === 'rare' && p) return `Bonjour Ikadou ! Je cherche ${p.label === 'Immeuble ancien' ? 'un immeuble' : 'un local commercial'}. Prévenez-moi quand un nouveau bien arrive. Mon budget et le quartier souhaité : `;
  if (fam && p) return `Bonjour Ikadou ! Je prépare la maison de la famille ${fam} au pays (projet : ${p.label.toLowerCase()}) et j'aimerais être accompagné(e).`;
  if (p) return `Bonjour Ikadou ! Mon projet : ${p.label.toLowerCase()}. J'aimerais être accompagné(e).`;
  if (fam) return `Bonjour Ikadou ! Je prépare la maison de la famille ${fam} au pays et j'aimerais être accompagné(e).`;
  return "Bonjour Ikadou ! Je souhaite acheter un bien au Mali et j'aimerais être accompagné(e).";
}
export function track(name, data) {
  try { if (window.fbq) window.fbq('track', name, data); } catch (e) { /* pas de pixel */ }
  try { (window.dataLayer = window.dataLayer || []).push({ event: 'ikadou_' + name.toLowerCase(), ...data }); } catch (e) { /* rien */ }
}
export function initWhatsApp() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-wa]');
    if (!a) return;
    a.href = waUrl(waMessage(a.dataset.wa, a));
    a.target = '_blank'; a.rel = 'noopener';
    track('Contact', { source: a.dataset.wa, ref: a.dataset.ref || '' });
  });
}

// ---------------------------------------------------------------- rendus partagés
export const secHTML = (s) => `<span class="sec sec-${s.level}"><span class="sec-bars"><i></i><i></i><i></i></span>${esc(s.name)}</span>`;

// ---------------------------------------------------------------- carte (Leaflet chargé à la demande)
// Jamais chargé dans le HTML : une feuille de style ou un script externe bloquerait l'affichage
// de la liste le temps du téléchargement (≈ 3 s mesurées, davantage sur une connexion lente).
const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/';
let leafletP = null;
export function loadLeaflet() {
  if (!leafletP) leafletP = new Promise((res, rej) => {
    // la carte n'est dessinée qu'une fois sa feuille de style appliquée (sinon tuiles mal placées)
    const cssReady = new Promise((ok) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.css';
      css.onload = css.onerror = () => ok(); document.head.appendChild(css);
    });
    const jsReady = window.L ? Promise.resolve(window.L) : new Promise((ok, ko) => {
      const s = document.createElement('script'); s.src = LEAFLET + 'leaflet.js'; s.onload = () => ok(window.L); s.onerror = ko; document.head.appendChild(s);
    });
    Promise.all([jsReady, cssReady]).then((r) => res(r[0]), rej);
  });
  return leafletP;
}
// Tuiles OpenStreetMap : OK pour un lancement ; passer à un fournisseur avec clé (MapTiler, Stadia…) si le trafic grossit.
export const tiles = (L) => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
