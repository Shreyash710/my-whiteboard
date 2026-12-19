import { test, expect, _electron as electron } from '@playwright/test'

test('cancel or delete recent boards, including the current and last one', async ({}, info) => {
  const app = await electron.launch({
    args: ['.', '--user-data-dir=' + info.outputPath('profile')],
    env: { ...process.env, NODE_ENV: 'development' },
  })
  try {
    const page = await app.firstWindow()
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const name = page.getByLabel('Board name')
    const rows = page.locator('.board-row')
    const ready = () => expect(page.getByTitle('Import PDF')).toBeEnabled()
    const databases = () => page.evaluate(async () =>
      (await indexedDB.databases()).map(db => db.name).filter(db => db?.startsWith('TLDRAW_DOCUMENT_v2')))
    await ready()
    await name.fill('Keep')
    const [keep] = await databases()
    expect(keep).toBeTruthy()
    for (const title of ['Old', 'Current notes']) {
      await button('Boards').click()
      await button('New board').click()
      await ready()
      await name.fill(title)
    }
    await button('Boards').click()
    await button('Delete Old').click()
    await expect(page.getByRole('dialog')).toContainText('“Old”')
    await button('Cancel').click()
    await expect(rows).toHaveCount(3)
    await button('Delete Old').click()
    await button('Delete board').click()
    await expect(rows).toHaveCount(2)
    await expect(name).toHaveValue('Current notes')
    await expect.poll(databases).toHaveLength(2)
    await button('Delete Current notes').click()
    await button('Delete board').click()
    await expect(rows).toHaveCount(1)
    await expect(name).toHaveValue('Keep')
    await expect.poll(databases).toEqual([keep])
    await ready()
    await button('Delete Keep').click()
    await button('Delete board').click()
    await expect(rows).toHaveCount(1)
    await expect(name).toHaveValue('Untitled board')
    await ready()
    await page.reload()
    await ready()
    await button('Boards').click()
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('Untitled board')
    expect(await databases()).not.toContain(keep)
  } finally { await app.close() }
})
