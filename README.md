# Whiteboard

Draw, annotate multi-page PDFs, and keep independent whiteboards on your computer. The default desktop app uses Electron, React, TypeScript and tldraw.

![Whiteboard showing a workshop PDF with a handwritten check mark](docs/preview.png)

## Run locally

Install Node.js 24 LTS and Git. From a terminal on Windows run

```sh
git clone https://github.com/Shreyash710/my-whiteboard.git
cd my-whiteboard
npm run setup
npm start
```

The first installation downloads dependencies and Electron. After setup, the canvas, icons, translations, fonts, PDF renderer and worker run locally. The development server uses localhost port 5173. The installed app checks GitHub for updates when online.

For a double-click development launcher on Windows, run `./whiteboard/launcher/build.ps1` in PowerShell after setup. Create a shortcut to `whiteboard/release/Whiteboard.exe`. The launcher uses the project files and your local Node.js installation.

## Work with boards

- **Boards** opens recent boards, creates a new one or restores a `.tldr` backup into a separate board. Edit the title in the header to rename a board.
- **Delete a board** with the trash button beside its name in Recent boards. Confirmation permanently removes its local drawings and imported media. Export a backup first if you might need it again. Deleting the current board opens the next most recent one, or a blank board if none remain.
- **Import PDF** places each page on the canvas as a locked image. Use the page selector or arrows to move between pages. Draw over the page and undo annotations as usual. Keep the original for searchable text, links and forms.
- **Delete imports** using the trash button beside Import PDF. Click a filename to locate it, or its trash button to confirm removal. The PDF navigator also lets you delete the current page or the entire PDF. Select an image for a **Delete image** button. Annotations and source files stay intact. Press **Ctrl+Z** to undo.
- **Export** saves the current canvas as PNG or SVG. PDF export flattens each imported page with its annotations. Marks outside those page boundaries are excluded. Without imported pages, the current canvas becomes one PDF page.
- **Ctrl+S** saves an editable `.tldr` backup including all tabs and local media. Use backups to move between development, browser and installed profiles.
- **F5** enters read-only presentation mode. Press **Esc** to exit. The keyboard button lists common shortcuts.

Local autosave stores changes in IndexedDB and reopens the most recent board. A crash may lose the latest unsaved strokes. Clearing app data removes local boards. Keep independent backups. Old temporary PDF links from the iframe prototype require reimporting the original file.

## Check and build

```sh
npm --prefix legacy ci --omit=optional --ignore-scripts
npm run lint
npm run build
npm test
```

The Windows Electron tests use temporary profiles. They check PDF navigation, drawing, recovery, backup restore, invalid files, exports, the production shell and the legacy canvas. The legacy test skips if its dependencies are absent.

## Windows distribution

The [tldraw SDK requires a valid production license](https://tldraw.dev/community/license). Set `VITE_TLDRAW_LICENSE_KEY` in `whiteboard/.env.local` before running `npm run dist`. The x64 NSIS installer is built under `whiteboard/release/`. The SDK key is included in the client bundle. Never put a private credential in a Vite variable.

For GitHub distribution, configure the same name as a repository Actions secret. Increment the app version and lockfile, then manually run **Desktop checks** on main with the release option enabled. Review the draft installer and update metadata before publishing. Use a Windows signing certificate for trusted releases. Installed builds check for newer published versions and ask before downloading. Drafts do not reach users.

## Original Fabric app

To open older `.board` files, run `npm --prefix legacy ci --omit=optional` then `npm run legacy`. The original app imports the first PDF page and uses its own file format. To transfer a drawing, export a PNG and paste it into Whiteboard. This flattens the drawing.

The repository's original code is [MIT licensed](LICENSE). Third-party packages, including tldraw and its assets, retain their own licenses.
