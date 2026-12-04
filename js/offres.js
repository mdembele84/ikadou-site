/* =========================================================
   Ikadou — projets proposés au client et offres « neuf »
   Source : brochures Ikadou du 03-04/12/2026 (Drive « 210 Ikadou / Projets »)
   et brochure du programme de Kati du 13/11/2026.
   Aucun import : ce module est lu par common.js (messages WhatsApp) et par les pages.
   ========================================================= */

export const OFFRES_MAJ = 'décembre 2026';

// ---------------------------------------------------------------- les 7 projets
// kind : type du catalogue filtré sur biens.html ; href : page la plus utile pour ce projet
export const PROJETS = [
  { id: 'terrain', label: 'Terrain', titre: 'Acheter un terrain', famille: 'Terrain',
    line: 'Une parcelle pour construire plus tard, avec son papier de propriété affiché.', kind: 'terrain', href: 'biens.html?type=terrain' },
  { id: 'terrain-construction', label: 'Terrain + construction', titre: 'Un terrain et une maison neuve', famille: 'Neuf',
    line: 'Une parcelle de 300 m² et une maison F2 à F5 livrée finie, payées en une ou deux étapes.', img: 'assets/projets/f3-vue-ciel-sm.jpg', href: 'construire.html?terrain=non' },
  { id: 'construction', label: 'Construction seule', titre: 'Construire sur mon terrain', famille: 'Neuf',
    line: 'Votre terrain est titré à votre nom : nous y construisons votre maison, clôture comprise.', img: 'assets/projets/f4-sm.jpg', href: 'construire.html?terrain=oui' },
  { id: 'programme', label: 'Programmes immobiliers', titre: 'Une maison dans un programme', famille: 'Neuf',
    line: 'Une maison neuve dans un lotissement titré, à réserver avant la remise des clés.', img: 'assets/projets/kati-1-sm.jpg', href: 'programmes.html' },
  { id: 'villa', label: 'Villa ancienne', titre: 'Une villa déjà construite', famille: 'Ancien',
    line: 'Une villa ou une maison existante, à habiter ou à rénover tout de suite.', kind: 'villa', href: 'biens.html?type=villa' },
  { id: 'immeuble', label: 'Immeuble ancien', titre: 'Un immeuble existant', famille: 'Ancien',
    line: 'Un immeuble à louer ou à exploiter, avec ses revenus à vérifier.', kind: 'immeuble', href: 'biens.html?type=immeuble' },
  { id: 'commerce', label: 'Local commercial', titre: 'Un local commercial', famille: 'Ancien',
    line: 'Un local pour votre activité ou à louer, au bord d’un axe passant.', kind: 'commerce', href: 'biens.html?type=commerce' },
];
export const projetById = (id) => PROJETS.filter((p) => p.id === id)[0] || null;
export const projetByKind = (kind) => PROJETS.filter((p) => p.kind === kind)[0] || null;

