# Ante-Possessive Lives in the Americas

**This project has moved:** the site is at https://ante-possessive-lives.github.io/ and its files are at https://github.com/ante-possessive-lives/ante-possessive-lives.github.io. This repository only forwards the old address (`forward/`); `site/` is a copy from 14 December 2026.

Collaborative scholarly site directed by David Kazanjian, on how Black and Indigenous social relations confront racial capitalism across two legal histories at the turn of the eighteenth century.

**Live site:** https://ante-possessive-lives.github.io/

Web design and build by [Andrew Cao](https://andrewcao.org/), whose other work is listed there.

## Layout
- `forward/`: the only folder this repository publishes. Its pages send the old address to the new site. Every push to `main` publishes them through `.github/workflows/pages.yml`.
- `site/`: a copy of the website as it stood on 14 December 2026, plain static HTML, CSS and JavaScript. It is not published, and changes here do not reach the live site, which is built from https://github.com/ante-possessive-lives/ante-possessive-lives.github.io.
- `tools/preview/`: the browser preview used while the site was published from this repository.
- `cloudflare-redirect/`: forwards the former address, ante-possessive-lives.pages.dev, to this repository's address, which sends visitors on to the new site.
- `docs/storymaps/`: the published StoryMaps the case studies are built from.

## Local preview
From `site/`, run `python3 -m http.server 8000` and open http://localhost:8000/. This shows the 14 December 2026 copy, not the current site.

Credits for the research, writing and images are on the site's About & Credits page and in `docs/site-notes/ASSET-CREDITS.md`.
