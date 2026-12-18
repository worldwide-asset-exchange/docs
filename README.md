# WAX Blockchain Documentation

[docs.wax.io](https://docs.wax.io/) is a static React site built with Fumadocs UI, Fumadocs Core and Vite. Markdown stays in `docs/`. The site runs on GitHub Pages without a Node server or a hosted search service.

## Local development

Use Node 24 and npm. The minimum Node version is 22.19.

```sh
npm ci
npm run dev
```

Run `npm run build` before opening a pull request. This checks TypeScript, bundles the client, renders every page and validates the output. Use `npm run preview` to serve the finished site or `npm run check` to repeat the output checks. The `docs:dev`, `docs:build` and `docs:preview` aliases also work.

To run the same browser tests as CI, build the site first, then run these commands. Playwright starts its own preview server. The playground test intercepts requests locally.

```sh
npx playwright install --only-shell chromium
npm run test:browser
```

## Writing docs

- Add a Markdown file under `docs/en/`, `docs/es/` or `docs/cn/`. Match the relative path of translations so the language picker can find them. The five existing German guides keep their `/de/` paths and use English navigation.
- Set a YAML `title` and optional `description`. Add the page to the relevant sidebar in `app/locales/<locale>/components/sidebar.ts`.
- Use `/assets/images/...` for files in `docs/public/assets/images/`. Use public paths in links. Keep the trailing slash for a directory index.
- Markdown is rendered by markdown-it and Shiki. Use fenced code blocks and `:::` containers for tips, warnings, details, info and danger messages. React components belong in `app/`.
- To move a page, leave a redirect at its original path. See [the API redirect](docs/apis.md) for an example. Include a fallback link. Redirects are excluded from search and the sitemap.

## URLs and deployment

The renderer removes the English `en/` prefix, writes `index.md` as `index.html`, and writes other pages as sibling `.html` files. This preserves GitHub Pages clean URLs and explicit HTML links, including case-sensitive filenames such as `Part1` and `README`.

Edit the source specifications in `docs/public/openapi/` to update the Chain and AtomicAssets pages at `/build/api-reference/chain/` and `/build/api-reference/atomic/`. Each endpoint opens inline and has a shareable URL such as `/build/api-reference/chain/?endpoint=get_account`. Old ReDoc bookmarks and individual endpoint URLs redirect to the matching section or endpoint. The playground sends requests directly to the selected server when the reader presses Send. Browser access depends on the provider's CORS settings.

Search downloads the selected language's compressed text on the first query and builds the Fumadocs index in the browser. Serve `search-*.bin` as binary files. The client handles gzip decompression.

`scripts/legacy-paths.txt` records the original published HTML files and their redirect destinations. Keep these entries when adding pages. For a deliberate move, update the original entry with the redirect destination. The build checks internal links, fragments, images, API coverage and search indexes. Every article must be reachable from a homepage or sidebar through internal links.

Pushing to `main` runs the Pages workflow. It publishes `dist/`, including `CNAME`, the generated sitemap, a custom 404 and local search indexes. For other static hosts, serve directory indexes and resolve extensionless paths to the matching HTML file.

The browser suite checks the old ReDoc bookmarks in `tests/legacy-api.json`. Keep those bookmarks working when updating a specification or changing a generated URL.

[Report an issue](https://github.com/worldwide-asset-exchange/docs/issues) · [Contribution guide](https://github.com/worldwide-asset-exchange/docs/wiki/2-Contribution-Guides)
