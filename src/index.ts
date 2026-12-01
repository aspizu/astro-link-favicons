async function _onConfigSetup(
  {config, command, updateConfig}: HookParameters<"astro:config:setup">,
  opts: IntegrationOptions,
) {
  let options = Options.setup(config, opts, command === "dev")
  let db = cache.open()
  try {
    cache.init(db)
    if (command === "build" || command === "dev") {
      for (let hostname of await findProjectHostnames(config.srcDir)) {
        await _refetchFavicon(hostname)
      }
    }
    if (command === "build") {
      updateConfig({
        vite: {
          ssr: {noExternal: ["astro-link-favicons"]},
          define: {
            __FAVICONS_OPTIONS__: {
              ...options.toJSON(),
              faviconIndex: cache.getIndex(db),
            },
          },
        },
      })
    } else if (command === "dev") {
      updateConfig({
        vite: {
          ssr: {external: ["astro-link-favicons"]},
          define: {__FAVICONS_OPTIONS__: options.toJSON()},
          plugins: [watchSourceLinks(config.srcDir, _refetchFavicon)],
        },
      })
    }
  } finally {
    db.close()
  }
}

async function _onBuildDone({dir}: HookParameters<"astro:build:done">) {
  let db = cache.open()
  try {
    let options = Options.unwrap()
    let out = path.join(fileURLToPath(dir), options.assetsDir)
    await fs.mkdir(out, {recursive: true})
    let stmt = db.prepare("SELECT filename, data FROM favicons")
    let schema = z.object({
      filename: z.string().nullable(),
      data: z.instanceof(Uint8Array).nullable(),
    })
    for (let row of stmt.iterate()) {
      let {filename, data} = schema.parse(row)
      if (!filename || !data) continue
      await fs.writeFile(path.join(out, filename), data)
    }
  } finally {
    db.close()
  }
}

function _parseFaviconRequest(req: IncomingMessage): string | null {
  if (req.method !== "GET" && req.method !== "HEAD") return null
  let filename = safeDecodeURIComponent((req.url ?? "").slice(1).split("?", 1)[0])
  return filename && !filename.includes("/") ? filename : null
}

function _serveFavicon(req: IncomingMessage, res: ServerResponse, next: () => void) {
  let filename = _parseFaviconRequest(req)
  if (filename === null) {
    return next()
  }

  let db = cache.open()
  try {
    let row = db
      .prepare("SELECT data FROM favicons WHERE filename = ? AND data IS NOT NULL")
      .get(filename)
    if (!row) {
      return next()
    }
    let {data} = z.object({data: z.instanceof(Uint8Array)}).parse(row)
    let type = EXTENSIONS.get(path.extname(filename).toLowerCase())?.at(0)
    res.writeHead(200, {
      "Content-Type": type ?? "application/octet-stream",
      "Content-Length": data.byteLength,
    })
    res.end(data)
  } finally {
    db.close()
  }
}

function _onServerSetup({server}: HookParameters<"astro:server:setup">) {
  let mount = path.posix.join("/", Options.unwrap().assetsDir)
  server.middlewares.use(mount, _serveFavicon)
}

let CACHE_MAX_AGE = 30 * 24 * 60 * 60 * 1000
async function _refetchFavicon(hostname: string) {
  let options = Options.unwrap()
  if (hostname === options.site) return
  let db = cache.open()
  try {
    let overrideUrl = options.getOverride(hostname) ?? null
    let cutoff = new Date(Date.now() - CACHE_MAX_AGE).toISOString()
    let fresh = db
      .prepare(`
        SELECT 1 FROM favicons
        WHERE hostname = ? AND override_url IS ? AND fetched_at > ?
      `)
      .get(hostname, overrideUrl, cutoff)
    if (fresh) return
    db.prepare("DELETE FROM favicons WHERE hostname = ? AND override_url IS NOT ?").run(
      hostname,
      overrideUrl,
    )
    let {status, favicon} = await fetchFavicon(hostname, overrideUrl ?? undefined)
    if (status !== 200 && status !== 404) return
    db.prepare(`
      INSERT INTO favicons (hostname, override_url, filename, data, fetched_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(hostname) DO UPDATE SET
        override_url = excluded.override_url,
        filename = COALESCE(excluded.filename, favicons.filename),
        data = COALESCE(excluded.data, favicons.data),
        fetched_at = excluded.fetched_at
    `).run(
      hostname,
      overrideUrl,
      favicon?.filename ?? null,
      favicon?.data ?? null,
      new Date().toISOString(),
    )
  } finally {
    db.close()
  }
}

export interface IntegrationOptions {
  /** Map bare hostnames to absolute HTTP(S) favicon image URLs. */
  overrides?: Record<string, string>
}

export function integration(opts: IntegrationOptions = {}): AstroIntegration {
  return {
    name: "astro-link-favicons",
    hooks: {
      "astro:config:setup": (context) => _onConfigSetup(context, opts),
      "astro:build:done": _onBuildDone,
      "astro:server:setup": _onServerSetup,
    },
  }
}

export function getFavicon(hostname: string) {
  let options = Options.unwrap()
  if (hostname === options.site) return null
  if (!options.dev && options.faviconIndex) {
    let filename = options.faviconIndex.get(hostname)
    if (!filename) return null
    return path.posix.join(options.assetsUrl, filename)
  }
  let db = cache.open()
  try {
    let filename = cache.getFilename(db, hostname)
    if (!filename) return null
    return path.posix.join(options.assetsUrl, filename)
  } finally {
    db.close()
  }
}

export let rehypePlugin: unified.Plugin<[], hast.Root> = () => rehypePluginTransform

import * as fs from "fs/promises"
import type {IncomingMessage, ServerResponse} from "node:http"
import * as path from "node:path"
import {fileURLToPath} from "url"

import type {AstroIntegration, HookParameters} from "astro"
import type * as hast from "hast"
import type * as unified from "unified"
import {z} from "zod"

import * as cache from "./cache"
import {EXTENSIONS, fetchFavicon} from "./fetch"
import {rehypePluginTransform} from "./markdown"
import Options from "./options"
import {findProjectHostnames, watchSourceLinks} from "./scan"
import {safeDecodeURIComponent} from "./utils"
