import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { DEFAULT_THEME, DefaultColorStyle, DefaultToolbar, react, Tldraw, track, type Editor, type TLDefaultColor } from 'tldraw'
import { getAssetUrlsByImport } from '@tldraw/assets/imports.vite'
import { ArrowDownToLine, ChevronLeft, ChevronRight, FilePlus2, FolderOpen, Keyboard, Moon, PanelsTopLeft, Plus, Presentation, Sun, Trash2, X } from 'lucide-react'
import { ImportManager } from './ImportManager'
import { exportBoard, pdfPages, readBoard } from './files'
import { OldPdfShape } from './OldPdf'
import 'tldraw/tldraw.css'
import './App.css'

const assets = getAssetUrlsByImport(url => new URL(url, document.baseURI).href)
const shapeUtils = [OldPdfShape]
const components = { Toolbar: () => <DefaultToolbar maxItems={10} maxSizePx={540} /> }
declare module 'tldraw' {
  interface TLThemeDefaultColors { ink: TLDefaultColor }
}
// The built-in black swatch becomes white on a dark canvas. This ink stays black on paper.
const { light, dark } = DEFAULT_THEME.colors
const ink = { ...light.black, solid: '#000000', fill: '#000000' }
const themes = { default: { ...DEFAULT_THEME, colors: {
  light: { ...light, ink }, dark: { ...dark, ink },
} } }
const overrides = { translations: { en: { 'color-style.ink': 'Black ink' } } }
// Stable storage identifiers keep boards created before the rename available.
const key = 'flagship.library.v1'
type Board = { id: string; name: string; opened: number }
const original = { id: 'my-flagship-whiteboard', name: 'My whiteboard', opened: Date.now() }

// tldraw 5 stores the records, session and imported blobs together per persistenceKey.
async function eraseBoardData(id: string, blocked: () => void) {
  const db = 'TLDRAW_DOCUMENT_v2' + id
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(db)
    request.onblocked = blocked
    request.onerror = () => reject(new Error('Could not delete the board from this device. Please try again.'))
    request.onsuccess = () => resolve()
  })
  // A failure to update tldraw's auxiliary index must not restore a deleted board.
  try {
    const index = 'TLDRAW_DB_NAME_INDEX_v2'
    const names = JSON.parse(localStorage.getItem(index) ?? '[]')
    if (Array.isArray(names) && names.includes(db)) {
      localStorage.setItem(index, JSON.stringify(names.filter(name => name !== db)))
    }
  } catch (error) {
    console.warn('Could not refresh the local database index', error)
  }
}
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

const PageNav = track(function PageNav({ editor, onDelete }: { editor: Editor; onDelete?: (id: string) => void }) {
  const selected = editor.getOnlySelectedShape()
  if (onDelete && selected?.type === 'image' && !selected.meta.pdfPage) {
    return <nav className="pages"><button onClick={() => onDelete(selected.id)}><Trash2 /> Delete image</button></nav>
  }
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
    {onDelete && <button title="Delete PDF or page" onClick={() => onDelete(pages[i].id)}><Trash2 /></button>}
  </nav>
})

