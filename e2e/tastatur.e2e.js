// Bare tastatur (Story 7.2, WCAG 2.1.1, 2.1.2, 2.4.7): alt som kan trykkes kan nås med Tab og har synlig fokus,
// ingen steder fanger fokus, og vinduer kan lukkes med Escape. Testene måler. De erstatter ikke at noen prøver med skjermleser.
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { startSession, stepWith } from './harness.js'

const INTERACTIVE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

describe('bare tastatur (390 px)', () => {
  let session
  let page
  const step = stepWith(it, () => session)

  before(async () => {
    session = await startSession()
    page = session.pages[0]
    await session.enterAs(page, 'participant')
  })
  after(() => session?.close())

  const focused = () => page.run(() => {
    const e = document.activeElement
    if (!e || e === document.body) return null
    const style = getComputedStyle(e)
    const visible = (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none'
    return { name: (e.getAttribute('aria-label') || e.textContent.trim() || e.id || e.tagName).slice(0, 40), visible, tag: e.tagName, inDialog: Boolean(e.closest('[role=dialog]')) }
  })

  /** Tabber gjennom siden til fokus har vært innom alle synlige, trykkbare elementer (eller det tar for lang tid). */
  async function tabThrough(path, { limit = 80 } = {}) {
    await page.goto(path)
    await page.waitFor(() => document.querySelector('.page-content h1, .page-content h2'), [])
    await page.run(() => { document.activeElement?.blur(); scrollTo(0, 0) })
    const wanted = await page.run((sel) => [...document.querySelectorAll(sel)]
      .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]') && !e.closest('.leaflet-control-attribution'))
      .length, INTERACTIVE)
    const seen = []
    for (let i = 0; i < limit; i += 1) {
      await page.press('Tab')
      const now = await focused()
      if (!now) break // fokus forlot siden (til nettleserens egen meny), og alt er nådd
      seen.push(now)
      if (seen.length >= wanted + 2) break
    }
    return { wanted, seen }
  }

  for (const [path, name] of [['/t/provetur', 'Hjem'], ['/t/provetur/program', 'Program'], ['/t/provetur/kart', 'Kart'], ['/t/provetur/ledertavle', 'Ledertavle'], ['/t/provetur/laget', 'Laget'], ['/t/provetur/bilder', 'Bilder']]) {
    step(`${name}: Tab når alt, og hvert fokus er synlig`, async () => {
      const { wanted, seen } = await tabThrough(path)
      assert.ok(wanted > 0, 'siden har ingenting å trykke på')
      assert.ok(seen.length >= wanted, `Tab nådde ${seen.length} av ${wanted} elementer`)
      const hidden = seen.filter((s) => !s.visible).map((s) => s.name)
      assert.deepEqual(hidden, [], 'fokus uten synlig markering')
    })
  }

  step('Kart: Enter på en markør åpner postkortet', async () => {
    await page.goto('/t/provetur/kart')
    await page.waitFor(() => document.querySelector('.post-marker'), [])
    await page.run(() => document.querySelector('.post-marker').focus())
    await page.press('Enter')
    await page.waitFor(() => document.querySelector('.post-card'), [], { message: 'postkortet' })
  })

  step('vindu: fokus flyttes inn, Tab blir inni, Escape lukker og fokus går tilbake', async () => {
    await page.goto('/t/provetur/bilder')
    await page.attachImage('.upload-button input', 0, 'minne')
    await page.waitFor(() => document.querySelector('.photo-card img')?.naturalWidth > 0, [])
    await page.run(() => document.querySelector('.photo-card').focus())
    await page.press('Enter')
    await page.waitFor(() => document.querySelector('[role=dialog]'), [], { message: 'bildevinduet' })
    assert.equal((await focused())?.inDialog, true, 'fokus ble ikke flyttet inn i vinduet')
    for (let i = 0; i < 6; i += 1) {
      await page.press('Tab')
      assert.equal((await focused())?.inDialog, true, `Tab nr. ${i + 1} forlot vinduet`)
    }
    await page.press('Escape')
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at Escape lukker vinduet' })
    assert.ok(await focused(), 'fokus ble borte da vinduet lukket')
    assert.equal(await page.run(() => document.activeElement.classList.contains('photo-card')), true, 'fokus gikk ikke tilbake til bildet')
  })

  step('innsendingsvinduet: Escape lukker det', async () => {
    await page.goto('/t/provetur/kart')
    await page.tap('.checkpoint-bottom button', 'Send bilde')
    await page.waitFor(() => document.querySelector('[role=dialog]'), [], { message: 'innsendingsvinduet' })
    assert.equal((await focused())?.inDialog, true, 'fokus ble ikke flyttet inn i vinduet')
    await page.press('Escape')
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at Escape lukker vinduet' })
  })

  step('ingen konsollfeil', () => assert.deepEqual(session.errors, []))
})
