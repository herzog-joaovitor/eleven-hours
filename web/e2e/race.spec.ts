import { expect, test } from '@playwright/test'
import type { Game } from '../src/game'

declare global {
  interface Window {
    game: Game
  }
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?week=3&test')
  await expect(page.getByRole('heading', { name: 'Both plans are ready' })).toBeVisible({
    timeout: 30_000,
  })
})

test('a new order arrives, both sides answer, and the week goes on', async ({ page }) => {
  await page.evaluate(() => window.game.jump(14.2))
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('heading', { name: /^New order from/ })).toBeVisible()
  await expect(page.locator('.standard .answer')).toContainText('is the closest')
  await expect(page.locator('.planned .answer')).toContainText('takes it')
  await expect(page.locator('.verdict')).not.toBeEmpty()

  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('button', { name: 'Continue' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('the money counts up while the week plays', async ({ page }) => {
  const spent = page.locator('.standard h2 span')
  await expect(spent).toHaveText('R$ 0')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const read = async () => Number((await spent.innerText()).replace(/\D/g, ''))
  await expect.poll(read).toBeGreaterThan(0)
  const early = await read()
  await expect.poll(read).toBeGreaterThan(early)
})

test('stopping the timer keeps a problem open until the visitor continues', async ({ page }) => {
  await page.evaluate(() => window.game.jump(30))
  await page.getByRole('button', { name: 'Closed road' }).click()
  await page.getByRole('button', { name: 'Stop timer' }).click()
  // Longer than the timer would have run.
  await page.waitForTimeout(16_000)
  await expect(page.getByRole('button', { name: 'Restart timer' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('button', { name: 'Continue' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('visitors can close a road and reach the end of the week', async ({ page }) => {
  await page.evaluate(() => window.game.jump(30))
  await page.getByRole('button', { name: 'Closed road' }).click()
  await expect(page.getByRole('heading', { name: /^Road closed near/ })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.evaluate(() => window.game.jump(143.9))
  await expect(page.getByRole('heading', { name: 'Every truck is home' })).toBeVisible()
  await expect(page.locator('.saved')).toContainText('Eleven Hours saved')
  const delivered = await page.getByRole('row', { name: /Delivered/ }).innerText()
  const [, done, all] = /(\d+) of (\d+)/.exec(delivered)!
  expect(done).toBe(all)
})

test('nothing is cut off sideways', async ({ page }) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
})

test('the maps never cover the words', async ({ page }) => {
  // The maps let clicks through, which would hide the fault this looks for.
  await page.addStyleTag({ content: '.app canvas { pointer-events: auto !important }' })
  for (const selector of [
    '.saved',
    'table',
    '.news',
    '.causes',
    '.standard h2',
    '.standard .answer',
  ]) {
    const part = page.locator(selector)
    await part.scrollIntoViewIfNeeded()
    const onTop = await part.evaluate((element) => {
      const box = element.getBoundingClientRect()
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
      return hit ? hit.tagName : 'nothing'
    })
    expect(onTop, selector).not.toMatch(/canvas|nothing/i)
  }
})
