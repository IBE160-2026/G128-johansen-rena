import test from 'node:test'
import assert from 'node:assert/strict'
import { REMOVE_TEXTS, TEAM_COLORS, memberCounts, memberDetails, moveMember, removeMember, removeQuestion, teamColorToken } from '../src/lib/teams.js'
import { standings } from '../src/lib/scoring.js'

const teams = [{ id: 'a', name: 'A', color: 'team-1' }, { id: 'b', name: 'B', color: 'team-2' }, { id: 'c', name: 'C' }]
const members = [{ id: 'm1', team_id: 'a' }, { id: 'm2', team_id: 'a' }, { id: 'm3', team_id: 'b' }, { id: 'm4', team_id: null }]

test('flytt til annet lag oppdaterer bare den deltakeren', () => {
  const result = moveMember(members, 'm1', 'b', teams)
  assert.equal(result.changed, true)
  assert.deepEqual(result.members.map((m) => m.team_id), ['b', 'a', 'b', null])
  assert.equal(members[0].team_id, 'a') // originalen endres ikke
})

test('flytt til «uten lag» med null og tom streng', () => {
  assert.equal(moveMember(members, 'm1', null, teams).members[0].team_id, null)
  assert.equal(moveMember(members, 'm1', '', teams).members[0].team_id, null)
})

test('samme lag endrer ingenting og gir samme liste', () => {
  const result = moveMember(members, 'm1', 'a', teams)
  assert.equal(result.changed, false)
  assert.equal(result.members, members)
  assert.equal(moveMember(members, 'm4', null, teams).changed, false)
  assert.equal(moveMember([{ id: 'x' }], 'x', null, teams).changed, false) // mangler team_id regnes som uten lag
})

test('ukjent lag og ukjent deltaker avvises uten endring', () => {
  const noTeam = moveMember(members, 'm1', 'finnes-ikke', teams)
  assert.deepEqual([noTeam.changed, noTeam.error, noTeam.members], [false, 'Fant ikke laget.', members])
  const noMember = moveMember(members, 'zzz', 'a', teams)
  assert.deepEqual([noMember.changed, noMember.error], [false, 'Fant ikke deltakeren.'])
})

test('tomme lister gir ikke krasj', () => {
  assert.equal(moveMember(undefined, 'm1', 'a', undefined).error, 'Fant ikke deltakeren.')
  assert.equal(moveMember([], 'm1', null, []).error, 'Fant ikke deltakeren.')
  assert.deepEqual(memberCounts(undefined, undefined).withoutTeam, 0)
})

test('innsendinger blir hos laget som sendte dem når en deltaker flyttes', () => {
  const checkpoints = [{ id: 'p', points: 10 }]
  const submissions = [{ id: 's1', team_id: 'a', checkpoint_id: 'p', status: 'approved', submitted_by: 'm1' }]
  const before = JSON.stringify(submissions)
  moveMember(members, 'm1', 'b', teams) // innsendingen er av m1, men tilhører laget
  assert.equal(JSON.stringify(submissions), before)
  const table = standings(teams, checkpoints, submissions)
  assert.deepEqual(table.map((row) => [row.id, row.points]), [['a', 10], ['b', 0], ['c', 0]])
})

test('antall per lag og uten lag', () => {
  const { counts, withoutTeam } = memberCounts(members, teams)
  assert.deepEqual([counts.get('a'), counts.get('b'), counts.get('c'), withoutTeam], [2, 1, 0, 1])
  assert.equal(memberCounts([{ id: 'x', team_id: 'finnes-ikke' }, null], teams).withoutTeam, 1)
})

test('lagfarge: gyldig farge brukes', () => {
  assert.equal(teamColorToken(teams[0], teams), 'team-1')
  assert.equal(teamColorToken({ color: 'team-6' }), 'team-6')
})

test('lagfarge: lag uten gyldig farge får en ledig farge, og to lag får ikke samme', () => {
  const noColor = [{ id: '1' }, { id: '2', color: 'rød' }, { id: '3', color: null }, { id: '4' }]
  const tokens = noColor.map((team) => teamColorToken(team, noColor))
  assert.equal(new Set(tokens).size, 4)
  assert.ok(tokens.every((token) => TEAM_COLORS.includes(token)))
  assert.deepEqual(tokens, ['team-1', 'team-2', 'team-3', 'team-4'])
})

test('lagfarge: opptatte farger hoppes over, og seks lag uten farge får seks ulike', () => {
  const mixed = [{ id: '1', color: 'team-1' }, { id: '2' }, { id: '3' }]
  assert.deepEqual(mixed.map((team) => teamColorToken(team, mixed)), ['team-1', 'team-2', 'team-3'])
  const six = Array.from({ length: 6 }, (_, i) => ({ id: String(i) }))
  assert.equal(new Set(six.map((team) => teamColorToken(team, six))).size, 6)
})

