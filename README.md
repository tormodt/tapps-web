# Tapps Arcade Web Portal (`tapps-web`)

Static web portal and playable HTML5 browser versions of all 4 Tapps Arcade games:

1. **Neon Frogger: Retro Arcade** (`games/frogger/`)
2. **Local Rush: Physics Arcade** (`games/localrush/`)
3. **Neon Return Fire: CTF Arcade** (`games/returnfire/`)
4. **Neon Turret: Retro AA Shooter** (`games/turret/`)

Also includes a unified **Privacy Policy** (`privacy.html`) ready for Google Play Console (`tapps-support@ttonnesen.no`).

## Hosting

This repository is 100% static HTML, CSS, and JavaScript (no build step required). Deploy the root folder directly to any static host or web server:

- **Nginx / Apache / Caddy:** Point the document root to the repo root.
- **Cloudflare Pages / Netlify / GitHub Pages:** Connect the repo with build command empty and publish directory `/`.
- **Local preview:** Run `npx serve .` or `python -m http.server 8080`.
