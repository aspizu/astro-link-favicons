# astro-link-favicons

Display favicons beside external links in Astro Markdown pages.

![Python favicons beside links to the beginner’s guide, pathlib, and Counter](./example/screenshot.png)

## Usage

Use Astro 7 with Node.js 24 or later. Install the package and the Markdown
processor in your Astro project.

```sh
pnpm add astro-link-favicons @astrojs/markdown-remark
```

Register the Astro integration and rehype plugin in `astro.config.ts`. Set `site` to
your site's URL to skip absolute links to your own hostname.

```ts
import {unified} from "@astrojs/markdown-remark"
import {integration, rehypePlugin} from "astro-link-favicons"
import {defineConfig} from "astro/config"

export default defineConfig({
  site: "https://example.com",
  integrations: [integration()],
  markdown: {
    processor: unified({rehypePlugins: [rehypePlugin]}),
  },
})
```

Add this rule to your global stylesheet to display the icon before the link text.

```css
a[style*="--favicon:"]:where(:not(:has(img)))::before {
  content: "\2060";
  padding-inline-start: 1em;
  margin-inline-end: 0.25em;
  background: var(--favicon) center / contain no-repeat;
}
```

If an SVG favicon uses `prefers-color-scheme`, add `color-scheme: dark;` to
the `::before` rule to display its dark theme, or `color-scheme: light;` for
its light theme. SVGs with fixed colors keep their original appearance.
Some Safari versions follow the system theme even with this override.
See [WebKit issue 316640](https://bugs.webkit.org/show_bug.cgi?id=316640).

Write links as usual in Markdown.

```md
Read the [Python beginner's guide](https://www.python.org/about/gettingstarted/).
```

The integration scans `.md`, `.mdx`, `.html`, and `.astro` files in Astro's
`srcDir` for HTTP(S) URLs when you start the dev server or build. It also scans
changed source files in development. Links generated at render time do not
trigger downloads.

See the [example site](./example) for a working configuration and Markdown page.

## Override a favicon

Choose a favicon for a specific site. Give each subdomain its own entry.

```ts
integrations: [
  integration({
    overrides: {
      "github.com": "https://github.githubassets.com/favicons/favicon-dark.svg",
    },
  }),
]
```

## Look up a favicon

Call `getFavicon(hostname)` in Astro frontmatter to look up a cached favicon.
Pass a bare hostname such as `www.python.org`. The function returns an image
URL, or `null` if no icon is cached or the hostname matches `site`.

```astro
---
import {getFavicon} from "astro-link-favicons"

const href = "https://www.python.org/"
const icon = getFavicon(new URL(href).hostname)
---

<a href={href}>{icon && <img src={icon} width="16" height="16" alt="" />} Python</a>
```

## Refresh or remove cached favicons

Favicons and `404` results are cached for 30 days in `_favicons.sqlite3` under
Astro's `cacheDir`. Changing a hostname's override makes the next scan fetch
its icon again.

To refresh one hostname early, stop Astro and delete its row with the `sqlite3`
CLI. Run this from your project root, adjusting the path if you changed
`cacheDir`:

```sh
sqlite3 node_modules/.astro/_favicons.sqlite3 \
  "DELETE FROM favicons WHERE hostname = 'www.python.org';"
```

To clear the whole cache instead, stop Astro and remove the database and its
sidecar files:

```sh
rm -f node_modules/.astro/_favicons.sqlite3 \
  node_modules/.astro/_favicons.sqlite3-wal \
  node_modules/.astro/_favicons.sqlite3-shm
```

Restart the dev server or rebuild to fetch icons again.

## Upgrading to v2

Import `integration`, `rehypePlugin`, and `getFavicon` by name from
`astro-link-favicons`. The default export and the `astro-integration` and
`rehype-plugin` subpaths are gone. For absolute HTTP(S) URLs, replace
`await getFaviconUrl(url)` with `getFavicon(new URL(url).hostname)`.

The old `node_modules/.astro/astro-link-favicons/` cache is no longer used and
can be deleted.
