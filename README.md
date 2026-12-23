# Popto source

[Popto](https://popto.app) runs [Postiz](https://github.com/gitroomhq/postiz-app) v2.26.0 with the changes in this repository. Postiz is licensed under the GNU Affero General Public License, version 3 (AGPL-3.0), and so are these changes. See `LICENSE`.

## What's here

- `postiz-patch/`: our changes to Postiz. `patch-postiz.js` edits the built files of the official v2.26.0 image, and `Dockerfile` builds the image we run.
  - TikTok posting screen: no default audience, comments off by default, the Music Usage Confirmation line is always shown for direct posts, branded content can't be set to "Self only", and the upload notice has new wording.
  - An audience is only required for direct posts to TikTok, not for uploads to the TikTok inbox.
  - Video drafts for the TikTok inbox are fetched by TikTok from our server (`PULL_FROM_URL`) instead of uploaded in chunks.
  - The TikTok posting screen asks TikTok for the creator's current settings each time it opens: only the audiences and interactions TikTok allows for that creator, and a stop when the creator can't post right now.
  - YouTube asks only for the permissions the app uses.
- `theme/`: the CSS, script and icons that give Popto its look. Caddy adds them to each page (`caddy.Dockerfile`).

## Get the complete source

1. The original source: [gitroomhq/postiz-app at v2.26.0](https://github.com/gitroomhq/postiz-app/tree/v2.26.0).
2. Our changes: this repository.

To build the same image:

```bash
docker build -t popto/postiz:v2.26.0-p3 postiz-patch
```

Questions: hello@popto.app
