// Funn 2 fra Oslo-testen: legge til og fjerne programposter og poster i utkastet (demo, 390 px).
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { startSession, stepWith } from './harness.js'
import { createDraft, publishEnabled } from './actions.js'

describe('legge til og fjerne i utkastet (390 px)', () => {
  let session
  let page
  const step = stepWith(it, () => session)

  const stored = () => page.run(() => JSON.parse(localStorage.getItem('tripbuilder-draft-v1')).draft)
  const cards = () => page.count('[role=tabpanel] .draft-card')
  const titles = () => page.run(() => [...document.querySelectorAll('[role=tabpanel] .draft-card input[id$="-title"]')].map((i) => i.value))
  const headings = () => page.run(() => [...document.querySelectorAll('[role=tabpanel] .draft-card h2')].map((h) => h.textContent))
  const focusedId = () => page.run(() => document.activeElement?.id ?? '')
  async function openTab(name) {
    await page.tap('[role=tab]', name)
    await page.waitFor((n) => document.querySelector('[role=tab][aria-selected=true]')?.textContent === n, [name])
  }
  async function reload(tab) {
    await page.goto('/utkast')
    await page.waitFor(() => document.querySelector('#trip-name'), [])
    await openTab(tab)
  }

  before(async () => {
    session = await startSession()
    page = session.pages[0]
    await session.enterAs(page, 'organizer')
    await createDraft(page, { days: 2, posts: 4 })
  })
  after(() => session?.close())

  step('ny programpost får fokus i tittelen, sperrer publisering til den har tittel, og er der etter ny lasting', async () => {
    await openTab('Program')
    const before = await cards()
    assert.equal(await publishEnabled(page), true)
    await page.tap('button', 'Legg til programpost')
    await page.waitFor((n) => document.querySelectorAll('[role=tabpanel] .draft-card').length === n, [before + 1])
    const id = await focusedId()
    assert.match(id, /-title$/)
    assert.equal(await page.run(() => document.activeElement.closest('.draft-card') === [...document.querySelectorAll('[role=tabpanel] .draft-card')].at(-1)), true, 'fokus er ikke i det nye kortet')
    assert.equal(await page.run((i) => document.getElementById(i.replace(/-title$/, '-start_time')).value, id), '12:00')
    assert.equal(await publishEnabled(page), false)
    await page.fill(`[id="${id}"]`, 'Kveldstur')
    await page.waitFor(() => ![...document.querySelectorAll('button')].find((b) => b.textContent === 'Publiser').disabled, [])
    await reload('Program')
    assert.equal(await cards(), before + 1)
    assert.equal((await titles()).at(-1), 'Kveldstur')
  })

  step('avbrutt «Fjern» endrer ingenting, bekreftet fjerner og gir fokus til «Legg til»', async () => {
    const before = await cards()
    page.acceptDialogs = false
    await page.tap('button[aria-label="Fjern programposten «Kveldstur»"]', 'Fjern')
    assert.match(page.dialogs.at(-1), /^Fjerne programposten «Kveldstur»\?/)
    assert.equal(await cards(), before)
    page.acceptDialogs = true
    await page.tap('button[aria-label="Fjern programposten «Kveldstur»"]', 'Fjern')
    await page.waitFor((n) => document.querySelectorAll('[role=tabpanel] .draft-card').length === n, [before - 1])
    assert.equal(await focusedId(), 'add-program_items')
    assert.ok(!(await titles()).includes('Kveldstur'))
    await reload('Program')
    assert.equal(await cards(), before - 1)
    assert.ok(!(await titles()).includes('Kveldstur'))
  })

  step('blank programpost kan fjernes og nevnes som «uten tittel»', async () => {
    const before = await cards()
    await page.tap('button', 'Legg til programpost')
    await page.waitFor((n) => document.querySelectorAll('[role=tabpanel] .draft-card').length === n, [before + 1])
    await page.tap('button[aria-label="Fjern programposten uten tittel"]', 'Fjern')
    assert.match(page.dialogs.at(-1), /^Fjerne programposten uten tittel\?/)
    await page.waitFor((n) => document.querySelectorAll('[role=tabpanel] .draft-card').length === n, [before])
    assert.equal(await publishEnabled(page), true)
  })

  step('ny post med tastaturet: vises på kartet, får neste nummer og er der etter ny lasting', async () => {
    await openTab('Poster')
    assert.deepEqual(await headings(), (await stored()).checkpoints.map((cp) => `${cp.position}. ${cp.title}`))
    const before = await cards()
    await page.run(() => document.getElementById('add-checkpoints').focus())
    await page.press('Enter')
    await page.waitFor((n) => document.querySelectorAll('[role=tabpanel] .draft-card').length === n, [before + 1])
    const id = await focusedId()
    assert.match(id, /-title$/)
    assert.equal((await headings()).at(-1), `${before + 1}. Post uten tittel`)
    assert.equal(await page.run(() => document.querySelector('.draft-map h2').textContent), 'Post uten tittel')
    assert.equal(await page.run(() => document.querySelector('[role=tabpanel] .draft-card.selected') === [...document.querySelectorAll('[role=tabpanel] .draft-card')].at(-1)), true)
    assert.equal(await publishEnabled(page), false)
    await page.fill(`[id="${id}"]`, 'Utsikten')
    await page.fill(`[id="${id.replace(/-title$/, '-description')}"]`, 'Ta et bilde av hele laget med utsikten bak.')
    await reload('Poster')
    const post = (await stored()).checkpoints.at(-1)
    assert.deepEqual({ title: post.title, points: post.points, radius_m: post.radius_m, requires_location: post.requires_location, status: post.status, position: post.position },
      { title: 'Utsikten', points: 10, radius_m: 50, requires_location: false, status: 'active', position: before + 1 })
    assert.equal((await headings()).at(-1), `${before + 1}. Utsikten`)
  })

  step('fjernet post 2 gir nye nummer 1..n, også etter ny lasting', async () => {
    const before = await stored()
    const second = before.checkpoints[1].title
    await page.tap(`button[aria-label="Fjern posten «${second}»"]`, 'Fjern')
    assert.match(page.dialogs.at(-1), new RegExp(`^Fjerne posten «${second.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}»\\?`))
    await page.waitFor((n) => document.querySelectorAll('[role=tabpanel] .draft-card').length === n, [before.checkpoints.length - 1])
    assert.equal(await focusedId(), 'add-checkpoints')
    const expected = before.checkpoints.filter((_, i) => i !== 1).map((cp, i) => `${i + 1}. ${cp.title}`)
    assert.deepEqual(await headings(), expected)
    await reload('Poster')
    assert.deepEqual(await headings(), expected)
    assert.deepEqual((await stored()).checkpoints.map((cp) => cp.position), expected.map((_, i) => i + 1))
  })

  step('knappene passer på en smal skjerm', async () => {
    for (const tab of ['Program', 'Poster']) {
      await openTab(tab)
      const { overflow, small } = await page.layout()
      assert.ok(overflow <= 1, `${tab}: siden ruller sidelengs (${overflow} px)`)
      assert.deepEqual(small.filter((s) => /Fjern|Legg til/.test(s)), [], `${tab}: for små trykkflater`)
    }
    await page.run(() => document.getElementById('add-checkpoints').scrollIntoView({ block: 'end', behavior: 'instant' }))
    await page.screenshot('utkast-legg-til-fjern')
  })

  step('med 100 poster er «Legg til post» deaktivert, med en forklaring', async () => {
    await page.run(() => {
      const stored = JSON.parse(localStorage.getItem('tripbuilder-draft-v1'))
      const first = stored.draft.checkpoints[0]
      stored.draft.checkpoints = Array.from({ length: 100 }, (_, i) => ({ ...first, id: `${first.id}-${i}`, title: `Post ${i + 1}`, position: i + 1 }))
      localStorage.setItem('tripbuilder-draft-v1', JSON.stringify(stored))
    })
    await reload('Poster')
    const button = await page.run(() => { const b = document.getElementById('add-checkpoints'); return { disabled: b.disabled, note: document.getElementById(b.getAttribute('aria-describedby'))?.textContent } })
    assert.deepEqual(button, { disabled: true, note: 'Du kan ha høyst 100 poster. Fjern en for å legge til en ny.' })
    await page.tap('button[aria-label="Fjern posten «Post 100»"]', 'Fjern')
    await page.waitFor(() => !document.getElementById('add-checkpoints').disabled, [])
  })
})
