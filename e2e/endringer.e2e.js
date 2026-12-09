// Epic 4 og 5 på tvers av storyene, med deltaker og arrangør i hver sin fane. Så funn 4-A fra retrospektivet: en
// innsending som tar tid, skal ikke overskrive det en annen fane lagrer imens. Til slutt fjerner arrangøren deltakeren
// fanen spiller (spec-deltaker-dubletter).
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { startSession, stepWith } from './harness.js'
import { closeReceipt, decide, leaderboard, openAdmin, postCard, saveAnnouncement, sendProof, tapInRow, waitForPostCard, waitForStatus } from './actions.js'

describe('endringer mellom to faner (Epic 4 og 5)', () => {
  let session
  let p
  let o
  let me
  let oldTeam
  let newTeam
  let post // åpen post uten geolås
  const step = stepWith(it, () => session)
  const participantAt = async (path) => { await p.front(); await p.goto(`/t/provetur${path}`) }
  const teamLine = () => p.run(() => document.querySelector('.team-banner .muted')?.textContent ?? null)
  const removeText = (name, details, team) => `Fjerne ${name} (${details}) fra turen? Laget ${team} beholder poengene og innsendingene. I demoen kommer ${name} tilbake når demoen nullstilles (Nullstill under Oversikt).`
  /** Lagvalget i raden. Etiketten har detaljene etter navnet, så like navn kan skilles. */
  const teamSelect = (name) => `select[aria-label^="Lag for ${name} ("]`
  const teamNameOf = async (id) => (await o.db()).teams.find((t) => t.id === id).name
  /** Arrangøren trykker «Fjern» i raden og bekrefter. Gir teksten i bekreftelsen. */
  async function removeInAdmin(member) {
    await openAdmin(o, 'Lag')
    o.dialogs.length = 0
    await tapInRow(o, member.display_name, 'Fjern')
    await o.waitFor((id) => !JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).members.some((m) => m.id === id), [member.id], { message: `at ${member.display_name} fjernes` })
    return o.dialogs
  }

  before(async () => {
    session = await startSession()
    p = session.pages[0]
    await session.enterAs(p, 'participant')
    const trip = await p.db()
    const userId = await p.run(() => sessionStorage.getItem('tripbuilder-user-v2'))
    me = trip.members.find((m) => m.user_id === userId)
    oldTeam = trip.teams.find((t) => t.id === me.team_id)
    newTeam = trip.teams.find((t) => t.id !== me.team_id)
    post = trip.checkpoints.find((c) => !c.requires_location)
    o = await session.newPage()
    await session.enterAs(o, 'organizer')
  })
  after(() => session?.close())

  step('4.2 og 4.3: ledertavlen oppdateres selv og melder ny stilling', async () => {
    await participantAt('/kart')
    await sendProof(p, post.title, 'Første bevis')
    await closeReceipt(p)
    await participantAt('/ledertavle')
    await p.waitFor(() => document.querySelector('.leader-row'), [])
    const live = () => p.run(() => document.querySelector('.surface [aria-live=polite]').textContent)
    assert.equal(await live(), '', 'ingen melding ved første visning')
    await openAdmin(o, 'Innsendinger')
    await decide(o, 'Første bevis', 'Godkjenn')
    await waitForStatus(o, 'Første bevis', 'approved')
    await p.front()
    await p.waitFor((name) => document.querySelector('.leader-row').innerText.includes(name), [oldTeam.name], { message: 'at laget går opp på 1. plass' })
    await p.waitFor(() => document.querySelector('.surface [aria-live=polite]').textContent.includes('Stillingen er oppdatert'), [])
  })

  step('4.2: dra ned henter poengene på nytt', async () => {
    await p.run(() => {
      const data = JSON.parse(localStorage.getItem('tripbuilder-demo-v2'))
      data.teams[1].name = 'Dratest' // lagret uten signal, så bare en ny henting viser det
      localStorage.setItem('tripbuilder-demo-v2', JSON.stringify(data))
      scrollTo(0, 0)
    })
    await p.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const touch = (type, y) => p.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] })
    await touch('touchStart', 420)
    for (const y of [460, 500, 540, 580]) await touch('touchMove', y)
    await touch('touchEnd')
    await p.waitForText('Dratest')
    await p.send('Emulation.setTouchEmulationEnabled', { enabled: false })
  })

  step('funn 6: Laget viser bildebeviset for eget lag, og det åpnes i stort format', async () => {
    // en innsending fra et annet lag (skal ikke vises) og en uten bilde (slettet etter 30 dager)
    // skrives fra arrangørfanen, så deltakerfanen får en storage-hendelse og henter turen på nytt
    const extra = await o.run((other, mine, postId) => {
      const data = JSON.parse(localStorage.getItem('tripbuilder-demo-v2'))
      const base = { trip_id: data.trip.id, checkpoint_id: postId, status: 'pending', created_at: new Date().toISOString(), url: null, storage_path: null }
      data.submissions.push({ ...base, id: 'funn6-annet-lag', team_id: other, note: 'Annet lags bevis' }, { ...base, id: 'funn6-uten-bilde', team_id: mine, note: 'Bevis uten bilde' })
      localStorage.setItem('tripbuilder-demo-v2', JSON.stringify(data))
      return ['funn6-annet-lag', 'funn6-uten-bilde']
    }, newTeam.id, oldTeam.id, post.id)
    await participantAt('/laget')
    await p.waitFor(() => document.querySelector('.team-proof') && document.body.innerText.includes('Bevis uten bilde'), [], { message: 'bildebeviset under Laget' })
    const db = await p.db()
    const own = db.submissions.filter((s) => s.team_id === oldTeam.id)
    const shown = await p.run(() => document.querySelectorAll('.submission-list .submission-item').length)
    assert.equal(shown, own.length, 'bare eget lags innsendinger vises')
    assert.ok(!(await p.run(() => document.body.innerText.includes('Annet lags bevis'))), 'et annet lags innsending vises ikke')
    assert.equal(await p.run(() => document.querySelectorAll('.team-proof').length), 1, 'bare innsendingen med bilde har bildeknapp')
    assert.ok(await p.run(() => document.body.innerText.includes('Bildebevis mangler eller er slettet etter 30 dager.')), 'teksten for manglende bilde')
    const fits = () => p.run(() => [...document.querySelectorAll('.submission-item')].every((row) => {
      const box = row.getBoundingClientRect()
      return [...row.querySelectorAll('.team-proof, .status')].every((el) => el.getBoundingClientRect().right <= box.right + 0.5)
    }))
    for (const width of [390, 360, 320]) { // også smale telefoner (iPhone SE og mange Android-modeller)
      await p.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true })
      assert.ok((await p.layout()).overflow <= 0, `ingen sideveis rulling på ${width} px`)
      assert.ok(await fits(), `bildeknappen og statusen holder seg inne i raden på ${width} px`)
    }
    await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    const label = await p.run(() => document.querySelector('.team-proof').getAttribute('aria-label'))
    assert.equal(label, `Vis bildebeviset for ${post.title} i stort format`)
    await p.tap('.team-proof')
    await p.waitFor((title) => document.querySelector('.photo-modal img')?.alt === `Lagets innsendte bildebevis for ${title}`, [post.title], { message: 'bildet i stort format' })
    await p.tap('.photo-modal .modal-close')
    await p.waitFor(() => !document.querySelector('.photo-modal'), [], { message: 'at vinduet lukkes' })
    await o.run((ids) => { // de neste stegene skal se turen som før
      const data = JSON.parse(localStorage.getItem('tripbuilder-demo-v2'))
      data.submissions = data.submissions.filter((s) => !ids.includes(s.id))
      localStorage.setItem('tripbuilder-demo-v2', JSON.stringify(data))
    }, extra)
  })

  step('en fane oppdateres når lagringen endres, også uten signal', async () => {
    await participantAt('')
    await p.waitFor(() => document.querySelector('.page-heading'), [])
    // Signalet kan komme før de nye dataene er synlige. Da må nettleserens melding om lagringen holde.
    await o.run(() => {
      const data = JSON.parse(localStorage.getItem('tripbuilder-demo-v2'))
      data.trip.announcement = 'Uten signal'
      localStorage.setItem('tripbuilder-demo-v2', JSON.stringify(data))
    })
    await p.waitForText('Uten signal', { timeout: 3000 })
  })

  step('4.1: en flyttet deltaker ser nytt lag, og innsendingen blir hos det gamle', async () => {
    await openAdmin(o, 'Lag')
    await o.fill(teamSelect(me.display_name), newTeam.id)
    await o.waitFor((id, team) => JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).members.find((m) => m.id === id).team_id === team, [me.id, newTeam.id])
    const teamName = (await o.db()).teams.find((t) => t.id === newTeam.id).name
    await participantAt('/laget')
    await p.waitFor((name) => document.querySelector('.team-banner .h3')?.textContent.includes(name), [teamName])
    assert.equal((await p.db()).submissions.find((s) => s.note === 'Første bevis').team_id, oldTeam.id)
  })

  step('fjern: arrangøren fjerner en annen deltaker, og hen forsvinner fra lagsiden', async () => {
    const other = (await o.db()).members.find((m) => m.team_id === newTeam.id && m.id !== me.id)
    await participantAt('/laget')
    await p.waitFor((name) => document.querySelector('.team-banner .muted')?.textContent.includes(name), [other.display_name], { message: `${other.display_name} på lagsiden` })
    const dialogs = await removeInAdmin(other)
    assert.deepEqual(dialogs, [removeText(other.display_name, '0 innsendinger', await teamNameOf(newTeam.id))])
    assert.equal(await o.count(teamSelect(other.display_name)), 0, 'raden er borte i Admin')
    await p.front()
    await p.waitFor((name) => { const line = document.querySelector('.team-banner .muted')?.textContent; return line && !line.includes(name) }, [other.display_name], { message: `at ${other.display_name} forsvinner fra lagsiden` })
    assert.ok((await teamLine()).includes(me.display_name), 'deltakeren fanen spiller, er fortsatt med')
  })

  step('5.1 og 5.4: ugyldig endring avvises, gyldig endring når deltakeren', async () => {
    const event = (await o.db()).program[0]
    await participantAt('')
    await p.waitFor(() => document.querySelector('.page-heading'), [])
    assert.ok(!(await p.text()).includes('Programmet er oppdatert'), 'ingen banner før endring')
    await openAdmin(o, 'Program')
    await tapInRow(o, event.title, 'Rediger')
    await o.fill('#event-title', '')
    await o.tap('.form-stack button', 'Lagre endringer')
    await o.waitFor(() => document.querySelector('#event-title[aria-invalid=true]'), [], { message: 'feil ved tittelfeltet' })
    assert.equal((await o.db()).program.find((e) => e.id === event.id).title, event.title)
    await o.fill('#event-title', 'Ny restaurant')
    await o.tap('.form-stack button', 'Lagre endringer')
    await o.waitForText('Deltakerne ser endringen nå')
    await p.front()
    await p.waitForText('Programmet er oppdatert')
  })

  step('5.1: nye poeng gjelder lag som har løst posten', async () => {
    await openAdmin(o, 'Rebusposter')
    await tapInRow(o, post.title, 'Rediger')
    await o.fill('#task-points', '77')
    await o.tap('.form-stack button', 'Lagre endringer')
    await o.waitForText('Deltakerne ser endringen nå')
    await participantAt('/ledertavle')
    await p.waitFor((name) => [...document.querySelectorAll('.leader-row')].some((r) => r.innerText.includes(name) && r.querySelector('.score').innerText.startsWith('77')), [oldTeam.name])
  })

  step('5.2: en ny post kan sendes inn på', async () => {
    await openAdmin(o, 'Rebusposter')
    await o.tap('.admin-actions button', '+ Post')
    for (const [id, value] of [['task-title', 'Ekstrapost'], ['task-description', 'Ta et lagbilde'], ['task-points', '5'], ['task-lat', '47.4979'], ['task-lng', '19.0402']]) await o.fill(`#${id}`, value)
    await o.run(() => { const box = document.querySelector('#task-requires'); if (box.checked) box.click() })
    await o.tap('.form-stack button', 'Legg til post')
    await o.waitFor(() => JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).checkpoints.some((c) => c.title === 'Ekstrapost'), [])
    await participantAt('/kart')
    await waitForPostCard(p, 'Ekstrapost', 'Send bilde')
  })

  step('5.3: deaktivering stenger posten uten å fjerne poeng', async () => {
    await participantAt('/ledertavle')
    await p.waitFor(() => document.querySelector('.leader-row'), [])
    const before = await leaderboard(p)
    await openAdmin(o, 'Rebusposter')
    const buttons = await o.run((title) => [...[...document.querySelectorAll('.admin-row')].find((r) => r.textContent.includes(title)).querySelectorAll('button')].map((b) => b.textContent), post.title)
    assert.ok(!buttons.includes('Slett'), 'en post med innsendinger kan ikke slettes')
    await tapInRow(o, post.title, 'Deaktiver')
    await o.waitForText('Aktiver igjen')
    await p.front()
    assert.deepEqual(await leaderboard(p), before)
    await participantAt('/kart')
    await waitForPostCard(p, post.title, 'Deaktivert')
    await openAdmin(o, 'Rebusposter')
    await tapInRow(o, post.title, 'Aktiver igjen')
    await o.waitFor((id) => JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).checkpoints.find((c) => c.id === id).status === 'active', [post.id])
  })

  describe('treg innsending (funn 4-A)', () => {
    /** Holder bildebehandlingen igjen til `release` kalles, så testen styrer tidsvinduet selv. */
    const holdImageProcessing = () => p.run(() => {
      const RealImage = window.Image
      const held = []
      window.Image = function HeldImage() {
        const image = new RealImage()
        let handler = null
        image.addEventListener('load', () => held.push(() => handler?.()))
        Object.defineProperty(image, 'onload', { set: (f) => { handler = f }, get: () => handler })
        return image
      }
      window.__held = held
      window.__release = () => { window.Image = RealImage; held.splice(0).forEach((resume) => resume()) }
    })
    async function startSlowSubmission(note) {
      await participantAt('/kart')
      await holdImageProcessing()
      await sendProof(p, 'Ekstrapost', note)
      await p.waitFor(() => window.__held.length > 0, [], { message: 'at bildebehandlingen venter' })
    }
    const release = async () => { await p.front(); await p.run(() => window.__release()) }
    const saved = async (note) => (await p.db()).submissions.some((s) => s.note === note)

    step('arrangørens beskjed overlever', async () => {
      await saveAnnouncement(o, 'Før sending')
      await startSlowSubmission('Treg sending')
      await saveAnnouncement(o, 'Møt ved broa nå')
      await release()
      await closeReceipt(p)
      assert.equal((await p.db()).trip.announcement, 'Møt ved broa nå')
      assert.ok(await saved('Treg sending'))
    })

    step('en post som deaktiveres underveis, avviser innsendingen og beholder skjemaet', async () => {
      // gjør «Ekstrapost» ledig igjen ved å avvise den første innsendingen
      await openAdmin(o, 'Innsendinger')
      await decide(o, 'Treg sending', 'Avvis')
      await waitForStatus(o, 'Treg sending', 'rejected')
      await startSlowSubmission('Deaktiveres underveis')
      await openAdmin(o, 'Rebusposter')
      await tapInRow(o, 'Ekstrapost', 'Deaktiver')
      await o.waitFor(() => JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).checkpoints.find((c) => c.title === 'Ekstrapost').status === 'deactivated', [])
      await release()
      await p.waitFor(() => document.querySelector('.modal [role=alert]')?.textContent.includes('deaktivert'), [])
      assert.ok(!(await saved('Deaktiveres underveis')))
      assert.equal((await p.db()).checkpoints.find((c) => c.title === 'Ekstrapost').status, 'deactivated')
      assert.equal(await p.run(() => document.querySelector('#submission-note').value), 'Deaktiveres underveis')
      assert.ok(await p.run(() => Boolean(document.querySelector('.submission-preview'))), 'bildet står')
    })

    step('en godkjenning gjort underveis overlever', async () => {
      await openAdmin(o, 'Rebusposter')
      await tapInRow(o, 'Ekstrapost', 'Aktiver igjen')
      await o.waitFor(() => JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).checkpoints.find((c) => c.title === 'Ekstrapost').status === 'active', [])
      // en ventende innsending som arrangøren kan godkjenne mens den neste behandles
      const other = (await p.db()).checkpoints.find((c) => !c.requires_location && c.id !== post.id && c.title !== 'Ekstrapost')
      await participantAt('/kart')
      assert.match(await postCard(p, other.title), /Send bilde/)
      await sendProof(p, other.title, 'Godkjennes underveis')
      await closeReceipt(p)
      await startSlowSubmission('Sendes mens en annen godkjennes')
      await openAdmin(o, 'Innsendinger')
      await decide(o, 'Godkjennes underveis', 'Godkjenn')
      await waitForStatus(o, 'Godkjennes underveis', 'approved')
      await release()
      await closeReceipt(p)
      await waitForStatus(p, 'Godkjennes underveis', 'approved')
      await waitForStatus(p, 'Sendes mens en annen godkjennes', 'pending')
    })
  })

  step('fjern: deltakeren fanen spiller fjernes, beholder bildet og innsendingene, og fanen går tilbake til rollevalget', async () => {
    await participantAt('/bilder')
    await p.attachImage('.upload-button input', 0, 'fjernes')
    await p.waitFor(() => document.querySelector('.photo-card img')?.naturalWidth > 0, [], { message: 'bildet i galleriet' })
    await p.waitFor(() => JSON.parse(localStorage.getItem('tripbuilder-demo-v2')).photos.length > 0, [], { message: 'at bildet er lagret' })
    const stored = await o.db()
    const mine = stored.submissions.filter((s) => s.submitted_by === me.user_id).length
    assert.ok(mine > 1, 'deltakeren har sendt inn mer enn én gang (teksten under har flertall)')
    const team = await teamNameOf(stored.members.find((m) => m.id === me.id).team_id)
    const dialogs = await removeInAdmin(me)
    assert.deepEqual(dialogs, [removeText(me.display_name, `${mine} innsendinger`, team)])
    const kept = await o.db()
    assert.deepEqual(kept.submissions, stored.submissions, 'laget beholder innsendingene og poengene')
    assert.deepEqual(kept.photos, stored.photos, 'bildet blir liggende')
    await o.goto('/t/provetur/bilder')
    await o.waitFor(() => document.querySelector('.photo-card span')?.textContent === 'Tidligere deltaker', [], { message: '«Tidligere deltaker» i galleriet' })
    await p.front()
    await p.waitFor(() => document.querySelector('#demo-member') && !document.querySelector('.app-shell'), [], { message: 'velkomstsiden med rollevalget' })
    assert.equal(await p.run(() => sessionStorage.getItem('tripbuilder-user-v2')), null, 'rollen er glemt i fanen')
  })

  step('ingen konsollfeil og ingen uventede forespørsler ut', () => {
    assert.deepEqual(session.errors, [])
    assert.deepEqual(session.unexpectedHosts(), [])
  })
})
