export function getHttpHostname(link: string): string | null {
  let url = URL.parse(link)
  if (!url || !(url.protocol === "http:" || url.protocol === "https:")) return null
  return url.hostname
}

export function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value)
  } catch (error) {
    if (error instanceof URIError) return null
    throw error
  }
}
