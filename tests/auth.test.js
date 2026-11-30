import test from 'node:test'
import assert from 'node:assert/strict'
import { authErrorMessage, displayNameFromEmail, organizerTrips, validateEmail } from '../src/lib/auth.js'

test('gyldig e-post gir ingen feil', () => {
  assert.equal(validateEmail('kari@eksempel.no'), '')
  assert.equal(validateEmail('  ola.nordmann+tur@post.example.com  '), '')
})

test('tom e-post gir egen feil', () => {
  assert.equal(validateEmail(''), 'Skriv inn e-postadressen din.')
  assert.equal(validateEmail('   '), 'Skriv inn e-postadressen din.')
  assert.equal(validateEmail(undefined), 'Skriv inn e-postadressen din.')
})

test('e-post uten @ eller domene avvises', () => {
  for (const bad of ['kari', 'kari@', '@eksempel.no', 'kari@eksempel', 'ka ri@eksempel.no', `${'a'.repeat(250)}@e.no`]) {
    assert.match(validateEmail(bad), /Sjekk e-postadressen/, bad)
  }
})

test('for mange forsøk gir norsk melding', () => {
  assert.match(authErrorMessage({ status: 429, message: 'email rate limit exceeded' }), /for mange lenker/)
  assert.match(authErrorMessage({ code: 'over_email_send_rate_limit', message: 'x' }), /for mange lenker/)
})

test('nettfeil gir norsk melding', () => {
  assert.match(authErrorMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }), /Fikk ikke kontakt/)
  assert.match(authErrorMessage(new TypeError('Failed to fetch')), /Fikk ikke kontakt/)
})

test('ugyldig e-post og utløpt lenke gir egne meldinger', () => {
  assert.match(authErrorMessage({ code: 'email_address_invalid', message: 'Email address "x" is invalid' }), /Sjekk e-postadressen/)
  assert.match(authErrorMessage({ code: 'otp_expired', message: 'Email link is invalid or has expired' }), /utløpt/)
})

test('ukjent feil gir generell melding uten tekniske ord', () => {
  assert.equal(authErrorMessage({ message: 'Database error saving new user' }), 'Noe gikk galt. Prøv igjen om litt.')
  assert.equal(authErrorMessage(null), '')
})

test('visningsnavn er delen før @, ellers Arrangør', () => {
  assert.equal(displayNameFromEmail('kari@eksempel.no'), 'kari')
  assert.equal(displayNameFromEmail('@eksempel.no'), 'Arrangør')
  assert.equal(displayNameFromEmail(''), 'Arrangør')
  assert.equal(displayNameFromEmail(`${'a'.repeat(51)}@eksempel.no`), 'Arrangør')
  assert.equal(displayNameFromEmail(`${'a'.repeat(50)}@eksempel.no`), 'a'.repeat(50))
})

test('visningsnavn teller tegn, ikke UTF-16-enheter (som SQL)', () => {
  const fifty = `${'a'.repeat(49)}😀` // 50 tegn, 51 UTF-16-enheter
  assert.equal(displayNameFromEmail(`${fifty}@eksempel.no`), fifty)
  assert.equal(displayNameFromEmail(`${'😀'.repeat(51)}@eksempel.no`), 'Arrangør')
})

test('organizerTrips gir bare arrangørturer, nyeste først', () => {
  const rows = [
    { role: 'participant', trips: { id: 'p', created_at: '2026-11-29T10:00:00Z' } },
    { role: 'organizer', trips: { id: 'gammel', created_at: '2026-11-01T10:00:00Z' } },
    { role: 'organizer', trips: null },
    { role: 'organizer', trips: { id: 'ny', created_at: '2026-11-28T10:00:00Z' } },
    { role: 'organizer', trips: { id: 'midt', created_at: '2026-11-15T10:00:00Z' } },
  ]
  assert.deepEqual(organizerTrips(rows).map((t) => t.id), ['ny', 'midt', 'gammel'])
  assert.deepEqual(organizerTrips([]), [])
  assert.deepEqual(organizerTrips(null), [])
})
