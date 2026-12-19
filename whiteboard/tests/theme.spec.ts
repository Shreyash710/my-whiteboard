import { test, expect, _electron as electron } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('floating controls follow the theme and dark mode uses black ink', async ({}, info) => {
  const app = await electron.launch({
    args: ['.', '--user-data-dir=' + info.outputPath('profile')],
    env: { ...process.env, NODE_ENV: 'development' },
  })
  try {
    const page = await app.firstWindow()
    page.on('pageerror', err => console.error(err.message))
    await expect(page.getByTitle('Import PDF')).toBeEnabled()
    if (await page.getByTitle('Light mode', { exact: true }).count()) {
      await page.getByTitle('Light mode', { exact: true }).click()
    }
    await page.getByTitle('Dark mode', { exact: true }).click()
    await expect(page.locator('main')).toHaveAttribute('data-theme', 'dark')
    await page.keyboard.press('d')
    await page.waitForTimeout(450)
    await page.screenshot({ path: info.outputPath('dark.png') })
    await expect(page.locator('.board-group')).toHaveCSS('background-color', 'rgb(34, 34, 38)')
    expect((await page.locator('.tlui-main-toolbar').boundingBox())!.y).toBeLessThan(90)
    expect((await page.locator('.tlui-style-panel').boundingBox())!.x).toBeLessThan(32)
    await page.mouse.move(520, 306)
    await page.mouse.down()
    await page.mouse.move(658, 380, { steps: 12 })
    await page.mouse.up()
    const target = info.outputPath('ink.tldr')
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath })
    }, target)
    await page.keyboard.press('Control+s')
    await expect.poll(() => readFile(target, 'utf8').catch(() => '')).toContain('"color":"ink"')
    await page.getByTitle('Light mode', { exact: true }).click()
    await expect(page.locator('.file-group')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  } finally { await app.close() }
})