// ---------------------------------------------------------------- maisons F2 à F5 (terrain + construction, construction seule)
// terrain : terrain de 6 M dans un lotissement Ikadou + maison, deux options de paiement
//   opt1 = terrain payé sur 12 mois (500 000 F) puis prêt pour la maison ; opt2 = un seul prêt.
// construction : sur le terrain titré du client, clôture complète comprise.
// Mensualités constantes sur 20 ans, hors frais et assurance, sous réserve d'accord de la banque.
export const TERRAIN_OFFRE = { prix: 6000000, mois: 12, mensualite: 500000, surface: 300, cloture: 5900000 };
export const MODELES = [
  {
    id: 'F2', chambres: 1, sde: 1, hab: 41.5, niveaux: 1, img: 'f2', plan: 'plan-f2.png',
    resume: 'Séjour-cuisine de 22 m², une chambre, salle d’eau et WC séparés, terrasse couverte.',
    pieces: [['Séjour-cuisine', '22,1 m²'], ['Chambre', '10,9 m²'], ['Salle d’eau et WC', ''], ['Terrasse couverte', '']],
    plus: 'Une 2e chambre de 11,9 m² peut s’ajouter plus tard sur le côté.',
    terrain: { maison: 16000000, opt1: { pret: 16000000, taux: 6, mens: 114629, cles: 'août 2028' }, opt2: { pret: 22000000, taux: 7.5, mens: 177231, cles: 'octobre 2027' } },
    construction: { prix: 21900000, taux: 7.5, mens: 176425, apport6: 1900000, cles: 'octobre 2027', chantier: 6 },
  },
  {
    id: 'F3', chambres: 2, sde: 1, hab: 58.1, niveaux: 1, img: 'f3', plan: 'plan-f3.png', vue: 'f3-vue-ciel.jpg',
    resume: 'Séjour de 26 m², chambre parentale et 2e chambre, cuisine couverte et buanderie dans la cour, terrasse de 9 m².',
    pieces: [['Séjour', '25,8 m²'], ['Chambre parentale', '11,9 m²'], ['Chambre 2', '10,9 m²'], ['Hall, placard, dégagement', '4,5 m²'], ['Salle d’eau, WC', '5,0 m²'], ['Terrasse couverte', '9,0 m²'], ['Cuisine extérieure couverte', '3 × 3 m']],
    plus: 'Une 3e chambre de 10,4 m² se construit derrière, sans rien démolir : environ 2,55 M FCFA aux prix de 2026.',
    terrain: { maison: 20000000, opt1: { pret: 20000000, taux: 6, mens: 143286, cles: 'août 2028' }, opt2: { pret: 26000000, taux: 7.5, mens: 209454, cles: 'octobre 2027' } },
    construction: { prix: 25900000, taux: 7.5, mens: 208649, apport6: 5900000, cles: 'octobre 2027', chantier: 6 },
  },
  {
    id: 'F4', chambres: 3, sde: 2, hab: 75.7, niveaux: 1, img: 'f4', plan: 'plan-f4.png',
    resume: 'Séjour-cuisine de 29 m², trois chambres dont une suite avec sa salle d’eau, terrasse couverte.',
    pieces: [['Séjour-cuisine', '29,0 m²'], ['Chambre parentale avec salle d’eau', '11,4 m²'], ['Chambre 2', '11,9 m²'], ['Chambre 3', '10,4 m²'], ['2 salles d’eau', ''], ['Terrasse couverte', '']],
    terrain: { maison: 22600000, opt1: { pret: 22600000, taux: 7.5, mens: 182064, apport6: 2600000, cles: 'août 2028' }, opt2: { pret: 28600000, taux: 7.5, mens: 230400, cles: 'octobre 2027' } },
    construction: { prix: 28500000, taux: 7.5, mens: 229594, cles: 'octobre 2027', chantier: 6 },
  },
  {
    id: 'F5', chambres: 4, sde: 3, hab: 82.3, niveaux: 2, img: 'f5', plan: 'plan-f5.png',
    resume: 'Maison à étage : séjour-cuisine et une chambre au rez-de-chaussée, trois chambres et un balcon à l’étage.',
    pieces: [['Séjour-cuisine (rez-de-chaussée)', '22,1 m²'], ['Chambre 1 (rez-de-chaussée)', '10,9 m²'], ['Chambres 2, 3 et 4 (étage)', '10,9 · 11,9 · 8,6 m²'], ['3 salles d’eau', ''], ['Balcon, escalier en béton armé', '']],
    terrain: { maison: 32100000, opt1: { pret: 32100000, taux: 7.5, mens: 258595, cles: 'novembre 2028' }, opt2: { pret: 38100000, taux: 7.5, mens: 306931, cles: 'janvier 2028' } },
    construction: { prix: 38000000, taux: 7.5, mens: 306125, cles: 'janvier 2028', chantier: 9 },
  },
];
export const modeleById = (id) => MODELES.filter((m) => m.id === id)[0] || null;

// ---------------------------------------------------------------- programmes immobiliers
export const PROGRAMMES = [
  {
    id: 'kati-heremakono', nom: 'Kati – Hèrèmakono', ville: 'Kati', maisons: 25, type: 'Maisons F4 de plain-pied',
    prixMin: 35000000, prixMax: 40000000, hab: 120, parcelle: 300,
    img: 'assets/projets/kati-1-sm.jpg',
    maps: 'https://www.google.com/maps/search/?api=1&query=H%C3%A8r%C3%A8makono%2C+Kati%2C+Mali',
  },
];
