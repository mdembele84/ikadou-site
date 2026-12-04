# Site Ikadou

Site vitrine d'Ikadou : accueil en 3D (Three.js) et page de recherche des biens
(liste + carte Leaflet). HTML, CSS et JS sans étape de build.

En ligne : https://site-production-ace2.up.railway.app

## Voir le site en local

```bash
python3 -m http.server 4321
```

puis ouvrir http://localhost:4321 (les modules ES ne se chargent pas en `file://`).

## Mettre en ligne

Un envoi sur la branche `main` suffit : Railway reconstruit l'image (`Dockerfile`,
Caddy) et la met en ligne en une minute environ.

Secours manuel, qui envoie le dernier commit sans passer par GitHub :

```bash
deploy/deploy.sh
```

## Pages

- `index.html` : accueil 3D, section « Quel est votre projet ? » (7 projets + guide en 2 questions)
- `biens.html` : catalogue (terrains, villas et maisons, immeubles, locaux commerciaux), liste + carte
- `construire.html` : maisons F2 à F5, avec terrain (`?terrain=non`) ou sur le terrain du client (`?terrain=oui`)
- `programmes.html` : programmes immobiliers neufs (Kati – Hèrèmakono)

## Prix des maisons et des programmes

Tout est dans `js/offres.js` (projets, maisons F2 à F5, programme de Kati), repris des
brochures Ikadou. Les prix et dates de remise des clés sont ceux de `OFFRES_MAJ` :
à mettre à jour à chaque nouvelle brochure.

## Données

`js/data.js` est un instantané du catalogue Ikadou (31 biens au 04/11/2026),
sans numéros de titre foncier ni de lettre d'attribution. Le dépôt est public :
ne pas y remettre l'extrait brut (`data/`, ignoré par git).
