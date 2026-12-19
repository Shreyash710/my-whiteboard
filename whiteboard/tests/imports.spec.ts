import { test, expect, _electron as electron } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'

test('delete imports independently and undo locked PDF and image deletion', async ({}, info) => {
  const app = await electron.launch({
    args: ['.', '--user-data-dir=' + info.outputPath('profile')],
    env: { ...process.env, NODE_ENV: 'development' },
  })
  try {
    const page = await app.firstWindow()
    await expect(page).toHaveTitle('Whiteboard')
    await expect(page.getByTitle('Import PDF')).toBeEnabled()
    const pdf = await PDFDocument.create()
    pdf.addPage()
    pdf.addPage()
    const file = { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
    const pages = page.getByLabel('PDF page', { exact: true }).locator('option')
    const dialog = page.getByRole('dialog')
    for (const total of [2, 4]) {
      await page.getByLabel('Import PDF file').setInputFiles(file)
      await expect(pages).toHaveCount(total)
    }
    await page.getByTitle('Delete PDF or page').click()
    await dialog.getByText('Cancel').click()
    await expect(pages).toHaveCount(4)
    await page.getByTitle('Delete PDF or page').click()
    await dialog.getByText(/Delete page /).click()
    await expect(pages).toHaveCount(3)
    await page.keyboard.press('Control+z')
    await expect(pages).toHaveCount(4)
    const manage = page.getByTitle('Delete imported PDF or image')
    await manage.click()
    await dialog.getByTitle('Delete notes.pdf').first().click()
    await dialog.getByText('Delete all 2 pages').click()
    await expect(pages).toHaveCount(2)
    await page.keyboard.press('Control+z')
    await expect(pages).toHaveCount(4)

    const chooser = page.waitForEvent('filechooser')
    await page.getByTestId('tools.asset').click()
    await (await chooser).setFiles('../docs/preview.png')
    await page.getByRole('button', { name: 'Delete image' }).click()
    await dialog.getByRole('button', { name: 'Delete image' }).click()
    await manage.click()
    await expect(dialog.getByTitle('Delete preview.png')).toHaveCount(0)
    await expect(dialog.getByTitle('Delete notes.pdf')).toHaveCount(2)
    await dialog.getByTitle('Close').click()
    await page.keyboard.press('Control+z')
    await manage.click()
    await expect(dialog.getByTitle('Delete preview.png')).toBeVisible()
  } finally { await app.close() }
})
