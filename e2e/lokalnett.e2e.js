// En telefon som åpner appen fra PC-en over lokalnettet (http://192.168…) får ikke crypto.randomUUID, fordi nettleseren
// bare gir den i en sikker kontekst. Testen fjerner funksjonen før appen lastes, og gjør det som krasjet før reserven
// i src/lib/uuid.js: innsending, bilde i galleriet og ny programpost i demo.
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { startSession, stepWith } from './harness.js'
import { closeReceipt, openAdmin, sendProof, waitForStatus } from './actions.js'

const WITHOUT_UUID = 'delete Crypto.prototype.randomUUID; window.__utenRandomUUID = typeof crypto.randomUUID === "undefined"'

describe('over http på lokalnettet (uten crypto.randomUUID)', () => {
  let session
  let participant
  let organizer
  const step = stepWith(it, () => session)

  before(async () => {
    session = await startSession()
    participant = session.pages[0]
    await participant.send('Page.addScriptToEvaluateOnNewDocument', { source: WITHOUT_UUID })
    await session.enterAs(participant, 'participant')
  })
  after(() => session?.close())

  step('nettleseren mangler randomUUID, og appen har lagt til en reserve', async () => {
    const state = await participant.run(() => ({ missing: window.__utenRandomUUID, now: typeof crypto.randomUUID, id: crypto.randomUUID() }))
    assert.equal(state.missing, true, 'testen fjernet ikke funksjonen')
    assert.equal(state.now, 'function')
    assert.match(state.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  step('deltakeren sender inn et bildebevis', async () => {
    const trip = await participant.db()
    const userId = await participant.run(() => sessionStorage.getItem('tripbuilder-user-v2'))
    const team = trip.members.find((m) => m.user_id === userId).team_id
    const post = trip.checkpoints.find((c) => c.status !== 'deactivated' && !c.requires_location
      && !trip.submissions.some((s) => s.team_id === team && s.checkpoint_id === c.id && s.status !== 'rejected'))
    assert.ok(post, 'prøveturen skal ha en åpen post laget ikke har sendt inn')
    await participant.goto('/t/provetur/kart')
    await sendProof(participant, post.title, 'Sendt over lokalnettet')
    await closeReceipt(participant)
    await waitForStatus(participant, 'Sendt over lokalnettet', 'pending')
  })

  step('deltakeren legger et bilde i galleriet', async () => {
    await participant.goto('/t/provetur/bilder')
    const before = await participant.count('.photo-card')
    await participant.attachImage('.upload-button input', 0, 'lokalnett')
    await participant.waitFor((n) => document.querySelectorAll('.photo-card').length === n, [before + 1], { message: 'det nye bildet' })
  })

  step('arrangøren legger til en programpost', async () => {
    organizer = await session.newPage()
    await organizer.send('Page.addScriptToEvaluateOnNewDocument', { source: WITHOUT_UUID })
    await session.enterAs(organizer, 'organizer')
    await openAdmin(organizer, 'Program')
    await organizer.tap('.admin-actions button', '+ Programpost')
    await organizer.fill('#event-title', 'Kaffe over lokalnettet')
    await organizer.tap('.form-stack button', 'Legg til')
    await organizer.waitFor((title) => JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).program.some((item) => item.title === title), ['Kaffe over lokalnettet'], { message: 'den nye programposten' })
    assert.equal(await organizer.run(() => window.__utenRandomUUID), true)
  })

  step('ingen konsollfeil og ingen uventede forespørsler ut', () => {
    assert.deepEqual(session.errors, [])
    assert.deepEqual(session.unexpectedHosts(), [])
  })
})
