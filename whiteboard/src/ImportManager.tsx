import { useState } from 'react'
import { track, type Editor, type TLShapeId } from 'tldraw'
import { FileText, Image, Trash2 } from 'lucide-react'
import { pdfPages } from './files'

type Import = { name: string; ids: TLShapeId[]; pdf: boolean }

function getImports(editor: Editor) {
  const imports: Import[] = []
  const documents = new Map<string, Import>()
  let previous = 0
  let legacy: Import | undefined
  for (const page of pdfPages(editor)) {
    const { pdfName, pdfId, pdfPage } = page.meta
    const name = String(pdfName || 'PDF')
    // Older imports lack IDs. Only join consecutive pages in the original vertical stack.
    const number = Number(pdfPage)
    const group = typeof pdfId === 'string' ? documents.get(pdfId)
      : legacy?.name === name && number === previous + 1 ? legacy : undefined
    const item = group ?? { name, ids: [], pdf: true }
    if (!group) imports.push(item)
    item.ids.push(page.id)
    if (typeof pdfId === 'string') documents.set(pdfId, item)
    legacy = typeof pdfId === 'string' ? undefined : item
    previous = number
  }
  for (const shape of editor.getCurrentPageShapes()) {
    if (shape.type === 'pdf') imports.push({ name: 'PDF placeholder', ids: [shape.id], pdf: true })
    if (shape.type !== 'image' || typeof shape.meta.pdfPage === 'number') continue
    const asset = shape.props.assetId && editor.getAsset(shape.props.assetId)
    const name = asset?.type === 'image' ? asset.props.name : 'Image'
    imports.push({ name, ids: [shape.id], pdf: false })
  }
  return imports
}

export const ImportManager = track(function ImportManager({ editor, target, close }: {
  editor: Editor; target?: string; close: () => void
}) {
  const [choice, choose] = useState(target)
  const imports = getImports(editor)
  const item = imports.find(file => file.ids.some(id => id === choice))
  const pageId = item?.ids.find(id => id === choice)
  function remove(ids: TLShapeId[]) {
    if (editor.getInstanceState().isReadonly) return
    editor.markHistoryStoppingPoint('delete imported media')
    editor.run(() => editor.deleteShapes(ids), { ignoreShapeLock: true })
    close()
    editor.focus()
  }
  if (item && pageId) {
    const multiple = item.ids.length > 1
    return <>
      <h2>Delete {item.pdf ? 'PDF' : 'image'}?</h2>
      <p className="import-name">{item.name}</p>
      <p>Only the imported content will be removed from this canvas. Your annotations and original file will stay intact.</p>
      <div className="delete-actions">
        <button onClick={close}>Cancel</button>
        {multiple && <button onClick={() => remove([pageId])}>
          Delete page {String(editor.getShape(pageId)?.meta.pdfPage)}
        </button>}
        <button className="danger" onClick={() => remove(item.ids)}>
          {multiple ? 'Delete all ' + item.ids.length + ' pages' : item.pdf ? 'Delete PDF' : 'Delete image'}
        </button>
      </div>
    </>
  }
  return <>
    <h2>Imported files</h2>
    <p className="autosave">Select a file to locate it on this canvas.</p>
    {!imports.length && <p>This canvas has no imported PDFs or images.</p>}
    {imports.map(({ ids, name, pdf }, index) => {
      const first = ids[0]
      return <div className="import-row" key={first}>
        <button className="locate" onClick={() => {
          const bounds = editor.getShapePageBounds(first)
          if (bounds) editor.zoomToBounds(bounds, { inset: 80 })
          close()
        }}>
          {pdf ? <FileText /> : <Image />}
          <span>{name}<small>Import {index + 1}{pdf && ' · ' + ids.length + (ids.length === 1 ? ' page' : ' pages')}</small></span>
        </button>
        <button title={'Delete ' + name} onClick={() => choose(first)}><Trash2 /></button>
      </div>
    })}
  </>
})
