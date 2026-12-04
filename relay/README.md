# Relay

A small Node service that passes Library Events to the machines listening. It stores
nothing on disk: the latest event per Library and the open connections live in memory,
so a restart forgets them. Clients run a full Sync on every reconnect, so nothing is lost.

## Run

    SHELF_RELAY_SECRET=choose-a-long-random-string node relay/src/main.ts

Node 26, no install step. Or build the image with `docker build -t shelf-relay relay/`
and run it with `-e SHELF_RELAY_SECRET=...  -p 8080:8080`.

## Environment

- `SHELF_RELAY_SECRET` (required): the shared secret the publish workflow signs with. The
  Relay refuses to start without it.
- `PORT` (default 8080).
- `SHELF_ALLOWED_LIBRARIES` (optional): comma-separated Library git URLs. When set, publishing
  or subscribing for any other Library gets 403.

## Endpoints

- `POST /publish` with body `{"library","commit","publishedAt"}` and header
  `X-Shelf-Signature: sha256=<hex HMAC-SHA256 of the raw body>`. Answers 202; 401 for a bad
  or missing signature; 400 for a malformed body or a `publishedAt` more than 10 minutes
  from now; 413 over 4 KB.
- `GET /events?library=<url>` is a Server-Sent Events stream. On connect it sends the latest
  event it has seen for that Library, then each new one as `event: library-changed`.
  A comment goes out every 25 seconds to keep proxies from closing the connection. Over 5,000
  open connections it answers 503. It remembers at most 64 Libraries.
- `GET /healthz` answers `{"ok":true,"subscribers":n}`.

Library URLs are compared after trimming, dropping a trailing `/` and `.git`, and
lower-casing the host.

## Behind a reverse proxy

Turn response buffering off for `/events`, or events arrive in batches. In nginx:

    location /events {
      proxy_pass http://127.0.0.1:8080;
      proxy_http_version 1.1;
      proxy_set_header Connection "";
      proxy_buffering off;
      proxy_read_timeout 1h;
    }

The Relay also sends `X-Accel-Buffering: no`. Terminate TLS at the proxy.
