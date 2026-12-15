# Caddy with the replace-response plugin, used to add the Popto theme
# (popto.css + popto.js) to every Postiz page without modifying Postiz.
FROM caddy:2.10-builder AS builder
RUN xcaddy build --with github.com/caddyserver/replace-response

FROM caddy:2.10
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
