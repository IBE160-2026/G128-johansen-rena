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

  // Story 6.1: nytt KI-forslag for én post (demo: mock-agenten med faste forslag, uten nøkler)
  step('nytt forslag for én post: «Behold gammel» endrer ingenting, neste klikk gir et annet forslag, og «Bruk» endrer bare den posten', async () => {
    await openTab('Poster')
    const id = await page.run(() => document.querySelector('[role=tabpanel] .draft-card input[id$="-title"]').id.replace(/-title$/, ''))
    const card = (i) => page.run((x) => { const input = document.getElementById(`${x}-instruction`); return { disabled: [...input.closest('.draft-card').querySelectorAll('button')].find((b) => b.textContent === 'Nytt forslag').disabled, error: document.getElementById(`${x}-instruction-error`)?.textContent ?? '' } }, i)
    const suggestion = () => page.run((x) => { const box = document.getElementById(`${x}-instruction`).closest('.draft-card').querySelector('.draft-suggestion'); return box ? box.innerText : null }, id)
    const ask = async () => {
      await page.tap('button', 'Nytt forslag', { within: '.draft-card', withinText: (await stored()).checkpoints.find((cp) => cp.id === id).title })
      await page.waitFor((x) => document.getElementById(`${x}-instruction`).closest('.draft-card').querySelector('.draft-suggestion'), [id], { message: 'forslaget' })
    }
    const before = await stored()

    await page.fill(`[id="${id}-instruction"]`, 'ab')
    assert.deepEqual(await card(id), { disabled: true, error: 'Skriv minst 3 tegn.' })
    await page.fill(`[id="${id}-instruction"]`, 'x'.repeat(301))
    assert.equal((await card(id)).disabled, true)
    assert.match((await card(id)).error, /maks 300 tegn/)
    await page.fill(`[id="${id}-instruction"]`, 'Gjør posten vanskeligere')
    assert.deepEqual(await card(id), { disabled: false, error: '' })

    await ask()
    const first = await suggestion()
    assert.match(first, /Forslag fra KI-en/)
    assert.match(first, /Endret/)
    assert.equal(await page.count('[role=tabpanel] .draft-suggestion button'), 2)
    const { overflow } = await page.layout()
    assert.ok(overflow <= 1, `siden ruller sidelengs (${overflow} px)`)
    await page.screenshot('utkast-nytt-forslag')
    await page.tap('.draft-suggestion button', 'Behold gammel')
    await page.waitFor(() => !document.querySelector('.draft-suggestion'), [])
    assert.deepEqual(await stored(), before)
    assert.equal(await focusedId(), `${id}-instruction`)

    await ask()
    const second = await suggestion()
    assert.notEqual(second, first, 'neste klikk gir et annet forslag')
    await page.tap('.draft-suggestion button', 'Bruk')
    await page.waitFor(() => !document.querySelector('.draft-suggestion'), [])
    const after = await stored()
    const changed = after.checkpoints.find((cp) => cp.id === id)
    const old = before.checkpoints.find((cp) => cp.id === id)
    assert.notDeepEqual(changed, old)
    assert.deepEqual([changed.id, changed.status, changed.position], [old.id, old.status, old.position])
    assert.deepEqual(after.checkpoints.filter((cp) => cp.id !== id), before.checkpoints.filter((cp) => cp.id !== id))
    assert.deepEqual({ ...after, checkpoints: null }, { ...before, checkpoints: null })
  })

  step('forslaget kan ikke brukes når posten er endret imens', async () => {
    const id = await page.run(() => document.querySelector('[role=tabpanel] .draft-card input[id$="-title"]').id.replace(/-title$/, ''))
    await page.fill(`[id="${id}-instruction"]`, 'Gjør posten lettere')
    await page.tap('button', 'Nytt forslag', { within: '.draft-card', withinText: (await stored()).checkpoints.find((cp) => cp.id === id).title })
    await page.waitFor(() => document.querySelector('.draft-suggestion'), [], { message: 'forslaget' })
    await page.waitForText('Forslaget er klart.')
    await page.fill(`[id="${id}-title"]`, 'Endret for hånd')
    await page.waitForText('Posten er endret siden du ba om forslaget. Be om et nytt.')
    assert.equal(await page.run(() => [...document.querySelectorAll('.draft-suggestion button')].find((b) => b.textContent === 'Bruk').disabled), true)
    await page.tap('.draft-suggestion button', 'Behold gammel')
    await page.waitFor(() => !document.querySelector('.draft-suggestion'), [])
    assert.equal((await stored()).checkpoints.find((cp) => cp.id === id).title, 'Endret for hånd')
  })

  step('forslaget til en post som fjernes, kan ikke brukes og kan lukkes', async () => {
    const post = (await stored()).checkpoints.at(-1)
    await page.fill(`[id="${post.id}-instruction"]`, 'Flytt posten litt')
    await page.tap('button', 'Nytt forslag', { within: '.draft-card', withinText: post.title })
    await page.waitFor((x) => document.getElementById(`${x}-instruction`)?.closest('.draft-card').querySelector('.draft-suggestion'), [post.id], { message: 'forslaget' })
    page.acceptDialogs = true
    await page.tap(`button[aria-label="Fjern posten «${post.title}»"]`, 'Fjern')
    await page.waitFor(() => document.querySelector('.draft-orphan'), [], { message: 'meldingen om slettet post' })
    assert.match(await page.run(() => document.querySelector('.draft-orphan').innerText), /Posten finnes ikke lenger\./)
    assert.ok(!(await stored()).checkpoints.some((cp) => cp.id === post.id))
    await page.tap('.draft-orphan button', 'Lukk')
    await page.waitFor(() => !document.querySelector('.draft-orphan'), [], { message: 'at meldingen lukkes' })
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

  step('hemmelig destinasjon i turnavnet gir et varsel, men Publiser kan fortsatt trykkes', async () => {
    await page.run(() => {
      const stored = JSON.parse(localStorage.getItem('tripbuilder-draft-v1'))
      stored.draft.checkpoints = stored.draft.checkpoints.slice(0, 4)
      stored.draft.trip.destination_revealed = false
      stored.draft.trip.destination = 'Praha'
      localStorage.setItem('tripbuilder-draft-v1', JSON.stringify(stored))
    })
    await reload('Turen')
    const warnings = () => page.run(() => [...document.querySelectorAll('.draft-status .draft-warning li')].map((li) => li.textContent))
    assert.deepEqual(await warnings(), [])
    await page.fill('#trip-name', 'Helg i Praha')
    await page.waitFor(() => document.querySelector('.draft-status .draft-warning li'), [])
    const [first, ...rest] = await warnings()
    assert.equal(rest.length, 0)
    assert.match(first, /^Turnavnet:/)
    assert.match(first, /Praha/)
    assert.equal(await page.run(() => document.querySelector('.draft-status .draft-warning').getAttribute('role')), 'status')
    assert.equal(await publishEnabled(page), true)
    assert.equal(await page.run(() => /ting må rettes/.test(document.querySelector('.draft-status').textContent)), false)
    await page.fill('#trip-name', 'Helg med gjengen')
    await page.waitFor(() => !document.querySelector('.draft-status .draft-warning'), [])
    assert.equal(await publishEnabled(page), true)
  })
})
