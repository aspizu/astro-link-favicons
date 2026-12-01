export default defineConfig({
  site: "https://example.com",
  integrations: [integration()],
  markdown: {
    processor: unified({rehypePlugins: [rehypePlugin]}),
  },
})

import {unified} from "@astrojs/markdown-remark"
import {integration, rehypePlugin} from "astro-link-favicons"
import {defineConfig} from "astro/config"
