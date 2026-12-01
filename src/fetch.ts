let HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
}
let FETCH_TIMEOUT = 5_000
let MAX_FAVICON_AREA = 64 * 64

interface FaviconResult {
  status: number
  favicon: {filename: string; data: Uint8Array} | null
}

async function _safeFetch(url: string) {
  let res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  }).catch(() => null)
  let finalUrl = res?.url || url
  if (res?.ok) {
    return {status: res.status, response: res, finalUrl}
  }

  await res?.body?.cancel().catch(() => {})
  return {status: res?.status ?? -1, response: null, finalUrl}
}

async function _fetchFaviconFile(url: string): Promise<FaviconResult> {
  let {status, response} = await _safeFetch(url)
  if (!response) {
    return {status, favicon: null}
  }

  let contentType = response.headers
    .get("Content-Type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase()
  let ext = EXTENSIONS.entries().find(([, types]) =>
    types.includes(contentType ?? ""),
  )?.[0]
  if (!ext) {
    await response.body?.cancel().catch(() => {})
    return {status: 415, favicon: null}
  }
  let data = await response.bytes().catch(() => null)
  if (!data) {
    return {status: -1, favicon: null}
  }
  if (data.byteLength === 0) {
    return {status: 422, favicon: null}
  }
  let hash = crypto.hash("sha256", data, "base64url").slice(0, 10)
  return {status: 200, favicon: {filename: `${hash}${ext}`, data}}
}

interface FaviconLink {
  href: string
  area: number
}

function _parseFaviconArea(sizes?: string) {
  let match = sizes?.trim().match(/^(\d+)x(\d+)$/i)
  return match ? Number(match[1]) * Number(match[2]) : 0
}

function _pickLargestFavicon(links: FaviconLink[]) {
  let best: FaviconLink | null = null
  for (let link of links) {
    if (link.area <= MAX_FAVICON_AREA && link.area > (best?.area ?? -1)) {
      best = link
    }
  }
  return best
}

function _findFaviconLink(html: string, documentUrl: string) {
  let $ = cheerio.load(html)
  let baseHref = $("base[href]").first().attr("href")
  let base = baseHref ? URL.parse(baseHref, documentUrl) : null
  let iconBase =
    base && base.protocol !== "data:" && base.protocol !== "javascript:"
      ? base.href
      : documentUrl
  let tags = $("html > head, html > body").children('link[rel~="icon" i][href]').get()
  let svgTags: FaviconLink[] = []
  let nonSvgTags: FaviconLink[] = []
  for (let tag of tags) {
    let {href, type, sizes} = tag.attribs
    if (!href?.trim()) continue
    let icon = URL.parse(href, iconBase)
    if (!icon || !(icon.protocol === "http:" || icon.protocol === "https:")) continue
    let link = {href: icon.href, area: _parseFaviconArea(sizes)}
    let isTypeSvg = ["image/svg+xml", "image/svg"].includes(type?.trim())
    let isExtSvg = /\.svg$/i.test(icon.pathname)
    if (isTypeSvg || isExtSvg) {
      svgTags.push(link)
    } else {
      nonSvgTags.push(link)
    }
  }
  return (_pickLargestFavicon(svgTags) ?? _pickLargestFavicon(nonSvgTags))?.href
}

export async function fetchFavicon(
  hostname: string,
  override?: string,
): Promise<FaviconResult> {
  if (override) {
    return _fetchFaviconFile(override)
  }

  let {response, finalUrl} = await _safeFetch(`https://${hostname}/`)
  let fallbackUrl = new URL("/favicon.ico", finalUrl).href
  let html = await response?.text().catch(() => null)
  let declaredUrl = html ? _findFaviconLink(html, finalUrl) : undefined
  if (declaredUrl && declaredUrl !== fallbackUrl) {
    let result = await _fetchFaviconFile(declaredUrl)
    if (result.favicon) {
      return result
    }
  }
  return _fetchFaviconFile(fallbackUrl)
}

export let EXTENSIONS = new Map([
  [".svg", ["image/svg+xml", "image/svg"]],
  [".avif", ["image/avif"]],
  [".png", ["image/png"]],
  [".gif", ["image/gif"]],
  [".jpeg", ["image/jpeg"]],
  [".jpg", ["image/jpeg", "image/jpg"]],
  [".webp", ["image/webp"]],
  [".ico", ["image/vnd.microsoft.icon", "image/x-icon", "image/ico"]],
])

import * as crypto from "node:crypto"

import * as cheerio from "cheerio"
