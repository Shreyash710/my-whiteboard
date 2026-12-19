import { parseTldrawJsonFile, serializeTldrawJson, type Editor } from 'tldraw'

export function pdfPages(editor: Editor) {
  return editor.getCurrentPageShapes()
    .filter(s => s.type === 'image' && typeof s.meta.pdfPage === 'number')
    .sort((a, b) => a.y - b.y || a.x - b.x)
}

export function readBoard(editor: Editor, json: string) {
  const result = parseTldrawJsonFile({ json, schema: editor.store.schema })
  if (!result.ok) throw new Error('Choose a valid .tldr file. For .board files, use the legacy app.')
  return result.value.getStoreSnapshot()
}

declare global {
  interface Window { boardFiles?: { save(name: string, bytes: ArrayBuffer): Promise<void> } }
}

async function download(blob: Blob, name: string) {
  if (window.boardFiles) return window.boardFiles.save(name, await blob.arrayBuffer())
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function exportBoard(editor: Editor, title: string, format: 'pdf' | 'png' | 'svg' | 'tldr') {
  const name = (title.trim().replace(/[^\p{L}\p{N} ._-]/gu, '_') || 'Board') + '.' + format
  if (format === 'tldr') {
    const json = await serializeTldrawJson(editor)
    const { records } = JSON.parse(json)
    if (records.some((r: {typeName: string, type: string, props: {src: string}}) =>
      r.typeName === 'asset' && r.type !== 'bookmark' && !r.props.src?.startsWith('data:'))) {
      throw new Error('Some media could not be saved. Check for missing images or videos.')
    }
    return download(new Blob([json], { type: 'application/json' }), name)
  }
  const shapes = editor.getCurrentPageShapes()
  const bounds = editor.getCurrentPageBounds()
  if (!bounds) throw new Error('Add something to the canvas before exporting.')
  const ratio = Math.min(2, 8192 / Math.max(bounds.w + 64, bounds.h + 64))
  if (format !== 'pdf') {
    const { blob } = await editor.toImage(shapes, { format, background: true, pixelRatio: ratio })
    return download(blob, name)
  }
  const { PDFDocument } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  const pages = pdfPages(editor).map(s => editor.getShapePageBounds(s)!)
  for (const area of pages.length ? pages : [bounds.clone().expandBy(24)]) {
    const visible = shapes.filter(s => editor.getShapePageBounds(s)?.collides(area))
    const { blob } = await editor.toImage(visible, {
      format: 'png', background: true, padding: 0, bounds: area,
      pixelRatio: Math.min(2, 8192 / Math.max(area.w, area.h)),
    })
    const image = await pdf.embedPng(await blob.arrayBuffer())
    pdf.addPage([area.w, area.h]).drawImage(image, { width: area.w, height: area.h })
  }
  return download(new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' }), name)
}
