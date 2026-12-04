/* =========================================================
   Ikadou — page « Faire construire » (terrain + construction, construction seule)
   Adresse : construire.html?terrain=non|oui&modele=F2..F5
   ========================================================= */
import { $, $$, esc, fmtX, fmtE, fmtM, toE, BIENS, saveProjet, initWhatsApp, track } from './common.js';
import { MODELES, modeleById, TERRAIN_OFFRE, OFFRES_MAJ, PROGRAMMES } from './offres.js';

initWhatsApp();

const p = new URLSearchParams(location.search);
const st = {
  terrain: p.get('terrain') === 'oui' ? 'oui' : 'non',
  modele: modeleById((p.get('modele') || '').toUpperCase()) ? p.get('modele').toUpperCase() : 'F3',
  vue: 'photo',
};
const pct = (t) => String(t).replace('.', ',') + ' %';
const fmtF = (n) => fmtX(n).replace(' FCFA', ' F');
const ch = (m) => (m.chambres > 1 ? m.chambres + ' chambres' : '1 chambre');
const habTxt = (m) => String(m.hab).replace('.', ',') + ' m² habitables';

function syncURL() {
  const q = new URLSearchParams();
  q.set('terrain', st.terrain);
  if (st.modele !== 'F3') q.set('modele', st.modele);
  history.replaceState(null, '', 'construire.html?' + q.toString());
}

// ---------------------------------------------------------------- en-tête selon le cas
const MODES = {
  non: {
    lead: `Une parcelle d’environ ${TERRAIN_OFFRE.surface} m² à ${fmtM(TERRAIN_OFFRE.prix)} dans un lotissement Ikadou, et une maison livrée finie, prête à habiter. Deux façons de payer : le terrain d’abord, puis un prêt pour la maison ; ou un seul prêt pour le tout.`,
    facts: [`Terrain <b>${fmtM(TERRAIN_OFFRE.prix)}</b>, sans intérêt sur 12 mois`, 'Prêt bancaire sur <b>20 ans</b>', 'Chantier de <b>6 mois</b> (9 pour le F5)', 'Clôture en option'],
  },
  oui: {
    lead: 'Votre terrain est titré à votre nom : nous y construisons votre maison, livrée finie et clôturée. Votre terrain sert de garantie à la banque pour financer la construction.',
    facts: ['Clôture <b>comprise</b>', 'Prêt bancaire sur <b>20 ans</b>, sans apport possible', 'Chantier de <b>6 mois</b> (9 pour le F5)', 'Visite de votre terrain avant tout engagement'],
  },
};

