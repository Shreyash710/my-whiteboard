import { test, expect, _electron as electron } from '@playwright/test'
import { PDFDocument, rgb } from 'pdf-lib'
import { readFile } from 'node:fs/promises'


test('desktop board, PDF annotation, recovery and portable exports', async ({}, info) => {
  const launch = () => electron.launch({
    args: ['.', '--user-data-dir=' + info.outputPath('profile')],
    env: { ...process.env, NODE_ENV: 'development' }
  })
  let app = await launch()
  try {
    let page = await app.firstWindow()
    page.on('pageerror', e => console.error(e.message))
    page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 240)) })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await expect(button('Import PDF')).toBeEnabled()
    expect(await page.evaluate(() => 'require' in window)).toBe(false)
    await page.getByLabel('Board name').fill('Study notes')
    const pdf = await PDFDocument.create()
    for (const title of ['01   /   Design principles', '02   /   Typography']) {
      const sheet = pdf.addPage([520, 620])
      sheet.drawRectangle({ x: 32, y: 496, width: 456, height: 92, color: rgb(.15,.25,.55) })
      sheet.drawText(title, { x: 54, y: 534, size: 25, color: rgb(1,1,1) })
      sheet.drawText('Workshop notes', { x: 38, y: 445, size: 17 })
      for (let y = 395; y > 40; y -= 35) sheet.drawLine({
        start: { x: 38, y }, end: { x: 480, y }, thickness: 1, color: rgb(.8,.84,.9)
      })
    }
    await page.getByLabel('Import PDF file').setInputFiles({
      name: 'Workshop.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save())
    })
    let nav = page.getByRole('combobox', { name: 'PDF page' })
    await expect(nav).toBeVisible()
    await page.getByTitle('Next PDF page').click()
    await expect(nav).toHaveValue('1')
    await page.getByTitle('Previous PDF page').click()
    await page.waitForTimeout(550)
    await page.keyboard.press('d')
    await page.mouse.move(456, 351)
    await page.mouse.down()
    await page.mouse.move(465, 360, { steps: 5 })
    await page.mouse.move(486, 337, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(900)
    await app.close()
    app = await launch()
    page = await app.firstWindow()
    nav = page.getByRole('combobox', { name: 'PDF page' })
    await expect(nav).toBeVisible()
    await expect(page.getByLabel('Board name')).toHaveValue('Study notes')
    await page.waitForTimeout(750)
    await page.screenshot({ path: info.outputPath('preview.png') })
    await page.getByTitle('Present (F5)').click()
    await expect(button('Exit')).toBeVisible()
    await page.keyboard.press('Escape')
    let backup = ''
    for (const format of ['TLDR', 'PNG', 'SVG', 'PDF']) {
      await button('Export').click()
      const target = info.outputPath('board.' + format.toLowerCase())
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath })
      }, target)
      await page.getByRole('dialog').getByRole('button', { name: new RegExp('^' + format) }).click()
      await expect.poll(async () => (await readFile(target).catch(() => [])).length).toBeGreaterThan(1000)
      const bytes = await readFile(target)
      expect(bytes.length).toBeGreaterThan(1000)
      if (format === 'PDF') expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2)
      if (format === 'TLDR') {
        backup = target
        expect(bytes.toString()).toContain('data:image/png')
        expect(bytes.toString()).toContain('"type":"draw"')
      }
    }
    await button('Boards').click()
    await button('New board').click()
    await expect(nav).toHaveCount(0)
    await expect(button('Import PDF')).toBeEnabled()
    await page.getByLabel('Open backup').setInputFiles(backup)
    await expect(nav).toBeVisible()
    await page.getByLabel('Open backup').setInputFiles({
      name: 'broken.tldr', mimeType: 'application/json', buffer: Buffer.from('bad')
    })
    await expect(page.getByRole('alert')).toContainText('valid .tldr')
    await expect(nav).toBeVisible()
  } finally { await app.close() }
})
