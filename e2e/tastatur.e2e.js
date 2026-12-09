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

  // Funn 5 fra Oslo-testen: avataren logget ut med én gang. Nå åpner den kontovinduet, og ingenting skjer før man bekrefter.
  const role = () => page.run(() => sessionStorage.getItem('tripbuilder-user-v2'))
  const openAccount = async () => {
    await page.tap('.avatar')
    await page.waitFor(() => document.querySelector('[role=dialog]'), [], { message: 'kontovinduet' })
  }

  step('kontovinduet: avataren åpner det, Escape lukker, og deltakeren er fortsatt innlogget', async () => {
    await page.goto('/t/provetur')
    const before = await role()
    const trip = await page.db()
    const me = trip.members.find((m) => m.user_id === before)
    const team = trip.teams.find((t) => t.id === me.team_id)
    await openAccount()
    const dialog = await page.run(() => {
      const node = document.querySelector('[role=dialog]')
      return { text: node.innerText, title: document.getElementById(node.getAttribute('aria-labelledby'))?.textContent }
    })
    assert.equal(dialog.title, me.display_name, 'vinduet skal ha navnet som tittel')
    assert.ok(dialog.text.includes(team.name), 'vinduet skal vise laget')
    assert.ok(!dialog.text.includes('ny deltaker'), 'demo skal ikke advare om ny deltaker')
    const start = await focused()
    assert.equal(start?.inDialog, true, 'fokus ble ikke flyttet inn i vinduet')
    assert.equal(start?.name, 'Avbryt', 'fokus skal starte på «Avbryt», ikke på utloggingen')
    await page.press('Escape')
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at Escape lukker kontovinduet' })
    assert.equal(await page.run(() => document.activeElement.classList.contains('avatar')), true, 'fokus gikk ikke tilbake til avataren')
    assert.equal(await role(), before, 'deltakeren ble logget ut')
    await openAccount()
    await page.tap('[role=dialog] button', 'Avbryt')
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at «Avbryt» lukker kontovinduet' })
    await page.goto('/t/provetur')
    await page.waitFor(() => document.querySelector('.app-shell .avatar'), [], { message: 'at deltakeren er innlogget etter ny lasting' })
    assert.equal(await role(), before)
  })

  step('kontovinduet: Enter på avataren åpner det, og fokus går tilbake etter Escape', async () => {
    const before = await role()
    await page.run(() => document.querySelector('.avatar').focus())
    await page.press('Enter')
    await page.waitFor(() => document.querySelector('[role=dialog]'), [], { message: 'kontovinduet med Enter' })
    assert.equal((await focused())?.inDialog, true, 'fokus ble ikke flyttet inn i vinduet')
    await page.press('Escape')
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at Escape lukker kontovinduet' })
    assert.equal(await page.run(() => document.activeElement.classList.contains('avatar')), true, 'fokus gikk ikke tilbake til avataren')
    assert.equal(await role(), before, 'deltakeren ble logget ut')
  })

  step('kontovinduet: trykk utenfor vinduet lukker det uten å logge ut', async () => {
    const before = await role()
    await openAccount()
    const point = await page.run(() => {
      const backdrop = document.querySelector('.modal-backdrop')
      const box = backdrop.querySelector('[role=dialog]').getBoundingClientRect()
      const x = innerWidth / 2
      const y = box.top / 2 // over vinduet
      return document.elementFromPoint(x, y) === backdrop ? { x, y } : null
    })
    assert.ok(point, 'fant ikke et punkt på bakgrunnen utenfor vinduet')
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 })
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at trykk utenfor lukker kontovinduet' })
    assert.equal(await role(), before, 'trykk utenfor logget ut')
  })

  step('kontovinduet: «Logg ut» i sidemenyen (bred skjerm) åpner det samme vinduet', async () => {
    // Sidemenyen er skjult på 390 px, så knappen trykkes i koden. Den skal åpne vinduet, ikke logge ut.
    const before = await role()
    await page.run(() => document.querySelector('.sidebar-footer button').click())
    await page.waitFor(() => document.querySelector('[role=dialog]'), [], { message: 'kontovinduet fra sidemenyen' })
    const title = await page.run(() => document.getElementById(document.querySelector('[role=dialog]').getAttribute('aria-labelledby'))?.textContent)
    assert.equal(title, (await page.db()).members.find((m) => m.user_id === before).display_name)
    await page.press('Escape')
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at Escape lukker kontovinduet' })
    assert.equal(await role(), before, 'sidemenyen logget ut uten bekreftelse')
  })

  step('kontovinduet: «Logg ut» logger ut og går til turens forside', async () => {
    await page.goto('/t/provetur/laget')
    await page.waitFor(() => document.querySelector('.app-shell .avatar'), [], { message: 'Laget' })
    await openAccount()
    await page.tap('[role=dialog] button', 'Logg ut')
    await page.waitFor(() => document.querySelector('#demo-member') && !document.querySelector('.app-shell'), [], { message: 'velkomstsiden etter utlogging' })
    assert.equal(await role(), null)
    assert.equal(await page.run(() => location.pathname), '/t/provetur', 'utloggingen gikk ikke til turens forside')
  })

  step('ingen konsollfeil', () => assert.deepEqual(session.errors, []))
})