function renderMode() {
  $$('.p-switch [data-terrain]').forEach((b) => { const on = b.dataset.terrain === st.terrain; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
  $('#modeLead').textContent = MODES[st.terrain].lead;
  $('#modeFacts').innerHTML = MODES[st.terrain].facts.map((f) => `<li>${f}</li>`).join('');
  document.title = (st.terrain === 'oui' ? 'Construire sur votre terrain' : 'Terrain + maison clés en main') + ' — Ikadou';
}

// ---------------------------------------------------------------- cartes des maisons
function cardHTML(m) {
  const meta = `${habTxt(m)} · ${m.sde > 1 ? m.sde + ' salles d’eau' : '1 salle d’eau'} · ${m.niveaux > 1 ? 'à étage' : 'plain-pied'}`;
  let price, mens;
  if (st.terrain === 'oui') {
    const c = m.construction;
    price = `<strong>${fmtM(c.prix)}</strong><span>clôture comprise</span>`;
    mens = `≈ ${fmtF(c.mens)} par mois sans apport` + (c.apport6 ? `<small>ou ${fmtF(143286)} avec ${fmtM(c.apport6)} d’apport</small>` : `<small>prêt à ${pct(c.taux)} sur 20 ans</small>`);
  } else {
    const t = m.terrain;
    price = `<strong>${fmtM(t.maison + TERRAIN_OFFRE.prix)}</strong><span>terrain de 6 M compris</span>`;
    mens = `≈ ${fmtF(t.opt1.mens)} par mois après le terrain<small>ou ${fmtF(t.opt2.mens)} en un seul prêt</small>`;
  }
  return `<article class="m-card${m.id === st.modele ? ' is-on' : ''}" data-modele="${m.id}">
    <button type="button" class="m-hit" data-pick="${m.id}" aria-label="Voir le plan et le financement de la maison ${m.id}"></button>
    <div class="m-media"><img src="assets/projets/${m.img}-sm.jpg" alt="Maison ${m.id}, image d’illustration" loading="lazy" decoding="async" width="760" height="430"><span class="m-tag">${m.id}</span></div>
    <div class="m-body">
      <h3>${m.id} · ${ch(m)}</h3>
      <p class="m-meta">${meta}</p>
      <p class="m-price">${price}</p>
      <p class="m-mens">${mens}</p>
      <span class="m-cta">Plan et financement →</span>
    </div>
  </article>`;
}
function renderCards() { $('#mGrid').innerHTML = MODELES.map(cardHTML).join(''); }

// ---------------------------------------------------------------- détail d'une maison
const COMPRIS = [
  'Fondations, murs en agglos, poteaux et chaînages en béton armé',
  'Toit plat en dalle, avec forme de pente, étanchéité et descentes d’eau',
  'Sols en chape lisse ; enduits et peinture intérieurs et extérieurs',
  'Fenêtres métalliques vitrées avec grilles et moustiquaires, portes intérieures en bois',
  'Électricité complète : brasseurs d’air, points lumineux, prises, tableau, terre',
  'Salle d’eau (douche, lavabo), WC, évier en inox ; fosse septique et puisard',
  'Plans, permis, suivi de chantier, demande de branchement eau et électricité',
];
function comprisList(m) {
  const l = COMPRIS.slice();
  if (m.id === 'F3') l.splice(6, 0, 'Au fond de la cour : cuisine couverte de 3 × 3 m et buanderie carrelée avec arrivée d’eau');
  else l.splice(6, 0, 'Plan de travail de cuisine' + (m.id === 'F5' ? ', escalier en béton armé et garde-corps du balcon' : ''));
  if (st.terrain === 'oui') l.push('<b>Clôture complète</b> : 70 m de mur de 2 m enduit et peint sur les deux faces, portail de 2,95 m et portillon');
  return l;
}
function nonCompris() {
  const l = st.terrain === 'oui'
    ? ['Le terrain, ses frais de titre et de bornage']
    : ['Frais de notaire, de mutation et de titre du terrain (communiqués à la signature)'];
  return l.concat([
    'Frais bancaires, d’hypothèque et d’assurance du prêt ; intérêts pendant le chantier',
    'Compteurs, cautions et abonnements eau et électricité ; meubles, électroménager, climatiseurs',
    'Étude de sol, si le terrain l’exige',
  ]);
}
const options = (m) => [
  st.terrain === 'non' ? `Clôture complète (70 m de mur, portail et portillon) : ${fmtM(TERRAIN_OFFRE.cloture)}. Dans un lotissement Ikadou, les murs de côté et de fond peuvent être partagés avec les voisins.` : null,
  'Carrelage des sols et faïence, menuiseries aluminium, cuisine équipée, placards : sur devis',
  m.plus || null,
].filter(Boolean);

function finHTML(m) {
  if (st.terrain === 'oui') {
    const c = m.construction;
    return `<div class="md-fin md-fin--one">
      <div class="fin-card">
        <h3>Un prêt bancaire, votre terrain en garantie</h3>
        <p class="fin-big">≈ ${fmtF(c.mens)} <small>par mois sur 20 ans</small></p>
        <ul class="fin-rows">
          <li><span>Montant financé</span><span>${fmtX(c.prix)}, maison et clôture</span></li>
          <li><span>Apport</span><span>aucun</span></li>
          <li><span>Taux annuel</span><span>${pct(c.taux)}${c.prix > 20e6 ? ' (prêt de plus de 20 M)' : ''}</span></li>
          <li><span>Remise des clés</span><span>vers ${esc(c.cles)}</span></li>
        </ul>
        ${c.apport6 ? `<p class="fin-alt">Ou ≈ ${fmtF(143286)} par mois à 6 % avec ${fmtX(c.apport6)} d’apport, pour ramener le prêt à 20 M.</p>` : ''}
      </div>
      <p class="fin-foot">Environ 3 mois de dossier, puis ${c.chantier} mois de chantier. La banque paie l’entreprise par tranches, sur constat de l’avancement : 30 % au démarrage, 25 % murs et chaînages, 20 % toiture, 15 % second œuvre, 10 % à la remise des clés.</p>
    </div>`;
  }
  const t = m.terrain, total = t.maison + TERRAIN_OFFRE.prix;
  return `<div class="md-fin">
    <div class="fin-card">
      <h3>Option 1 · Le terrain d’abord</h3>
      <p class="fin-big">≈ ${fmtF(t.opt1.mens)} <small>par mois ensuite</small></p>
      <ul class="fin-rows">
        <li><span>Avant le prêt</span><span>${fmtX(TERRAIN_OFFRE.prix)} sur 12 mois, sans intérêt (${fmtF(TERRAIN_OFFRE.mensualite)} par mois)</span></li>
        <li><span>Prêt bancaire</span><span>${fmtX(t.opt1.pret)}, la maison seule</span></li>
        <li><span>Taux, durée</span><span>${pct(t.opt1.taux)}, 20 ans</span></li>
        <li><span>Remise des clés</span><span>vers ${esc(t.opt1.cles)}</span></li>
      </ul>
      ${t.opt1.apport6 ? `<p class="fin-alt">Ou ≈ ${fmtF(143286)} par mois à 6 % avec ${fmtX(t.opt1.apport6)} d’apport.</p>` : ''}
    </div>
    <div class="fin-card">
      <h3>Option 2 · Un seul prêt</h3>
      <p class="fin-big">≈ ${fmtF(t.opt2.mens)} <small>par mois</small></p>
      <ul class="fin-rows">
        <li><span>Avant le prêt</span><span>rien à payer, pas d’apport</span></li>
        <li><span>Prêt bancaire</span><span>${fmtX(t.opt2.pret)}, terrain et maison</span></li>
        <li><span>Taux, durée</span><span>${pct(t.opt2.taux)}, 20 ans</span></li>
        <li><span>Remise des clés</span><span>vers ${esc(t.opt2.cles)}</span></li>
      </ul>
    </div>
    <p class="fin-foot">Total du projet : ${fmtX(total)} (≈ ${fmtE(toE(total))}), dont la maison ${fmtX(t.maison)}. L’option 1 coûte moins cher par mois ; l’option 2 donne les clés une dizaine de mois plus tôt, sans rien payer avant le prêt. Le terrain peut aussi se payer sur plus de 12 mois.</p>
  </div>`;
}

function views(m) {
  const v = [{ id: 'photo', label: 'La maison', src: `assets/projets/${m.img}.jpg`, alt: `Maison ${m.id}, image d’illustration` },
    { id: 'plan', label: m.niveaux > 1 ? 'Les plans' : 'Le plan', src: `assets/projets/${m.plan}`, alt: `Plan de la maison ${m.id}, cotes en mètres`, plan: true }];
  if (m.vue) v.push({ id: 'ciel', label: 'Vue du ciel', src: `assets/projets/${m.vue}`, alt: `La maison ${m.id} sur sa parcelle, vue du ciel` });
  return v;
}

function renderDetail() {
  const m = modeleById(st.modele), vs = views(m);
  if (!vs.some((v) => v.id === st.vue)) st.vue = 'photo';
  const cur = vs.filter((v) => v.id === st.vue)[0];
  const ctaLabel = st.terrain === 'oui' ? `Faire construire un ${m.id} sur mon terrain` : `Recevoir la proposition ${m.id} + terrain`;
  $('#modele').innerHTML = `<div class="container">
    <div class="md-head">
      <div>
        <p class="kicker">Maison ${m.id} · ${ch(m)}${st.terrain === 'oui' ? ' · sur votre terrain' : ' · avec terrain'}</p>
        <h2 class="p-h2">${habTxt(m)}${m.niveaux > 1 ? ', <em>sur deux niveaux</em>' : ', <em>de plain-pied</em>'}</h2>
      </div>
      <div class="md-pick" role="radiogroup" aria-label="Choisir une maison">
        ${MODELES.map((x) => `<button type="button" role="radio" data-pick="${x.id}" class="${x.id === m.id ? 'is-on' : ''}" aria-checked="${x.id === m.id}">${x.id}</button>`).join('')}
      </div>
    </div>
    <div class="md-grid">
      <div>
        <div class="md-gal">
          <div class="md-stage"><img src="${esc(cur.src)}" alt="${esc(cur.alt)}" class="${cur.plan ? 'is-plan' : ''}" decoding="async"></div>
          <div class="md-views" role="tablist" aria-label="Vues de la maison">
            ${vs.map((v) => `<button type="button" role="tab" data-vue="${v.id}" class="${v.id === cur.id ? 'is-on' : ''}" aria-selected="${v.id === cur.id}">${v.label}</button>`).join('')}
          </div>
        </div>
        <p class="md-note">${cur.plan ? 'Plan indicatif, mobilier indicatif, cotes en mètres. Implantation adaptée à votre parcelle.' : 'Image d’illustration : volumes du plan, teintes et environnement indicatifs.'}</p>
      </div>
      <div class="md-info">
        <p class="md-resume">${esc(m.resume)}</p>
        <table class="md-rooms"><tbody>
          ${m.pieces.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}
        </tbody></table>
        ${m.plus ? `<p class="md-plus">${esc(m.plus)}</p>` : ''}
      </div>
    </div>
    ${finHTML(m)}
    <div class="md-lists">
      <div><h3>Ce que comprend le prix</h3><ul class="dots">${comprisList(m).map((x) => `<li>${x}</li>`).join('')}</ul></div>
      <div>
        <h3>En option</h3><ul class="dots">${options(m).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h3 style="margin-top:22px">Non compris</h3><ul class="dots dots--muted">${nonCompris().map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </div>
    </div>
    <div class="md-ctas">
      <a class="btn btn-wa btn-lg" data-wa="modele" data-modele="${m.id}" data-offre="${st.terrain === 'oui' ? 'construction' : 'terrain'}" href="#" target="_blank" rel="noopener">
        <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-wa"/></svg>${ctaLabel}</a>
      ${st.terrain === 'oui' ? '<a class="btn btn-outline btn-lg" href="./#papiers">Mon terrain est-il assez titré&nbsp;?</a>' : ''}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- étapes, conditions, mentions
function renderSteps() {
  const s = st.terrain === 'oui'
    ? [['Votre terrain', 'Vérification de votre titre foncier et visite du terrain.'], ['Votre prêt', 'Simulation selon votre salaire, votre âge et votre catégorie.'], ['Le dossier', 'Dossier de prêt et permis de construire.'], ['Le chantier', 'Accord de la banque, chantier de 6 mois (9 pour le F5), remise des clés.']]
    : [['Votre prêt', 'Simulation selon votre salaire, votre âge et votre catégorie.'], ['Votre lot', 'Choix du lot et signature de la promesse de vente.'], ['Le paiement', 'Option 1 : mensualités du terrain. Option 2 : dossier de prêt.'], ['Le chantier', 'Accord de la banque, chantier de 6 mois (9 pour le F5), remise des clés.']];
  $('#steps').innerHTML = s.map((x) => `<li><b>${esc(x[0])}</b>${esc(x[1])}</li>`).join('');
  const cond = [
    'Salaire net d’au moins 300 000 FCFA, domicilié dans la banque qui prête. En dessous, le prêt est plus court et demande un apport : nous refaisons la simulation avec vous.',
    'Âge : le prêt doit être remboursé avant la retraite. Pour 20 ans, un fonctionnaire doit avoir au plus 45 ans en catégorie A, 42 en B2, 41 en B1, 38 en C au début du prêt.',
    'Vous vivez hors du Mali ou vous n’êtes pas salarié ? La banque demande alors un apport plus important : nous faisons la simulation avec vous.',
    st.terrain === 'oui'
      ? 'Terrain titré à votre nom (titre foncier), libre de toute hypothèque. Une lettre d’attribution ou un permis d’occuper ne suffit généralement pas : <a href="./#papiers">voir la mise en règle</a>.'
      : 'Garantie : le terrain titré à votre nom et la maison, hypothéqués au profit de la banque, avec une assurance décès-invalidité.',
    'Frais de dossier, d’hypothèque et d’assurance, intérêts pendant le chantier : communiqués par la banque, à régler à part.',
  ];
  $('#conditions').innerHTML = cond.map((x) => `<li>${x}</li>`).join('');
  const eng = (st.terrain === 'oui' ? ['Visite et relevé de votre terrain avant tout engagement'] : []).concat([
    'Marché de construction à prix ferme au lancement du chantier, avec planning et pénalités de retard',
    'Paiement de l’entreprise par tranches, seulement après contrôle de l’avancement',
    'Visite de chantier à chaque étape ; remise des clés avec procès-verbal de réception',
  ]);
  $('#engagements').innerHTML = eng.map((x) => `<li>${esc(x)}</li>`).join('');
  $('#fine').textContent = `Prix de ${OFFRES_MAJ}, actualisés au lancement du chantier selon l’évolution des coûts de construction. Mensualités indicatives, constantes sur 20 ans, hors frais et assurance, sous réserve d’acceptation du dossier par la banque. Dates de remise des clés estimées pour une signature en ${OFFRES_MAJ}. Images d’illustration. Offre non contractuelle.`;
}

function renderCross() {
  const n = (k) => BIENS.filter((b) => b.kind === k).length;
  const k = PROGRAMMES[0];
  const x = [
    st.terrain === 'oui'
      ? { href: 'construire.html?terrain=non', small: 'Terrain + construction', b: 'Pas encore de terrain titré ?', s: `Une parcelle de 300 m² à 6 M FCFA et la maison, dans un seul projet.` }
      : { href: 'construire.html?terrain=oui', small: 'Construction seule', b: 'Vous avez déjà un terrain ?', s: 'Nous construisons sur votre terrain titré, clôture comprise.' },
    { href: 'programmes.html', small: 'Programme immobilier', b: `${k.type} à ${k.ville}`, s: `${k.maisons} maisons de ${k.hab} m² sur parcelles titrées, ${fmtM(k.prixMin).replace(' M FCFA', '')} à ${fmtM(k.prixMax)}.` },
    { href: 'biens.html?type=villa', small: 'Villa ancienne', b: 'Habiter tout de suite ?', s: `${n('villa')} villas et maisons déjà construites, avec leur papier de propriété.` },
  ];
  $('#cross').innerHTML = x.map((c) => `<a class="x-card" href="${c.href}"><small>${esc(c.small)}</small><b>${esc(c.b)}</b><span>${esc(c.s)}</span><i>Voir →</i></a>`).join('');
}

function renderAll() { renderMode(); renderCards(); renderDetail(); renderSteps(); renderCross(); }

// ---------------------------------------------------------------- interactions
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-terrain]');
  if (t) { st.terrain = t.dataset.terrain; saveProjet(st.terrain === 'oui' ? 'construction' : 'terrain-construction'); syncURL(); renderAll(); return; }
  const pick = e.target.closest('[data-pick]');
  if (pick) {
    st.modele = pick.dataset.pick; syncURL(); renderCards(); renderDetail();
    if (pick.classList.contains('m-hit')) {
      const top = $('#modele').getBoundingClientRect().top + window.pageYOffset - 64;
      window.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    track('ViewContent', { content_name: 'maison ' + st.modele, offre: st.terrain });
    return;
  }
  const v = e.target.closest('[data-vue]');
  if (v) { st.vue = v.dataset.vue; renderDetail(); }
});

saveProjet(st.terrain === 'oui' ? 'construction' : 'terrain-construction');
renderAll();
syncURL();
if (p.get('modele') && $('#modele')) $('#modele').scrollIntoView();
