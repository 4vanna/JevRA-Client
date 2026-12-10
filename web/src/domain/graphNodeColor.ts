// The app and the standalone iframe load the same local palette stylesheet.
export function graphNodeColor(type: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--graph-node-${type}`).trim()
}
