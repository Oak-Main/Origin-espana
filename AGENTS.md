# Origin España — Repository Instructions & Master AEO Contract

## Live Architecture (Read Before Editing)
- **Static Bilingual Builder (`build.mjs`):** Zero-dependency deterministic Node static site generator producing English-default pages (`/`, `/recipes/`, `/recipes/<slug>/`, `/search/`) and full Spanish mirrors (`/es/`, `/es/recetas/`, `/es/receta/<slug>/`, `/es/buscar/`) from `recipes.json` and `recipes.en.json`, plus committed `dist/` output, `sitemap.xml` (26 canonical URLs), `robots.txt`, `404.html`, deterministic CITABLE Markdown mirrors (`dist/*.md`), and `dist/llms.txt`.
- **Committed Artifact Parity Gates:** `scripts/verify-sitemap.sh`, `scripts/test-verify-sitemap.py`, and `.github/workflows/ci.yml` verify byte-for-byte parity between committed `dist/` and a clean `node build.mjs` rebuild (and verify that the first JSON-LD script on every recipe page is `@type: "Recipe"` with exact ingredient/step counts). Keep `dist/_aeo_kv/` gitignored and never break committed `dist/` determinism.
- **Legal Kit (`scripts/legal-build.mjs`):** Fails closed if any `{{TOKEN}}` in `legal/legal.config.json` is unresolved. Preserve `legal/legal.config.json` and `legal/templates/*`.
- **Cloudflare Zone Worker (`cloudflare/seo/worker.js` + `cloudflare/seo/wrangler.toml`):** Worker `originespana-seo` on `originespana.com/*` preserves legacy `/receta/*` 301 redirects and `SEO_OVERRIDES` (with EN override on `/recipes/paella-valenciana/` and ES override on `/es/receta/paella-valenciana/`), serves Agent Experience (AX) Markdown mirrors (`/llms.txt`, `/*.md`, `/aeo/*.md`) and RFC 9110 `Accept: text/markdown` negotiation from `AEO_MD_KV`, appends `Link` alternate Markdown and `Vary: Accept` headers on mirrored HTML responses, and disables `/_aeo/attribution` with HTTP `405`.

## Privacy: analytics and ads allowed, always named
- **Analytics and ads allowed (Kevyn, Dec 22 2026):** the site may run analytics now and ads once it qualifies for an ad network. Name every tool on the privacy page the day it is turned on, and never write that the site runs no analytics, no tracking or no cookies. Prefer tools Cloudflare adds at the edge (Web Analytics, Zaraz) over scripts written into the build, and allow their hosts in any CSP. The rules on `/_aeo/attribution`, UTM parameters and fabricated ratings still hold.
- `legal/legal.config.json` discloses only Cloudflare Web Analytics (`ga=False`, zero Google Analytics, zero affiliate links, zero custom D1 telemetry database).
- NEVER add affiliate tags or UTM query parameters anywhere.
- `cloudflare/seo/wrangler.toml` MUST bind **ONLY `AEO_MD_KV`** (`id = "acdfe3e449874e9482758b647bac0559"`) and **ZERO `d1_databases` / ZERO `AEO_DB`**.
- `cloudflare/seo/worker.js` MUST return HTTP `405 Method Not Allowed` (`Cache-Control: no-store`, `X-Robots-Tag: noindex`, `X-Content-Type-Options: nosniff`) on `/_aeo/attribution`.

## Culinary & Portfolio Guardrails
- **Strict December 31, 2026 Layout Freeze:** Preserve the existing warm cream/paper/terracotta/olive palette, typography, card grids, and recipe column layout. All AEO additions must be semantic and additive using existing CSS custom properties and `.aeo-table-wrap` (`overflow-x: auto`).
- **Schema & Culinary Accuracy:** Never emit fabricated `aggregateRating` stars or guessed/unverified `NutritionInformation` in `Recipe` JSON-LD. Maintain strict 1:1 EN/ES ingredient and step fidelity, authentic regional Spanish techniques (e.g., Valencia *Paella Valenciana* with Bomba/Senia rice, chicken/rabbit, and zero chorizo), and verified USDA FSIS internal cooking temperatures (`165°F / 74°C` poultry & reheating, `160°F / 71°C` egg dishes/custards & ground sausage, `145°F / 63°C + 3 min rest` whole pork).
- **WebMCP Safety:** Attach non-PII browser-local WebMCP (`toolname="search_spanish_regional_recipes"`) strictly to recipe search `<form>` controls with `event.agentInvoked` / `event.respondWith`. NEVER add `toolautosubmit` and NEVER instrument contact or email forms.

## Master AEO Contract Addendum
Follow `.agent/rules/aeo-contract.md` in full on every editorial, structured-data, WebMCP, and edge AX edit. Before opening or updating any PR, run:
1. `node scripts/legal-build.mjs --check-only`
2. `node build.mjs`
3. `bash scripts/verify-sitemap.sh` and `python3 scripts/test-verify-sitemap.py` (against clean committed `dist/` without `dist/_aeo_kv/`)
4. `node --test cloudflare/seo/worker.test.mjs`
5. `python3 scripts/compile_md_mirrors.py --config aeo.config.json --dist-dir dist`
6. `python3 scripts/aeo_build_linter.py --config aeo.config.json --build-dir dist --mode master`
