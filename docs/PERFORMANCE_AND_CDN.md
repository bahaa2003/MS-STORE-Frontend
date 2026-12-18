# Performance, caching and Cloudflare (free plan)

Everything here uses free/open-source tooling only (Vite, sharp/libvips, Fontsource, Node's built-in zlib,
nginx, Cloudflare Free). Nothing was applied to the production server by the code change itself.

## What the build now does

| Area | Change |
|---|---|
| Images | `npm run optimize:images` resizes to the real display size and writes WebP (+ AVIF for the hero) into `src/assets/optimized/`, checking PSNR >= 37 dB per file. Originals are untouched. |
| Responsive images | Hero slider uses `<picture>` (AVIF, then WebP) with `srcset`/`sizes`; category cards use `srcset`. Uploaded catalogue images get `srcset` from the backend's `-o-480/-800` variants (`src/utils/responsiveImage.js`). |
| Lazy loading | Row/thumbnail images use `loading="lazy" decoding="async"`; above-the-fold images stay eager (hero is `fetchpriority="high"`). |
| Fonts | Cairo (variable) and Poppins are self-hosted (Fontsource). No Google Fonts `@import`, no third-party DNS/TLS. Tajawal was removed: it was only a fallback behind Cairo, which already covers Arabic. The two first-paint Cairo files are preloaded. |
| First paint | The boot-loader CSS is inlined in `index.html` (it used to wait for the JS bundle); its logo went from 271 KB PNG to a 17.8 KB WebP. |
| LCP | The first hero slide no longer fades in from opacity 0, so it paints immediately. |
| Compression | `vite build` writes `.br` and `.gz` next to every text asset. |
| JS/CSS | Minified by Vite (esbuild), route-level code splitting and vendor chunks already in place, target `es2022`. |

## Caching policy

| Path | Cache-Control | Why |
|---|---|---|
| `/assets/*` (fingerprinted) | `public, max-age=31536000, immutable` | name changes with content |
| `/`, `/index.html` | `no-cache` | new deploys visible at once |
| icons / favicons | `public, max-age=86400` | unversioned |
| `/uploads/{products,categories,payments,target-apps}/*` | `public, max-age=31536000, immutable` (set by backend) | unique, never-reused file names |
| `/uploads/avatars/*` | `private, max-age=86400` (backend) | personal: browser cache only, never a shared cache |
| `/uploads/{deposits,targets}/*` | `private, no-store` + authentication (backend, unchanged) | private financial evidence |
| `/api/*`, `/client/api/*` | `private, no-store` (backend default) | per-user / volatile data |

## Cloudflare Free: remaining dashboard steps

These cannot be done from code. Do them in the Cloudflare dashboard for the zone.

1. **Speed > Optimization > Content Optimization:** turn on **Brotli**. Leave Auto Minify off (the build already minifies; the feature is also deprecated). Do not enable Polish, Mirage or Rocket Loader (paid / can break React).
2. **Network:** enable **HTTP/3** and **Early Hints** (free).
3. **Caching > Cache Rules** (create in this order, first match wins):
   1. **Bypass cache** when URI Path starts with `/api/` **or** `/client/api/` **or** `/uploads/deposits/` **or** `/uploads/targets/`. This is the rule that keeps private and authenticated data out of the CDN.
   2. **Eligible for cache, Edge TTL = respect origin** when URI Path starts with `/assets/` or `/uploads/products/` or `/uploads/categories/` or `/uploads/payments/` or `/uploads/target-apps/`.
   3. Do **not** use "Cache Everything" on the whole zone and do not cache `/uploads/avatars/` at the edge.
4. **Caching > Configuration:** Browser Cache TTL = **Respect Existing Headers**. Keep **Always Online** off for an app with login and wallets.
5. **SSL/TLS:** mode **Full (strict)**; enable **Always Use HTTPS**.
6. After the first deploy purge the cache once (**Purge Everything**), then verify with `curl -I`:
   - `https://<domain>/assets/<file>.js` shows `cf-cache-status: HIT` on the second request and `cache-control: ...immutable`.
   - `https://<domain>/api/currencies/active` shows `cf-cache-status: DYNAMIC` (or BYPASS) and `cache-control: private, no-store`.
   - `https://<domain>/uploads/deposits/<any>` is `401` without a login and is never `HIT`.

## Server (nginx) steps

`deploy/nginx-ms-store.example.conf` is a reference. After reviewing it: copy the relevant `location` blocks into the real
site config, run `nginx -t`, then `systemctl reload nginx`. `gzip_static on;` uses the pre-built `.gz` files; Cloudflare
re-compresses to Brotli at the edge, so `brotli_static` is optional.

## Backend

New public uploads are re-encoded automatically (see `src/shared/utils/imageOptimizer.js`): WebP, longest side capped,
EXIF/GPS metadata stripped, plus 480/800 px variants. Deposit receipts and target proofs are never rewritten.
Existing images are not migrated: old files keep working unchanged.

## Remaining opportunities (not done)

- LCP is now bound by client-side rendering of the app (JS parse and execute), not by network. Pre-rendering the public
  catalogue or trimming the ~270 KB entry chunk is the next step.
- `src/assets/` still contains the original large PNG/JPEG/WebP files (unused by the build, so they are not shipped).
  They can be deleted once you are happy to rely on `src/assets/optimized/`.
- Existing uploaded images on the server can be migrated in a separate, DB-aware step.
