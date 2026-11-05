#!/bin/sh
# Déploiement manuel de secours (normalement : un envoi sur la branche main de GitHub suffit,
# Railway reconstruit le site tout seul).
# Envoie exactement le dernier commit (git archive) : les modifications non commitées ne partent pas.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -n "$(git -C "$ROOT" status --porcelain)" ]; then
  echo "Attention : modifications non commitées, elles ne seront PAS envoyées."
fi
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
git -C "$ROOT" archive HEAD | tar -x -C "$OUT"
cd "$OUT"
railway link --project cfaa363c-53e2-4924-ba9c-9b3706cb1478 --service 1dfc5f5d-7353-41d9-8cce-8473d348ef0a --environment production
# --detach : la lecture du journal de build échoue souvent sans que le déploiement échoue
railway up "$OUT" --path-as-root --service 1dfc5f5d-7353-41d9-8cce-8473d348ef0a --environment production --detach
echo "Envoyé. En ligne d'ici une minute : https://site-production-ace2.up.railway.app"
