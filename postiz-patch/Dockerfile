# Postiz v2.26.0 (https://github.com/gitroomhq/postiz-app, AGPL-3.0) with Popto's changes from patch-postiz.js
FROM ghcr.io/gitroomhq/postiz-app:v2.26.0
COPY patch-postiz.js /tmp/patch-postiz.js
RUN node /tmp/patch-postiz.js && rm /tmp/patch-postiz.js
