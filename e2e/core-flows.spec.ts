import { expect, test, type Page } from '@playwright/test'

/**
 * Core browser flows. Physics outcomes are non-deterministic in software WebGL,
 * so these tests assert flow/state transitions, not grab results.
 */

async function enterGame(page: Page) {
  await page.goto('/')
  await page.locator('.tutorial-card, .start-btn').first().waitFor({ timeout: 60_000 })
  // Dismiss the tutorial if this is a fresh profile
  for (let i = 0; i < 5; i++) {
    const btn = page.locator('.tutorial-card .btn.primary')
    if ((await btn.count()) === 0) break
    await btn.click()
    await page.waitForTimeout(150)
  }
}

const getState = (page: Page) =>
  page.evaluate(() => {
    const s = (window as never as { __gameStore: { getState: () => Record<string, unknown> } }).__gameStore.getState()
    return { status: s.status as string, coins: s.coins as number }
  })

test('first load reaches the unpaid lobby with an insert button', async ({ page }) => {
  await enterGame(page)
  await expect.poll(async () => (await getState(page)).status).toBe('UNPAID')
  await expect(page.locator('.start-btn')).toContainText('INSERT')
  await expect(page.locator('.daily-challenge-chip')).toBeVisible()
})

test('inserting a coin unlocks movement and the start button', async ({ page }) => {
  await enterGame(page)
  const before = await getState(page)
  await page.click('.start-btn')
  await expect.poll(async () => (await getState(page)).status, { timeout: 15_000 }).toBe('READY')
  const after = await getState(page)
  expect(after.coins).toBe(before.coins - 1)
  await expect(page.locator('.start-btn')).toContainText('START')
})

test('pause and resume via the HUD', async ({ page }) => {
  await enterGame(page)
  await page.click('.start-btn') // insert
  await expect.poll(async () => (await getState(page)).status).toBe('READY')
  await page.click('button[data-role=pause]')
  await expect.poll(async () => (await getState(page)).status).toBe('PAUSED')
  await page.click('.modal .btn.primary') // resume
  await expect.poll(async () => (await getState(page)).status).toBe('READY')
})

test('album and settings overlays open from the more menu', async ({ page }) => {
  await enterGame(page)
  await page.click('button[aria-label=More]')
  await page.getByRole('menuitem').filter({ hasText: 'Collection' }).click()
  await expect(page.locator('.album-card')).toBeVisible()
  await page.click('.album-card .modal-close')
  await page.click('button[aria-label=More]')
  await page.getByRole('menuitem').filter({ hasText: 'Settings' }).click()
  await expect(page.locator('.settings-card')).toBeVisible()
})

test('language switch localizes the HUD', async ({ page }) => {
  await enterGame(page)
  await page.click('button[aria-label=More]')
  await page.getByRole('menuitem').filter({ hasText: 'Settings' }).click()
  await page.getByRole('radio', { name: '中文' }).click()
  await expect(page.locator('.start-btn')).toContainText('投币')
})

test('wallet persists across reloads', async ({ page }) => {
  await enterGame(page)
  await page.click('.start-btn') // spend one coin
  await expect.poll(async () => (await getState(page)).status).toBe('READY')
  const spent = (await getState(page)).coins
  await page.reload()
  await page.locator('.start-btn').waitFor({ timeout: 60_000 })
  await expect.poll(async () => (await getState(page)).coins).toBe(spent)
})

test('interrupted round refunds exactly one coin on next load', async ({ page }) => {
  await page.addInitScript(() => {
    const d = new Date()
    const today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
    localStorage.setItem(
      'claw3d.wallet.v1',
      JSON.stringify({ coins: 10, lastBonusDay: today, pendingRefund: true }),
    )
    localStorage.setItem('claw3d.tutorialDone.v1', JSON.stringify({ done: true }))
  })
  await page.goto('/')
  await page.locator('.start-btn').waitFor({ timeout: 60_000 })
  await expect.poll(async () => (await getState(page)).coins).toBe(11)
})

test('narrow viewport hides secondary chips', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 750 })
  await enterGame(page)
  await expect(page.locator('.coin-chip')).toBeVisible()
  await expect(page.locator('.round-info')).toBeHidden()
})

test('tap to aim moves the claw and keyboard controls complete a round', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enterGame(page)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await getState(page)).status).toBe('READY')
  await page.locator('.minimap-frame').click({ position: { x: 24, y: 24 } })
  await expect.poll(async () => (await getState(page)).status).toBe('MOVING')
  await expect.poll(async () => (await getState(page)).status).toBe('READY')
  await page.keyboard.press('Space')
  await expect.poll(async () => (await getState(page)).status).toBe('RESULT')
})

test('early drop waits for the map destination before descending', async ({ page }) => {
  await enterGame(page)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await getState(page)).status).toBe('READY')
  const state = await page.locator('.minimap-frame').evaluate(el => {
    const box = el.getBoundingClientRect()
    el.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, clientX: box.left+5, clientY: box.top+5,
    }))
    document.querySelector<HTMLButtonElement>('.start-btn')!.click()
    return (window as unknown as {__gameStore: {getState(): {status:string}}}).__gameStore.getState().status
  })
  expect(state).toBe('READY')
  await expect.poll(async () => (await getState(page)).status).toBe('GRABBING')
})
