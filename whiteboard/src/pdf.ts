import { AssetRecordType, createShapeId, type Editor, type TLImageAsset, type TLImageShape, type TLShapePartial } from 'tldraw'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = worker

export async function importPdf(editor: Editor, file: File, progress: (label: string) => void) {
  const resources = new URL('./pdf/', document.baseURI).href
  const task = getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: resources + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: resources + 'standard_fonts/',
    wasmUrl: resources + 'wasm/', iccUrl: resources + 'iccs/',
  })
  const assets: TLImageAsset[] = []
  const pages: TLShapePartial<TLImageShape>[] = []
  const pdfId = crypto.randomUUID()
  const center = editor.getViewportPageBounds().center
  const existing = editor.getCurrentPageBounds()
  let y = existing ? existing.maxY + 32 : center.y
  try {
    const pdf = await task.promise
    for (let n = 1; n <= pdf.numPages; n++) {
      progress('Preparing page ' + n + ' of ' + pdf.numPages)
      const page = await pdf.getPage(n)
      const { width: w, height: h } = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(2, 2800 / Math.max(w, h)) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('Page rendering failed')), 'image/png'))
      const name = file.name + ' · ' + n
      const asset: TLImageAsset = {
        id: AssetRecordType.createId(), typeName: 'asset', type: 'image', meta: {},
        props: { name, src: null, w: canvas.width, h: canvas.height, mimeType: 'image/png', isAnimated: false },
      }
      // Upload to the board's IndexedDB asset store before referencing the page.
      const upload = await editor.uploadAsset(asset, new File([blob], name + '.png', { type: 'image/png' }))
      asset.props.src = upload.src
      assets.push(asset)
      if (n === 1 && !existing) y -= h / 2
      pages.push({
        id: createShapeId(), type: 'image', x: center.x - w / 2, y, isLocked: true,
        props: { assetId: asset.id, w, h }, meta: { pdfId, pdfPage: n, pdfName: file.name },
      })
      y += h + 32
      canvas.width = 0
      page.cleanup()
    }
    editor.markHistoryStoppingPoint('import PDF')
    editor.run(() => {
      editor.createAssets(assets)
      editor.createShapes(pages)
      editor.sendToBack(pages.map(p => p.id))
    }, { ignoreShapeLock: true })
    editor.setCurrentTool('draw')
    const bounds = editor.getShapePageBounds(pages[0].id)
    if (bounds) editor.zoomToBounds(bounds, { inset: 60 })
  } finally {
    await task.destroy()
  }
}
