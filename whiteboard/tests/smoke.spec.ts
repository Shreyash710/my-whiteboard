import { test, expect, _electron as electron } from '@playwright/test'
import { existsSync } from 'node:fs'
import { PDFDocument } from 'pdf-lib'

test('production shell serves local scripts and styles securely', async ({}, info) => {
  test.skip(!existsSync('dist/index.html'), 'Run the production build first')
  const app = await electron.launch({
    args: ['.', '--user-data-dir=' + info.outputPath('profile')],
    env: { ...process.env, NODE_ENV: 'production' }
  })
  try {
    const page = await app.firstWindow()
    await expect(page.getByLabel('Board name')).toBeVisible()
    expect(page.url()).toBe('board://app/index.html')
    expect(await page.evaluate(() => window.isSecureContext && !('require' in window))).toBe(true)
    await expect(page.locator('main')).toHaveCSS('display', 'flex')
  } finally { await app.close() }
})

test('legacy canvas loads offline and accepts a PDF', async ({}, info) => {
  test.skip(!existsSync('../legacy/node_modules/fabric'), 'Install legacy dependencies first')
  const app = await electron.launch({ args: ['../legacy', '--user-data-dir=' + info.outputPath('legacy')] })
  try {
    const page = await app.firstWindow()
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('dialog', d => { errors.push(d.message()); void d.dismiss() })
    await expect(page.locator('.upper-canvas')).toBeVisible()
    await page.locator('#rect-tool').click()
    await page.mouse.move(410, 250)
    await page.mouse.down()
    await page.mouse.move(590, 310, { steps: 8 })
    await page.mouse.up()
    const pdf = await PDFDocument.create()
    pdf.addPage().drawText('Offline PDF')
    await page.locator('#pdf-loader').setInputFiles({
      name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save())
    })
    await expect.poll(() => page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('#c')!
      return canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[0]
    })).toBe(255)
    expect(errors).toEqual([])
  } finally { await app.close() }
})
