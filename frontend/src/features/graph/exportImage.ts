import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/react'
import { toPng, toSvg } from 'html-to-image'

function download(url: string, filename: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
}

export function downloadJson(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  download(url, filename)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Renders the whole graph (not just the visible viewport) to PNG or SVG. */
export async function exportGraphImage(nodes: Node[], format: 'png' | 'svg', filename: string) {
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport')
  if (!viewport || nodes.length === 0) throw new Error('Nothing to export.')
  const width = 2048, height = 1280
  const bounds = getNodesBounds(nodes)
  const vp = getViewportForBounds(bounds, width, height, 0.05, 2, 0.1)
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().split(/\s+/).join(', ')
  const options = {
    backgroundColor: `rgb(${bg})`, width, height,
    style: { width: `${width}px`, height: `${height}px`, transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` },
  }
  const url = format === 'png' ? await toPng(viewport, options) : await toSvg(viewport, options)
  download(url, filename)
}