test('lagfarge: flere enn seks lag gir alltid en gyldig farge', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: String(i) }))
  assert.ok(many.every((team) => TEAM_COLORS.includes(teamColorToken(team, many))))
  assert.ok(TEAM_COLORS.includes(teamColorToken(undefined)))
})

test('fjern deltaker: bare den deltakeren forsvinner, og originalen endres ikke', () => {
  const list = [{ id: 'm1', role: 'participant' }, { id: 'm2', role: 'participant' }, { id: 'o', role: 'organizer' }]
  const result = removeMember(list, 'm1')
  assert.deepEqual([result.changed, result.error, result.members.map((m) => m.id)], [true, undefined, ['m2', 'o']])
  assert.equal(list.length, 3)
  assert.deepEqual(removeMember([{ id: 'x' }], 'x').members, []) // uten rolle regnes som deltaker (demo)
})

test('fjern deltaker: arrangøren og ukjent id avvises uten endring', () => {
  const list = [{ id: 'm1', role: 'participant' }, { id: 'o', role: 'organizer' }]
  const organizer = removeMember(list, 'o')
  assert.deepEqual([organizer.changed, organizer.error, organizer.members], [false, REMOVE_TEXTS.ORGANIZER, list])
  const unknown = removeMember(list, 'zzz')
  assert.deepEqual([unknown.changed, unknown.error, unknown.members], [false, 'Fant ikke deltakeren. Den kan alt være fjernet.', list])
  assert.equal(removeMember(undefined, 'm1').error, REMOVE_TEXTS.GONE)
})

test('detaljer: klokkeslett i dag og antall innsendinger fra deltakeren', () => {
  const now = new Date(2026, 11, 9, 18, 30)
  const member = { id: 'm1', user_id: 'u1', joined_at: new Date(2026, 11, 9, 14, 2).toISOString() }
  const submissions = [{ submitted_by: 'u1' }, { submitted_by: 'u2' }, { submitted_by: 'u1' }, null]
  assert.equal(memberDetails(member, submissions, now), 'ble med kl. 14.02 · 2 innsendinger')
  assert.equal(memberDetails(member, [{ submitted_by: 'u1' }], now), 'ble med kl. 14.02 · 1 innsending')
  assert.equal(memberDetails(member, [], now), 'ble med kl. 14.02 · 0 innsendinger')
})

test('detaljer: dato når det ikke er i dag, og år når det ikke er i år', () => {
  const now = new Date(2026, 11, 9, 8, 0)
  assert.equal(memberDetails({ user_id: 'u1', joined_at: new Date(2026, 11, 8, 9, 5).toISOString() }, [], now), 'ble med 8. desember kl. 09.05 · 0 innsendinger')
  assert.equal(memberDetails({ user_id: 'u1', joined_at: new Date(2025, 0, 31, 23, 59).toISOString() }, [], now), 'ble med 31. januar 2025 kl. 23.59 · 0 innsendinger')
})

test('detaljer: uten gyldig tidspunkt (demo) vises bare antallet', () => {
  assert.equal(memberDetails({ user_id: 'u1' }, [{ submitted_by: 'u1' }]), '1 innsending')
  assert.equal(memberDetails({ user_id: 'u1', joined_at: 'ikke en dato' }, undefined), '0 innsendinger')
  assert.equal(memberDetails(undefined, [{ submitted_by: undefined }]), '0 innsendinger')
})

test('spørsmålet før fjerning har navn, detaljer og laget', () => {
  const details = 'ble med kl. 14.02 · 2 innsendinger'
  assert.equal(removeQuestion({ name: 'Kevin', details, team: 'Løvene' }), 'Fjerne Kevin (ble med kl. 14.02 · 2 innsendinger) fra turen? Laget Løvene beholder poengene og innsendingene. Kevin kan bli med igjen med turkoden.')
  assert.equal(removeQuestion({ name: 'Kevin', details }), 'Fjerne Kevin (ble med kl. 14.02 · 2 innsendinger) fra turen? Lagene beholder poengene og innsendingene. Kevin kan bli med igjen med turkoden.')
})

test('spørsmålet før fjerning i demo: ingen turkode, deltakeren kommer tilbake når demoen nullstilles', () => {
  assert.equal(removeQuestion({ name: 'Mari', details: '0 innsendinger', team: 'Tigrene', demo: true }), 'Fjerne Mari (0 innsendinger) fra turen? Laget Tigrene beholder poengene og innsendingene. I demoen kommer Mari tilbake når demoen nullstilles (Nullstill under Oversikt).')
})
