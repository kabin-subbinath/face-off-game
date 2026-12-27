export function hasWebGL(canvas: HTMLCanvasElement, antialias: boolean) {
  try {
    return !!canvas.getContext('webgl2', { alpha: true, antialias, powerPreference: 'high-performance' })
  } catch {
    return false
  }
}

// Origin at the top left, matching the DOM touch zones.
export function viewport(width: number, height: number, index: number, split: boolean) {
  if (!split) return { x: 0, top: 0, w: width, h: height }
  if (width / height <= 0.85) {
    const topHeight = Math.ceil(height / 2)
    return { x: 0, top: index ? topHeight : 0, w: width, h: index ? height - topHeight : topHeight }
  }
  const leftWidth = Math.floor(width / 2)
  return { x: index ? leftWidth : 0, top: 0, w: index ? width - leftWidth : leftWidth, h: height }
}