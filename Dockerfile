# Site statique servi par Caddy. Construit par Railway à chaque envoi sur la branche main.
FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY index.html biens.html /srv/
COPY css /srv/css
COPY js /srv/js
COPY assets /srv/assets
