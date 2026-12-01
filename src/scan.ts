let sourceGlob = "**/*.{md,mdx,html,astro,MD,MDX,HTML,ASTRO}"
let httpLink = /\bhttps?:\/\/(?:\[[\da-f:.]+\]|[^\s<>"'`(){}[\]])+/gi

function _scanHostnames(source: string, hostnames = new Set<string>()) {
  for (let [link] of source.matchAll(httpLink)) {
    let hostname = getHttpHostname(link)
    if (hostname) {
      hostnames.add(hostname)
    }
  }
  return hostnames
}

export async function findProjectHostnames(srcDir: URL) {
  let directory = fileURLToPath(srcDir)
  let hostnames = new Set<string>()
  for await (let file of fs.glob(sourceGlob, {cwd: directory})) {
    let source: string
    try {
      source = await fs.readFile(path.join(directory, file), "utf8")
    } catch (error) {
      let code = error instanceof Error && "code" in error ? error.code : null
      if (code === "ENOENT" || code === "EISDIR") continue
      throw error
    }
    _scanHostnames(source, hostnames)
  }
  return hostnames
}

export function watchSourceLinks(
  srcDir: URL,
  refetchFavicon: (hostname: string) => Promise<void>,
): NonNullable<ViteUserConfig["plugins"]>[number] {
  let directory = fileURLToPath(srcDir)
  return {
    name: "astro-link-favicons:watch-source-links",
    async hotUpdate({file, type, read}) {
      if (type === "delete" || this.environment.name !== "client") return
      let relative = path.relative(directory, file)
      if (path.isAbsolute(relative) || !path.matchesGlob(relative, sourceGlob)) return
      let source = await read()
      for (let hostname of _scanHostnames(source)) {
        await refetchFavicon(hostname)
      }
    },
  }
}

import * as fs from "node:fs/promises"
import * as path from "node:path"
import {fileURLToPath} from "node:url"

import type {ViteUserConfig} from "astro"

import {getHttpHostname} from "./utils"