export default function App() {
  const [boards, setBoards] = useState(library)
  const board = boards[0]
  const [editor, setEditor] = useState<Editor>()
  const [panel, setPanel] = useState<'boards' | 'export' | 'keys' | 'imports' | 'deleteBoard' | null>(null)
  const [deleting, setDeleting] = useState<Board>()
  const [target, setTarget] = useState<string>()
  function manageImports(id?: string) {
    setTarget(id)
    setPanel('imports')
  }
  const [present, setPresent] = useState(false)
  const [isDark, setDark] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const pdf = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const pending = useRef<ReturnType<typeof readBoard> | null>(null)

  function update(next: Board[]) {
    localStorage.setItem(key, JSON.stringify(next))
    setBoards(next)
  }
  async function deleteBoard(item: Board) {
    const remaining = boards.filter(b => b.id !== item.id)
    if (!remaining.length) {
      remaining.push({ id: crypto.randomUUID(), name: 'Untitled board', opened: Date.now() })
    }
    // Unmount the active editor first so its sync client releases IndexedDB.
    flushSync(() => {
      update(remaining)
      if (item.id === board.id) setEditor(undefined)
      setDeleting(undefined)
      setBusy('Deleting board…')
    })
    try {
      await eraseBoardData(item.id, () => setBusy('Close this board in other windows to finish deleting it.'))
    } catch (err) {
      update([...remaining, item])
      throw err
    }
    setPanel('boards')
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
    let lastMode: string | undefined
    return react('Board theme', () => {
      const mode = editor.getColorMode()
      if (mode === lastMode) return
      lastMode = mode
      setDark(mode === 'dark')
      const color = editor.getStyleForNextShape(DefaultColorStyle)
      if (mode === 'dark' && (color === 'black' || color === 'white')) {
        editor.setStyleForNextShapes(DefaultColorStyle, 'ink', { history: 'ignore' })
      }
    })
  }, [editor])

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

  return <main data-theme={isDark ? 'dark' : 'light'}>
    {!present && <header inert={!!busy || !!panel}>
      <div className="board-group">
      <button className="brand" onClick={() => setPanel('boards')} title="Recent boards"><PanelsTopLeft /> Boards</button>
      <input aria-label="Board name" value={board.name} maxLength={80}
        onChange={e => {
          try { update([{ ...board, name: e.target.value }, ...boards.slice(1)]) }
          catch { setError('Could not save the board name.') }
        }} />
      </div>
      <div className="file-group">
      <button title="Import PDF" aria-label="Import PDF" disabled={!editor} onClick={() => pdf.current?.click()}><FilePlus2 /><span>Import PDF</span></button>
      <button title="Delete imported PDF or image" disabled={!editor} onClick={() => manageImports()}><Trash2 /></button>
      <button title="Export" aria-label="Export" disabled={!editor} onClick={() => setPanel('export')}><ArrowDownToLine /><span>Export</span></button>
      <button title={isDark ? 'Light mode' : 'Dark mode'} disabled={!editor}
        onClick={() => editor?.user.updateUserPreferences({ colorScheme: isDark ? 'light' : 'dark' })}>
        {isDark ? <Sun /> : <Moon />}
      </button>
      <button title="Shortcuts" onClick={() => setPanel('keys')}><Keyboard /></button>
      <button title="Present (F5)" disabled={!editor} onClick={() => setPresent(true)}><Presentation /></button>
      </div>
    </header>}
    <section className="canvas" inert={!!panel || !!busy}>
      <Tldraw key={board.id} persistenceKey={board.id} shapeUtils={shapeUtils} themes={themes} overrides={overrides}
        components={components}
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
      {editor && <PageNav editor={editor} onDelete={present ? undefined : manageImports} />}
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
        {panel === 'imports' && editor && <ImportManager editor={editor} target={target} close={() => setPanel(null)} />}
        {panel === 'boards' && <>
          <h2>Recent boards</h2>
          <p className="autosave">Boards autosave on this device.</p>
          <div className="actions">
            <button className="primary" onClick={() => open()}><Plus /> New board</button>
            <button disabled={!editor} onClick={() => file.current?.click()}><FolderOpen /> Open .tldr</button>
          </div>
          {boards.map(b => <div className="board-row" key={b.id}>
            <button className="row" onClick={() => open(b)}>
              {b.name || 'Untitled board'} <small>{b.id === board.id ? 'Current' : new Date(b.opened).toLocaleDateString()}</small>
            </button>
            <button className="delete-board" title={'Delete ' + (b.name || 'Untitled board')}
              onClick={() => { setDeleting(b); setPanel('deleteBoard') }}>
              <Trash2 />
            </button>
          </div>)}
        </>}
        {panel === 'deleteBoard' && deleting && <>
          <h2>Delete board?</h2>
          <p className="import-name">Permanently delete <strong>“{deleting.name || 'Untitled board'}”</strong> and all its drawings and imported media from this device?</p>
          <p>This cannot be undone. Original files and exported backups will stay intact.</p>
          {deleting.id === board.id && <p>{boards.length === 1
            ? 'A new blank board will open.'
            : 'The next most recent board will open.'}</p>}
          <div className="delete-actions">
            <button autoFocus onClick={() => setPanel('boards')}>Cancel</button>
            <button className="danger" onClick={() => run(() => deleteBoard(deleting))}>Delete board</button>
          </div>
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
