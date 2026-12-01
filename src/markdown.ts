export function rehypePluginTransform(tree: hast.Root) {
  visit(tree, "element", (node) => {
    if (node.tagName !== "a") return
    if (!node.properties.href) return
    let hostname = getHttpHostname(node.properties.href)
    if (!hostname) return
    let favicon = getFavicon(hostname)
    if (!favicon) return
    let style = node.properties.style
    node.properties.style = `${style ? `${style}; ` : ""}--favicon: url("${favicon}")`
  })
}

import type * as hast from "hast"
import {visit} from "unist-util-visit"

import {getFavicon} from "."
import {getHttpHostname} from "./utils"
