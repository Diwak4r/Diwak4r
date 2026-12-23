# portfolio-site

Personal site of Diwakar. A push to `main` publishes it to GitHub Pages. `README.md` is also his GitHub profile.
Run `git status` first. Stage only the files that you changed.

## Layout
- Root: static HTML, CSS, JavaScript. `fonts/`: hosted font.
- `portfolio-os/`: DiwakarOS (Next.js, static export). Its profile text is in `lib/content.ts`.
- `worker/`: Cloudflare Worker for contact, newsletter, and visit counts. It deploys separately.

## Commands
- Preview: `node scripts/preview.mjs 4310` (never caches)
- After any page edit: `npm run seo` (CSP, prefetch, asset versions, sitemap, feed, `llms.txt`)
- After a CSS or JS edit: change `ASSET_VERSION` in `scripts/gen-head.mjs` first
- Tests: `npm run verify:all`. DiwakarOS: `npm run build`, then `npm test`, in `portfolio-os/`
- Run the DiwakarOS `test:contact` and `test:consent` one at a time. They share a port.

## Add a blog post
1. Add it to `data/posts.json`. Credit and link each source.
2. Run `npm run gen:blogs`. After an edit, use `npm run gen:blogs -- --force <slug>`.
3. Add a row to `blog/index.html`, the two latest posts to `index.html`, and an entry to `portfolio-os/lib/content.ts`.
4. Change the post count in `scripts/test-automation.mjs`. Run `npm run seo`.

## Add a project
`projects/index.html` (card and filter counts), `js/script.*.js` (search), `portfolio-os/lib/content.ts`, `README.md`.
Images: 1200 x 570 WebP in `images/builds/` and `portfolio-os/public/images/builds/`.

## Profile text
Keep the role the same in `index.html`, `about/`, `README.md`, `scripts/gen-seo-files.mjs`, and in
`portfolio-os/`: `lib/content.ts`, `app/layout.tsx`, `components/apps/WhatsAppApp.tsx`.

## Publish
1. Push `main`. GitHub runs the tests, then publishes the site.
2. For DiwakarOS: `gh workflow run deploy.yml -R Diwak4r/diwakaros --ref main`
3. Check the live URLs.

## Style
Clean and fast. No emojis, no hover jumps, no fade-in on content. There is no Models page: do not add it again.
