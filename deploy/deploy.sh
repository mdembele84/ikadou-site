#!/bin/sh
# Déploie le site sur Railway (projet ikadou-site, service site).
# Le dossier personnel est un dépôt git : on envoie une copie propre, jamais ce dossier lui-même.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT/site"
cp -R "$ROOT/index.html" "$ROOT/biens.html" "$ROOT/css" "$ROOT/js" "$ROOT/assets" "$OUT/site/"
cp "$ROOT/deploy/Dockerfile" "$ROOT/deploy/Caddyfile" "$OUT/"
cd "$OUT"
railway link --project cfaa363c-53e2-4924-ba9c-9b3706cb1478 --service 1dfc5f5d-7353-41d9-8cce-8473d348ef0a --environment production
# --detach : la lecture du journal de build échoue souvent sans que le déploiement échoue
railway up "$OUT" --path-as-root --service 1dfc5f5d-7353-41d9-8cce-8473d348ef0a --environment production --detach
echo "Envoyé. En ligne d'ici une minute : https://site-production-ace2.up.railway.app"
