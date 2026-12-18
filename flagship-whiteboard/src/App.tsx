import { useEffect, useRef, useState } from 'react'
import { Tldraw, track, type Editor } from 'tldraw'
import { getAssetUrlsByImport } from '@tldraw/assets/imports.vite'
import { ArrowDownToLine, ChevronLeft, ChevronRight, FilePlus2, FolderOpen, Keyboard, PanelsTopLeft, Plus, Presentation, X } from 'lucide-react'
import { exportBoard, pdfPages, readBoard } from './files'
import { OldPdfShape } from './OldPdf'
import 'tldraw/tldraw.css'
import './App.css'

const assets = getAssetUrlsByImport(url => new URL(url, document.baseURI).href)
const shapeUtils = [OldPdfShape]
const key = 'flagship.library.v1'
type Board = { id: string; name: string; opened: number }
const original = { id: 'my-flagship-whiteboard', name: 'My whiteboard', opened: Date.now() }
function library(): Board[] {
  try {
    const data = localStorage.getItem(key)
    const list = data && JSON.parse(data)
    if (Array.isArray(list) && list.length && list.every(b =>
      typeof b?.id === 'string' && typeof b.name === 'string' && Number.isFinite(b.opened)
    )) return list
  } catch (error) {
    console.warn('Cannot read the recent board list', error)
  }
  return [original]
}

const PageNav = track(function PageNav({ editor }: { editor: Editor }) {
  const pages = pdfPages(editor)
  if (!pages.length) return null
  const y = editor.getViewportPageBounds().center.y
  const distance = (i: number) => Math.abs(editor.getShapePageBounds(pages[i])!.center.y - y)
  const i = pages.reduce((best, _, j) => distance(j) < distance(best) ? j : best, 0)
  function go(j: number) {
    editor.zoomToBounds(editor.getShapePageBounds(pages[j])!, { inset: 60 })
  }
  return <nav className="pages" aria-label="PDF pages">
    <button title="Previous PDF page" disabled={!i} onClick={() => go(i - 1)}><ChevronLeft /></button>
    <select aria-label="PDF page" value={i} onChange={e => go(Number(e.target.value))}>
      {pages.map((page, j) => <option key={page.id} value={j}>{String(page.meta.pdfName)} · {String(page.meta.pdfPage)}</option>)}
    </select>
    <button title="Next PDF page" disabled={i === pages.length - 1} onClick={() => go(i + 1)}><ChevronRight /></button>
  </nav>
})

