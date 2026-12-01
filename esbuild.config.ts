await build({
  entryPoints: ["src/index.ts"],
  outdir: "dist",
  splitting: true,
  bundle: true,
  minify: true,
  sourcemap: true,
  sourcesContent: false,
  format: "esm",
  platform: "node",
  packages: "external",
  target: "esnext",
})

import {build} from "esbuild"
