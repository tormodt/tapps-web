# Tapps Arcade Web Portal (`tapps-web`)

Static web portal and playable HTML5 browser versions of all 7 Tapps Arcade games:

1. **Frog Rush** (`games/frogrush/`)
2. **Local Rush: Physics Arcade** (`games/localrush/`)
3. **Bunker Strike** (`games/bunkerstrike/`)
4. **Sky Turret** (`games/skyturret/`)
5. **Brick Breaker** (`games/brickbreaker/`)
6. **Builder Crew** (`games/buildercrew/`)
7. **Star Swarm** (`games/starswarm/`)

Also includes a unified **Privacy Policy** (`privacy.html`) ready for Google Play Console (`tapps-support@ttonnesen.no`).

## Hosting

This repository is 100% static HTML, CSS, and JavaScript (no build step required). Deploy the root folder directly to any static host or web server:

- **Nginx / Apache / Caddy:** Point the document root to the repo root.
- **Cloudflare Pages / Netlify / GitHub Pages:** Connect the repo with build command empty and publish directory `/`.
- **Local preview:** Run `npx serve .` or `python -m http.server 8080`.

## Remote ad config (`config/ads.json`)

The Android apps fetch `https://tapps.fun/config/ads.json` at startup (cached locally, hardcoded fallback) to tune interstitial pacing without an app release:

- `freeRounds` – finished rounds with no interstitials (new players)
- `rampUntilRound` / `rampEvery` – during the ramp, at most one interstitial every N rounds
- `fullEvery` – at full ad pressure, at most one interstitial every N rounds
- `minSecondsBetween` – minimum seconds between interstitials
- `skipAfterRewardedMinutes` – skip forced ads shortly after a rewarded video
- `upsellEveryNthInterstitial` – show the soft "Remove ads" offer after every Nth interstitial

Values in `default` apply to all games; per-game overrides go in `games.<gameKey>`.