export default function App() {
  const [boards, setBoards] = useState(library)
  const board = boards[0]
  const [editor, setEditor] = useState<Editor>()
  const [panel, setPanel] = useState<'boards' | 'export' | 'keys' | null>(null)
  const [present, setPresent] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const pdf = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const pending = useRef<ReturnType<typeof readBoard> | null>(null)

  function update(next: Board[]) {
    localStorage.setItem(key, JSON.stringify(next))
    setBoards(next)
  }
  function open(item?: Board, snapshot?: ReturnType<typeof readBoard>, name = 'Untitled board') {
    try {
      const next = { id: item?.id ?? crypto.randomUUID(), name: item?.name ?? name, opened: Date.now() }
      // Flush the local sync client before unmounting this board.
      window.dispatchEvent(new Event('pagehide'))
      update([next, ...boards.filter(b => b.id !== next.id)])
      pending.current = snapshot ?? null
      if (next.id !== board.id) setEditor(undefined)
      setPanel(null)
    } catch {
      setError('Could not update your local board list. Check storage space and export a backup.')
    }
  }

  async function run(action: () => Promise<void>) {
    setPanel(null)
    setBusy('Working…')
    setError('')
    try { await action() }
    catch (err) { setError(err instanceof Error ? err.message : 'Operation failed. Please try again.') }
    finally { setBusy('') }
  }

  useEffect(() => {
    if (!editor) return
    editor.updateInstanceState({ isReadonly: present })
    if (present) editor.setCurrentTool('hand')
    else editor.setCurrentTool('select')
  }, [editor, present])

  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setPresent(false)
        setPanel(null)
      }
      if (busy || !editor || e.target instanceof HTMLInputElement || editor.getEditingShapeId()) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void run(() => exportBoard(editor, board.name, 'tldr'))
      }
      if (e.key === 'F5') {
        e.preventDefault()
        setPresent(p => !p)
      }
    }
    window.addEventListener('keydown', shortcuts, true)
    return () => window.removeEventListener('keydown', shortcuts, true)
  }, [editor, board.name, busy])

  return <main>
    {!present && <header>
      <button className="brand" onClick={() => setPanel('boards')} title="Recent boards"><PanelsTopLeft /> Boards</button>
      <input aria-label="Board name" value={board.name} maxLength={80}
        onChange={e => {
          try { update([{ ...board, name: e.target.value }, ...boards.slice(1)]) }
          catch { setError('Could not save the board name.') }
        }} />
      <span className="autosave">Local autosave</span>
      <button disabled={!editor} onClick={() => pdf.current?.click()}><FilePlus2 /> Import PDF</button>
      <button disabled={!editor} onClick={() => setPanel('export')}><ArrowDownToLine /> Export</button>
      <button title="Shortcuts" onClick={() => setPanel('keys')}><Keyboard /></button>
      <button title="Present (F5)" disabled={!editor} onClick={() => setPresent(true)}><Presentation /></button>
    </header>}
    <section className="canvas" inert={!!panel || !!busy}>
      <Tldraw key={board.id} persistenceKey={board.id} shapeUtils={shapeUtils}
        assetUrls={assets} licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY} hideUi={present}
        onMount={ed => {
          if (pending.current) {
            ed.loadSnapshot(pending.current)
            pending.current = null
            ed.clearHistory()
            ed.zoomToFit()
          }
          setEditor(ed)
        }} />
      {editor && <PageNav editor={editor} />}
    </section>
    {present && <button className="exit" onClick={() => setPresent(false)}><X /> Exit</button>}
    <input hidden ref={pdf} type="file" accept="application/pdf" aria-label="Import PDF file"
      onChange={e => {
        const chosen = e.target.files?.[0]
        e.target.value = ''
        if (chosen && editor) void run(async () => {
          const { importPdf } = await import('./pdf')
          await importPdf(editor, chosen, setBusy)
        })
      }} />
    <input hidden ref={file} type="file" accept=".tldr" aria-label="Open backup"
      onChange={e => {
        const chosen = e.target.files?.[0]
        e.target.value = ''
        if (chosen && editor) void run(async () =>
          open(undefined, readBoard(editor, await chosen.text()), chosen.name.replace(/\.tldr$/i, '')))
      }} />
    {panel && <div className="shade" onClick={() => setPanel(null)}>
      <article role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <button className="close" title="Close" onClick={() => setPanel(null)}><X /></button>
        {panel === 'boards' && <>
          <h2>Recent boards</h2>
          <div className="actions">
            <button className="primary" onClick={() => open()}><Plus /> New board</button>
            <button disabled={!editor} onClick={() => file.current?.click()}><FolderOpen /> Open .tldr</button>
          </div>
          {boards.map(b => <button className="row" key={b.id} onClick={() => open(b)}>
            {b.name || 'Untitled board'} <small>{b.id === board.id ? 'Current' : new Date(b.opened).toLocaleDateString()}</small>
          </button>)}
        </>}
        {panel === 'export' && editor && <>
          <h2>Export board</h2>
          {(['tldr','pdf','png','svg'] as const).map((format, i) =>
            <button className="row" key={format} onClick={() => run(() => exportBoard(editor, board.name, format))}>
              {format.toUpperCase()}<small>{['Editable backup · all tabs', pdfPages(editor).length ? 'PDF pages with annotations only' : 'Current canvas', 'Current canvas', 'Current canvas'][i]}</small>
            </button>)}
        </>}
        {panel === 'keys' && <>
          <h2>Keyboard shortcuts</h2>
          {Object.entries({'Draw':'D', 'Select':'V', 'Eraser':'E', 'Text':'T', 'Pan':'Space + drag', 'Undo / redo':'Ctrl Z / Ctrl Shift Z', 'Save backup':'Ctrl S', 'Present / exit':'F5 / Esc'}).map(([label, combo]) =>
            <div className="row" key={label}>{label}<kbd>{combo}</kbd></div>)}
        </>}
      </article>
    </div>}
    {busy && <div className="shade" role="status"><strong>{busy}</strong></div>}
    {error && <div role="alert">{error}<button onClick={() => setError('')}><X /></button></div>}
  </main>
}
