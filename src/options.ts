declare let __FAVICONS_OPTIONS__: ReturnType<Options["toJSON"]>

export default class Options {
  static instance: Options | null = null

  constructor(
    public overrides: Record<string, string>,
    public cacheDb: string,
    public assetsDir: string,
    public assetsUrl: string,
    public site: string | null,
    public dev: boolean,
    public faviconIndex: ReadonlyMap<string, string> | null = null,
  ) {}

  getOverride(hostname: string) {
    return Object.hasOwn(this.overrides, hostname)
      ? this.overrides[hostname]
      : undefined
  }

  toJSON() {
    return {
      overrides: this.overrides,
      cacheDb: this.cacheDb,
      assetsDir: this.assetsDir,
      assetsUrl: this.assetsUrl,
      site: this.site,
      dev: this.dev,
      faviconIndex: this.faviconIndex ? [...this.faviconIndex] : null,
    }
  }

  static setup(config: AstroConfig, options: IntegrationOptions, dev: boolean) {
    let assetsDir = path.posix.join(config.build.assets, "_favicons")
    Options.instance = new Options(
      options.overrides ?? {},
      path.join(fileURLToPath(config.cacheDir), "_favicons.sqlite3"),
      assetsDir,
      path.posix.join(config.base, assetsDir),
      URL.parse(config.site ?? "")?.hostname ?? null,
      dev,
    )
    return Options.instance
  }

  static unwrap() {
    if (!Options.instance && typeof __FAVICONS_OPTIONS__ !== "undefined") {
      let {overrides, cacheDb, assetsDir, assetsUrl, site, dev, faviconIndex} =
        __FAVICONS_OPTIONS__
      Options.instance = new Options(
        overrides,
        cacheDb,
        assetsDir,
        assetsUrl,
        site,
        dev,
        faviconIndex ? new Map(faviconIndex) : null,
      )
    }
    if (!Options.instance) {
      throw new Error("Options not setup")
    }
    return Options.instance
  }
}

import * as path from "node:path"
import {fileURLToPath} from "node:url"

import type {AstroConfig} from "astro"

import type {IntegrationOptions} from "."
