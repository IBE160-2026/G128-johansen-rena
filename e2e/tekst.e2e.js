// Mikroteksten mot «Voice and Tone» i EXPERIENCE.md: ingen tekniske ord og ingen engelsk i det brukeren leser,
// og ikke utropstegn på alt. Testene finner bare det de er bedt om å lete etter. De erstatter ikke en lesing.
import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { startSession, stepWith } from './harness.js'
import { createDraft, publish } from './actions.js'

/** Ord vi ikke vil vise brukeren (EXPERIENCE.md: «Tekniske ord som JSON, API og geofencing»). */
const FORBIDDEN = [/\bJSON\b/, /\bAPI\b/i, /geofenc/i, /\bundefined\b/, /\bnull\b/, /\bNaN\b/, /\[object /, /\b404\b/, /\bpending\b/i, /\bapproved\b/i, /\brejected\b/i, /\bsubmission\b/i, /\bcheckpoint\b/i, /\bloading\b/i, /\berror\b/i, /\bexception\b/i, /status:/i, /\bgenerering fullført\b/i, /supabase/i, /edge function/i, /\bRLS\b/, /\bRPC\b/]
const MAX_EXCLAMATIONS = 1

describe('mikrotekst (Voice and Tone)', () => {
  let session
  let page
  const step = stepWith(it, () => session)

  before(async () => { session = await startSession(); page = session.pages[0] })
  after(() => session?.close())

  /** Teksten brukeren ser, og teksten skjermleseren leser (aria-label og alt). */
  const readable = () => page.run(() => {
    const labels = [...document.querySelectorAll('[aria-label],img[alt],[title]')].map((e) => e.getAttribute('aria-label') || e.getAttribute('alt') || e.getAttribute('title'))
    return `${document.body.innerText}\n${labels.join('\n')}`
  })

  async function scan(name) {
    const text = await readable()
    const found = FORBIDDEN.filter((pattern) => pattern.test(text)).map(String)
    assert.deepEqual(found, [], `${name}: tekniske ord i teksten`)
    const exclamations = (text.match(/!/g) ?? []).length
    assert.ok(exclamations <= MAX_EXCLAMATIONS, `${name}: ${exclamations} utropstegn`)
  }
  const visit = async (path, ready, name) => {
    await page.goto(path)
    await page.waitFor((s) => document.querySelector(s), [ready])
    await scan(name)
  }

  step('deltakersidene', async () => {
    await page.goto('/t/provetur')
    await page.waitFor(() => document.querySelector('#demo-member'), [])
    await scan('velkomst')
    await session.enterAs(page, 'participant')
    for (const [path, ready, name] of [['', '.page-content h1', 'hjem'], ['/program', '.timeline-item', 'program'], ['/kart', '.checkpoint-card', 'kart'], ['/ledertavle', '.leader-row', 'ledertavle'], ['/laget', '.team-banner', 'laget'], ['/bilder', '.upload-button', 'bilder']]) {
      await visit(`/t/provetur${path}`, ready, name)
    }
    await page.tap('.avatar')
    await page.waitFor(() => document.querySelector('[role=dialog]'), [], { message: 'kontovinduet' })
    await scan('kontovinduet')
    await page.press('Escape')
    await page.waitFor(() => !document.querySelector('[role=dialog]'), [], { message: 'at kontovinduet lukkes' })
  })

  step('innsendingsvinduet og kvitteringen', async () => {
    await page.goto('/t/provetur/kart')
    await page.tap('.checkpoint-bottom button', 'Send bilde')
    await page.waitFor(() => document.querySelector('[role=dialog]'), [])
    await scan('innsending')
  })

  step('arrangørsidene', async () => {
    await page.setRole('demo-admin')
    await visit('/t/provetur', '.page-heading', 'hjem-arrangor')
    for (const tab of ['Oversikt', 'Program', 'Rebusposter', 'Lag', 'Innsendinger']) {
      await page.goto('/t/provetur/admin')
      await page.tap('.admin-tabs button', tab)
      await scan(`admin-${tab}`)
    }
  })

  step('Ny tur, utkast og deling', async () => {
    await visit('/mine-turer', '.trip-list', 'mine-turer')
    await visit('/ny-tur', '.new-trip-form', 'ny-tur')
    // Beskrivelsen peker på den faste teksten, og også på hintet når det vises. Alle id-ene må finnes.
    const describedBy = () => page.run(() => {
      const ids = (document.querySelector('#nytur-description').getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
      return { ids, missing: ids.filter((id) => !document.getElementById(id)) }
    })
    const plain = await describedBy()
    assert.ok(plain.ids.includes('nytur-description-help'), `aria-describedby: ${plain.ids.join(' ')}`)
    assert.deepEqual(plain.missing, [], 'aria-describedby peker på id-er som ikke finnes')
    await page.fill('#nytur-description', 'For kort')
    await page.tap('.new-trip-form button', 'Lag utkast')
    await page.waitFor(() => document.querySelector('#nytur-description-hint'), [], { message: 'hintet om for kort beskrivelse' })
    const withHint = await describedBy()
    assert.ok(withHint.ids.includes('nytur-description-hint') && withHint.ids.includes('nytur-description-help'), `aria-describedby: ${withHint.ids.join(' ')}`)
    assert.deepEqual(withHint.missing, [], 'aria-describedby peker på id-er som ikke finnes')
    await page.fill('#nytur-description', '')
    await createDraft(page, { participants: 2, teams: 1, posts: 1 })
    for (const tab of ['Turen', 'Program', 'Poster', 'Lag', 'Poeng', 'Tema']) {
      await page.tap('[role=tab]', tab)
      await scan(`utkast-${tab}`)
    }
    const { slug } = await publish(page)
    await scan('del')
    await visit(`/t/${slug}/admin`, '.admin-tabs', 'admin-publisert')
  })

  step('feiltilstanden i Ny tur', async () => {
    await page.goto('/ny-tur?mock=feil')
    const date = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
    const fields = { destination: 'Budapest', start_date: date(30), end_date: date(31), participant_count: '4', team_count: '', post_count: '', description: 'En blåtur med rebus, middag og byvandring for hele gjengen.' }
    for (const [name, value] of Object.entries(fields)) await page.fill(`#nytur-${name}`, value)
    await page.tap('.new-trip-form button', 'Lag utkast')
    await page.waitFor(() => document.querySelector('[role=alert]'), [], { timeout: 15000, message: 'feilteksten' })
    await scan('feil-ny-tur')
  })
})
