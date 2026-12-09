// Kjører alle migrasjonene i supabase/migrations/ mot en tom Postgres i minnet (PGlite), og prøver join_trip med
// lagplassering (Story 3.1), publikasjonen for sanntid, og innsendinger, godkjenning, poeng, lag og bilder (samme
// scenario som tests/live/submissions.live.js, men uten lagrings-API-et, filtyper og sanntid), og den dokumenterte SQL-en
// for å slette en publisert tur (docs/sql/slett-publisert-tur.sql). Til slutt unike navn per tur og fjerning av deltakere
// (samme rader som tests/live/members.live.js), og grensene for KI: 10 utkast og 30 forslag til poster (Story 6.1). Supabase-objektene migrasjonene bruker (auth, storage,
// rollene) er enkle stubber, så testen erstatter ikke `npm run test:live`. Den viser at migrasjonene går gjennom på en
// ren database (AD-8) og at SQL-en gjør det den skal, før noe kjøres mot Supabase.
//
// Bruk (fra rotmappen):
//   npm install --no-save @electric-sql/pglite      # ikke en avhengighet i prosjektet
//   node scripts/test-migrasjoner.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { teamScores } from '../src/lib/scoring.js'

const dir = process.argv[2] ?? 'supabase/migrations'

async function freshDb() {
  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema storage;
    create table auth.users (id uuid primary key);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    alter table storage.objects enable row level security;
    grant select, insert, update, delete on storage.objects to authenticated;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    grant usage on schema auth, public, storage to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated;
  `)
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  for (const f of files) {
    try { await db.exec(readFileSync(`${dir}/${f}`, 'utf8')) } catch (e) { throw new Error(`${f}: ${e.message}`) }
  }
  return { db, files }
}

const { db, files } = await freshDb()
console.log(`OK   ${files.length} migrasjoner kjørt på en tom database`)
const ok = (t) => console.log('OK  ', t)
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
for (let i = 1; i <= 12; i++) await db.exec(`insert into auth.users values ('${uid(i)}')`)
const newTrip = async (user, slug, name) => { const id = crypto.randomUUID(); await as(user, `insert into public.trips (id, slug, name, start_date, end_date) values ($1, $2, $3, '2027-01-02', '2027-01-04')`, [id, slug, name]); return id }
async function as(user, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claims', '${user ? JSON.stringify({ sub: user }) : ''}', false); set role authenticated;`)
  try { return (await db.query(sql, params)).rows } finally { await db.exec('reset role') }
}
const A = uid(1)
// Arrangøren lager en tur med tre lag (som klienten gjør), og publiserer
const trip = await newTrip(A, 'budapest', 'Tur til Budapest')
for (const [name, color] of [['Røde', 'team-1'], ['Blå', 'team-2'], ['Grønne', 'team-3']]) await as(A, `insert into public.teams (trip_id, name, color) values ($1, $2, $3)`, [trip, name, color])
await as(A, `select public.publish_trip($1)`, [trip])
const [{ code }] = await as(A, `select public.get_join_code($1) as code`, [trip])
assert.match(code, /^[A-Z2-9]{6}$/)
const teamOf = async (user) => (await db.query(`select t.name from public.trip_members m left join public.teams t on t.id = m.team_id where m.trip_id = $1 and m.user_id = $2`, [trip, user])).rows[0]?.name ?? null
const join = (user, name, c = code, slug = 'budapest') => as(user, `select public.join_trip($1, $2, $3) as id`, [slug, c, name])

const order = []
for (let i = 2; i <= 8; i++) { await join(uid(i), `Deltaker ${i}`); order.push(await teamOf(uid(i))) }
assert.deepEqual(order, ['Røde', 'Blå', 'Grønne', 'Røde', 'Blå', 'Grønne', 'Røde']); ok(`ny deltaker får laget med færrest, likt antall gir team-1 først: ${order.join(', ')}`)

assert.equal(await teamOf(A), null); ok('arrangøren har fortsatt ikke lag')
await join(A, 'Arrangøren Ny')
const [org] = (await db.query(`select role, team_id, display_name from public.trip_members where trip_id = $1 and user_id = $2`, [trip, A])).rows
assert.deepEqual(org, { role: 'organizer', team_id: null, display_name: 'Arrangøren Ny' }); ok('arrangøren som bruker koden, beholder rollen og får ikke lag; navnet oppdateres')

// Arrangøren flytter deltaker 3 fra Blå til Røde; den som blir med på nytt, beholder laget
const red = (await db.query(`select id from public.teams where trip_id = $1 and name = 'Røde'`, [trip])).rows[0].id
await as(A, `update public.trip_members set team_id = $1 where trip_id = $2 and user_id = $3`, [red, trip, uid(3)])
await join(uid(3), 'Deltaker 3 igjen')
assert.equal(await teamOf(uid(3)), 'Røde'); ok('en som alt er med, beholder laget arrangøren satte')
// Nå: Røde 4 (2,5,8,3), Blå 1 (6), Grønne 2 (4,7) → neste skal til Blå
await join(uid(9), 'Deltaker 9'); assert.equal(await teamOf(uid(9)), 'Blå'); ok('etter flytting går neste til laget som faktisk har færrest')

await assert.rejects(join(uid(10), 'Feil Kode', 'AAAAAA'), /Ugyldig invitasjonskode/); assert.equal(await teamOf(uid(10)), null); ok('feil kode gir samme feil som før og lager ingen rad')
await assert.rejects(join(uid(10), 'X'), /Navn må være 2–50 tegn/); ok('for kort navn avvises som før')
await assert.rejects(as(null, `select public.join_trip('budapest', $1, 'Uten Innlogging')`, [code]), /Logg inn først/); ok('uten innlogging avvises som før')
await assert.rejects(join(uid(10), 'Liten Kode', code.toLowerCase()), /Ugyldig invitasjonskode/); ok('små bokstaver avvises i databasen (klienten skriver om koden, joinTrip.js)')

// Upublisert tur gir samme feil
await newTrip(A, 'utkast-tur', 'Utkast')
await assert.rejects(join(uid(10), 'Til Utkast', code, 'utkast-tur'), /Ugyldig invitasjonskode/); ok('upublisert tur gir samme feil som feil kode')

// Tur uten lag
const bare = await newTrip(A, 'uten-lag', 'Uten lag')
await as(A, `select public.publish_trip($1)`, [bare])
const [{ code: bareCode }] = await as(A, `select public.get_join_code($1) as code`, [bare])
await join(uid(11), 'Uten Lag', bareCode, 'uten-lag')
assert.deepEqual((await db.query(`select team_id from public.trip_members where trip_id = $1 and user_id = $2`, [bare, uid(11)])).rows, [{ team_id: null }]); ok('tur uten lag: deltakeren blir med uten lag, som før')

// Røde 4, Blå 2, Grønne 2: likt antall, og team-2 kommer før team-3
await join(uid(12), 'Deltaker 12'); assert.equal(await teamOf(uid(12)), 'Blå'); ok('likt antall mellom to lag: lavest farge vinner')
// Migrasjonen for sanntid kan kjøres en gang til
await db.exec(readFileSync(dir + '/202612030002_sanntid.sql', 'utf8')); ok('sanntidsmigrasjonen kan kjøres to ganger')

// Rettigheter
await assert.rejects((async () => { await db.exec(`set role anon`); try { await db.query(`select public.join_trip('budapest', '${code}', 'Anon')`) } finally { await db.exec('reset role') } })(), /permission denied/); ok('rollen anon kan ikke kalle join_trip')
const defs = (await db.query(`select prosecdef, proconfig from pg_proc where proname = 'join_trip'`)).rows
assert.equal(defs.length, 1); assert.equal(defs[0].prosecdef, true); assert.ok(defs[0].proconfig.some((c) => c.startsWith('search_path=')), 'search_path'); ok('én join_trip, security definer med fast search_path')

// Sanntid
const pub = (await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1`)).rows.map((r) => r.tablename)
assert.deepEqual(pub, ['checkpoints', 'photos', 'program_items', 'submissions', 'teams', 'trip_members', 'trips']); ok(`supabase_realtime har: ${pub.join(', ')}`)
assert.ok(!pub.includes('trip_access')); ok('private.trip_access er ikke med')

// Innsendinger, godkjenning, poeng, lag og bilder
for (let i = 13; i <= 17; i++) await db.exec(`insert into auth.users values ('${uid(i)}')`)
const [arr, p1, p2, p3, q] = [13, 14, 15, 16, 17].map(uid)
const rows = (user, sql, params) => as(user, sql, params)
const fails = (user, sql, params, label, pattern = /./) => assert.rejects(as(user, sql, params), pattern, label)
const rebus = await newTrip(arr, 'rebus', 'Rebustur')
const [t1, t2, c1, c2] = [0, 0, 0, 0].map(() => crypto.randomUUID())
await rows(arr, `insert into public.teams (id, trip_id, name, color) values ($1, $3, 'Lag 1', 'team-1'), ($2, $3, 'Lag 2', 'team-2')`, [t1, t2, rebus])
await rows(arr, `insert into public.checkpoints (id, trip_id, title, description, points, latitude, longitude, position) values ($1, $3, 'Broen', 'Ta bilde', 10, 47.5, 19.04, 1), ($2, $3, 'Markedet', 'Ta bilde', 15, 47.49, 19.06, 2)`, [c1, c2, rebus])
await rows(arr, `select public.publish_trip($1)`, [rebus])
const [{ code: rebusCode }] = await rows(arr, `select public.get_join_code($1) as code`, [rebus])
for (const [p, name] of [[p1, 'Deltaker en'], [p2, 'Deltaker to'], [p3, 'Deltaker tre']]) await rows(p, `select public.join_trip('rebus', $1, $2)`, [rebusCode, name])
await rows(q, `select public.join_trip('budapest', $1, 'Utenfor')`, [code]) // med på en annen tur
for (const [p, t] of [[p1, t1], [p2, t2], [p3, t1]]) assert.equal((await rows(arr, `update public.trip_members set team_id = $1 where trip_id = $2 and user_id = $3 returning id`, [t, rebus, p])).length, 1)
ok('arrangøren setter lagene')

const file = async (user, folder = user) => {
  const name = `${rebus}/${folder}/${crypto.randomUUID()}.jpg`
  await rows(user, `insert into storage.objects (bucket_id, name) values ('trip-media', $1)`, [name])
  return name
}
const INSERT = `insert into public.submissions (trip_id, team_id, checkpoint_id, submitted_by, note, storage_path, status) values ($1, $2, $3, $4, $5, $6, $7) returning id, status`
const send = (user, { team, post, by = user, note = 'Vi klarte det!', path, status = 'pending' }) => rows(user, INSERT, [rebus, team, post, by, note, path, status])

assert.equal((await rows(p1, `select id from public.checkpoints where trip_id = $1`, [rebus])).length, 0)
const early = await file(p1)
await fails(p1, INSERT, [rebus, t1, c1, p1, 'Vi klarte det!', early, 'pending'], 'før visning', /row-level security/)
// Sperren kommer fra regelen i 202611260001 (5.3): den slår opp posten, og deltakeren får ikke lese poster før
// destinasjonen vises. Uten den migrasjonen går innsendingen gjennom. Appen holder Rebus lukket til da (Rebus.jsx).
ok('før destinasjonen vises, ser deltakeren ingen poster og kan ikke sende inn')
await rows(arr, `update public.trips set destination_revealed = true where id = $1`, [rebus])
assert.equal((await rows(p1, `select id from public.checkpoints where trip_id = $1`, [rebus])).length, 2); ok('etter visning ser deltakeren postene')

await fails(p1, `insert into storage.objects (bucket_id, name) values ('trip-media', $1)`, [`${rebus}/${p2}/x.jpg`], 'andres mappe', /row-level security/)
await fails(q, `insert into storage.objects (bucket_id, name) values ('trip-media', $1)`, [`${rebus}/${q}/x.jpg`], 'annen tur', /row-level security/)
ok('lagringen: andres mappe og en annen tur avvises (filtype prøves bare i live)')

const firstPath = await file(p1)
const [first] = await send(p1, { team: t1, post: c1, path: firstPath })
assert.equal(first.status, 'pending'); ok('en deltaker sender inn for eget lag')
const path2 = await file(p1)
for (const [label, row] of [
  ['annet lag', { team: t2, post: c2, path: path2 }], ['som godkjent', { team: t1, post: c2, path: path2, status: 'approved' }],
  ['i navnet til en annen', { team: t1, post: c2, path: path2, by: p2 }], ['uten bilde', { team: t1, post: c2, path: null }],
  ['bilde i andres mappe', { team: t1, post: c2, path: `${rebus}/${p2}/x.jpg` }], ['for kort notat', { team: t1, post: c2, path: path2, note: 'ab' }],
]) await assert.rejects(send(p1, row), /row-level security/, label)
await assert.rejects(send(p3, { team: t1, post: c1, path: await file(p3) }), /duplicate key|unique/, 'to ventende på samme post')
ok('innsendinger som bryter reglene, avvises (6 tilfeller og dobbel innsending)')

assert.equal((await rows(p2, `select name from storage.objects where name = $1`, [firstPath])).length, 1)
assert.equal((await rows(q, `select name from storage.objects where name like $1`, [`${rebus}/%`])).length, 0)
ok('bildene kan leses av turens deltakere, ikke av andre')
for (const table of ['submissions', 'photos', 'team_scores', 'trip_members', 'checkpoints']) assert.equal((await rows(q, `select trip_id from public.${table} where trip_id = $1`, [rebus])).length, 0, table)
assert.equal((await rows(uid(1), `select id from public.submissions where trip_id = $1`, [rebus])).length, 0)
ok('en annen tur (deltaker og arrangør) ser ingen innsendinger, bilder, poeng, medlemmer eller poster')

assert.equal((await rows(p1, `update public.submissions set status = 'approved' where id = $1 returning id`, [first.id])).length, 0)
await fails(arr, `update public.submissions set note = 'Endret' where id = $1`, [first.id], 'notat', /permission denied/)
await fails(arr, `update public.submissions set team_id = $2 where id = $1`, [first.id, t2], 'lag', /permission denied/)
ok('bare arrangøren avgjør, og bare status og begrunnelse kan endres')

const [rejected] = await rows(arr, `update public.submissions set status = 'rejected', rejection_reason = 'Bildet er uskarpt' where id = $1 returning status, rejection_reason`, [first.id])
assert.deepEqual(rejected, { status: 'rejected', rejection_reason: 'Bildet er uskarpt' })
await fails(arr, `update public.submissions set status = 'approved' where id = $1`, [first.id], 'avgjort', /allerede avgjort/)
const [retry] = await send(p3, { team: t1, post: c1, note: 'Nytt forsøk', path: await file(p3) })
ok('avvisning med begrunnelse kan ikke skrives om, og laget kan sende på nytt')

const [approved] = await rows(arr, `update public.submissions set status = 'approved', rejection_reason = 'Skal ikke lagres' where id = $1 returning status, rejection_reason`, [retry.id])
assert.deepEqual(approved, { status: 'approved', rejection_reason: null })
const read = async (user) => Object.fromEntries(await Promise.all(['teams', 'checkpoints', 'submissions'].map(async (t) => [t, await rows(user, `select * from public.${t} where trip_id = $1`, [rebus])])))
const dbScores = async (user) => new Map((await rows(user, `select team_id, points, completed from public.team_scores where trip_id = $1`, [rebus])).map((r) => [r.team_id, { points: r.points, completed: r.completed }]))
const seen = await read(p2)
assert.deepEqual(await dbScores(p2), teamScores(seen.teams, seen.checkpoints, seen.submissions))
assert.deepEqual((await dbScores(p2)).get(t1), { points: 10, completed: 1 })
ok('godkjenning fjerner begrunnelsen, og team_scores gir samme poeng som teamScores i appen')

await fails(arr, `delete from public.checkpoints where id = $1`, [c1], 'slett post', /foreign key|violates/)
await rows(arr, `update public.checkpoints set status = 'deactivated' where id = $1`, [c1])
assert.deepEqual((await dbScores(p1)).get(t1), { points: 10, completed: 1 })
ok('en post med innsendinger kan ikke slettes, men deaktiveres, og poengene blir stående')

await rows(arr, `update public.checkpoints set status = 'deactivated' where id = $1`, [c2])
const path3 = await file(p2)
await assert.rejects(send(p2, { team: t2, post: c2, path: path3 }), /row-level security/, 'deaktivert')
await rows(arr, `update public.checkpoints set status = 'active' where id = $1`, [c2])
await send(p2, { team: t2, post: c2, path: path3 })
ok('en deaktivert post tar ikke imot innsendinger, og tar imot igjen når den aktiveres')

assert.equal((await rows(p3, `update public.trip_members set team_id = $1 where trip_id = $2 and user_id = $3 returning id`, [t2, rebus, p3])).length, 0)
await rows(arr, `update public.trip_members set team_id = $1 where trip_id = $2 and user_id = $3`, [t2, rebus, p3])
assert.equal((await db.query(`select team_id from public.submissions where id = $1`, [retry.id])).rows[0].team_id, t1)
assert.deepEqual((await dbScores(p3)).get(t1), { points: 10, completed: 1 })
ok('bare arrangøren flytter deltakere, og innsendingene blir hos laget som sendte dem')

const photo = async (user) => {
  const path = await file(user)
  const [row] = await rows(user, `insert into public.photos (trip_id, uploaded_by, storage_path) values ($1, $2, $3) returning id, storage_path`, [rebus, user, path])
  return row
}
const mine = await photo(p2)
await fails(p1, `insert into public.photos (trip_id, uploaded_by, storage_path) values ($1, $2, $3)`, [rebus, p1, `${rebus}/${p2}/y.jpg`], 'andres fil', /row-level security/)
await fails(q, `insert into public.photos (trip_id, uploaded_by, storage_path) values ($1, $2, $3)`, [rebus, q, `${rebus}/${q}/y.jpg`], 'annen tur', /row-level security/)
assert.equal((await rows(p1, `delete from public.photos where id = $1 returning id`, [mine.id])).length, 0)
assert.equal((await rows(p1, `delete from storage.objects where name = $1 returning name`, [mine.storage_path])).length, 0)
const own = await photo(p2)
assert.equal((await rows(p2, `delete from public.photos where id = $1 returning id`, [own.id])).length, 1)
assert.equal((await rows(arr, `delete from public.photos where id = $1 returning id`, [mine.id])).length, 1)
assert.equal((await rows(arr, `delete from storage.objects where name = $1 returning name`, [mine.storage_path])).length, 1)
ok('galleriet: andre kan verken legge inn eller slette, eieren og arrangøren kan slette')

// Sletting av en publisert tur med den dokumenterte SQL-en (docs/sql/slett-publisert-tur.sql, PRD §8 punkt 15).
// SQL Editor kjører som postgres, uten RLS. Teksten hentes fra fila, så dokumentasjonen og testen er den samme SQL-en.
const steps = Object.fromEntries(readFileSync('docs/sql/slett-publisert-tur.sql', 'utf8').split(/^-- Steg /m).slice(1)
  .map((part) => [part[0], part.split('\n').slice(1).filter((line) => !line.startsWith('--')).join('\n').trim()]))
const fill = (sql) => sql.replaceAll('<slug>', 'rebus').replaceAll('<tur-id>', rebus)
const admin = async (sql) => { await db.exec('reset role'); return (await db.query(fill(sql))).rows }
await photo(p1) // et bilde til, så turen har både bilderad og fil
assert.equal((await rows(arr, `delete from public.trips where id = $1 returning id`, [rebus])).length, 0) // arrangøren kan ikke (trips_delete)
assert.deepEqual((await admin(steps[1])).map((r) => [r.slug, r.status]), [['rebus', 'published']])
const before = (await admin(steps[2]))[0]
for (const key of ['medlemmer', 'lag', 'poster', 'innsendinger', 'bilder', 'filer']) assert.ok(Number(before[key]) > 0, `${key} før sletting`)
assert.equal((await admin(steps[4])).length, 0, 'steg 4 sletter ingenting mens det ligger filer i mappen')
await db.query(`delete from storage.objects where bucket_id = 'trip-media' and name like $1`, [`${rebus}/%`]) // steg 3 (gjøres i Storage)
assert.deepEqual((await admin(steps[4])).map((r) => r.slug), ['rebus'])
const after = (await admin(steps[2]))[0]
for (const [key, value] of Object.entries(after)) assert.equal(Number(value), 0, `${key} etter sletting`)
assert.equal((await db.query(`select count(*)::int as n from private.trip_access where trip_id = $1`, [rebus])).rows[0].n, 0)
assert.equal((await db.query(`select count(*)::int as n from public.trips where slug = 'budapest'`)).rows[0].n, 1, 'andre turer står')
await db.query(`delete from auth.users where id = any($1)`, [[p1, p2, p3]])
ok('den dokumenterte SQL-en sletter en publisert tur med innsendinger og bilder, men ikke mens det ligger filer igjen')

// Ingen dobbeltføringer av deltakere (202612090001_deltaker_dubletter.sql): unike navn per tur og «Fjern» i Admin
for (let i = 18; i <= 29; i++) await db.exec(`insert into auth.users values ('${uid(i)}')`)
const [boss, kevin, nyKevin, ola, oystein, kari, liv, per, perGammel, gjest, ase, kort] = [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29].map(uid)
const oslo = await newTrip(boss, 'oslo', 'Oslo')
const [lagA, lagB, osloPost] = [0, 0, 0].map(() => crypto.randomUUID())
await rows(boss, `insert into public.teams (id, trip_id, name, color) values ($1, $3, 'Lag A', 'team-1'), ($2, $3, 'Lag B', 'team-2')`, [lagA, lagB, oslo])
await rows(boss, `insert into public.checkpoints (id, trip_id, title, description, points, latitude, longitude, position) values ($1, $2, 'Operaen', 'Ta bilde på taket', 20, 59.907, 10.753, 1)`, [osloPost, oslo])
await rows(boss, `select public.publish_trip($1)`, [oslo])
await rows(boss, `update public.trips set destination_revealed = true where id = $1`, [oslo])
const [{ code: osloCode }] = await rows(boss, `select public.get_join_code($1) as code`, [oslo])
const joinOslo = (user, name) => rows(user, `select public.join_trip('oslo', $1, $2) as id`, [osloCode, name])
const memberOf = async (user) => (await db.query(`select id, display_name, team_id, role from public.trip_members where trip_id = $1 and user_id = $2`, [oslo, user])).rows[0] ?? null
const taken = (user, name, label) => assert.rejects(joinOslo(user, name), /Navnet er i bruk/, label)

await joinOslo(kevin, 'Kevin')
for (const name of ['kevin', 'Kevin  ', 'Kevin\t', '\u00a0KEVIN', ' kEvIn \u2003']) await taken(nyKevin, name, JSON.stringify(name))
for (const [name, label] of [['Ke\u200bvin', 'nullbredde mellomrom'], ['\ufeffKe\u00advin\u2060', 'BOM, myk bindestrek og ordskjøt'], ['\uff2b\uff45\uff56\uff49\uff4e', 'full bredde']]) await taken(nyKevin, name, label)
assert.equal(await memberOf(nyKevin), null); ok('tatt navn: små bokstaver, blanke tegn i endene, usynlige tegn og full bredde avvises, og ingen rad lages')
await joinOslo(oystein, 'Øystein')
await joinOslo(ase, '\u00c5se') // Å som ett tegn
for (const [name, label] of [['øystein', 'ø'], ['ØYSTEIN', 'store'], ['åse', 'å'], ['A\u030ase', 'Å som A + ring (NFC)']]) await taken(nyKevin, name, label)
assert.equal((await db.query(`select private.member_name_key('ÆRLIG ØYSTEIN ÅSE') as k`)).rows[0].k, 'ærlig øystein åse')
ok('Æ, Ø og Å er like uansett store eller små bokstaver, også når Å er skrevet som A + ring')
await joinOslo(kari, 'Kari Nordmann')
for (const name of ['Kari  Nordmann', 'Kari\u00a0Nordmann', 'kari \t nordmann']) await taken(nyKevin, name, JSON.stringify(name))
ok('indre mellomrom og blanke tegn slås sammen før sammenligningen')
await joinOslo(liv, '  Liv \u00a0 Berg\t')
assert.equal((await memberOf(liv)).display_name, 'Liv Berg')
assert.equal((await db.query(`select private.clean_member_name($1) as n`, ['A\u030ase'])).rows[0].n, '\u00c5se')
ok('navnet lagres trimmet, med indre mellomrom slått sammen og i NFC')
for (const name of [' \t\u00a0x\u00a0 ', '\u200bx\u200b']) await assert.rejects(joinOslo(kort, name), /Navn må være 2–50 tegn/, JSON.stringify(name))
ok('lengden sjekkes på det renskede navnet (uten blanke og usynlige tegn), med samme melding som før')

const bossName = (await memberOf(boss)).display_name
await joinOslo(gjest, bossName)
assert.deepEqual([(await memberOf(gjest)).display_name, (await memberOf(gjest)).role], [bossName, 'participant']); ok(`arrangørens navn («${bossName}») teller ikke`)

// Dubletter fra før migrasjonen blir stående, og den som blir med på nytt med samme navn, godtas
await joinOslo(per, 'Per')
await db.query(`insert into public.trip_members (trip_id, user_id, display_name, team_id) values ($1, $2, 'Per', $3)`, [oslo, perGammel, lagB])
await joinOslo(perGammel, 'Per')
assert.deepEqual(await memberOf(perGammel).then((m) => [m.display_name, m.team_id]), ['Per', lagB])
await joinOslo(per, 'per')
assert.equal((await memberOf(per)).display_name, 'per'); ok('samme økt, samme navn: godtas selv med dubletter, og laget beholdes')

await joinOslo(ola, 'Ola')
await taken(ola, 'Kevin', 'egen rad bytter til tatt navn')
assert.equal((await memberOf(ola)).display_name, 'Ola'); ok('samme økt, tatt navn: avvises, og navnet blir «Ola»')

// Kevin sender inn og laster opp bilde, og godkjennes. Så mister han innloggingen, og arrangøren fjerner den gamle raden.
const kevinRow = await memberOf(kevin)
const proofPath = `${oslo}/${kevin}/${crypto.randomUUID()}.jpg`
await rows(kevin, `insert into storage.objects (bucket_id, name) values ('trip-media', $1)`, [proofPath])
const [proof] = await rows(kevin, `insert into public.submissions (trip_id, team_id, checkpoint_id, submitted_by, note, storage_path) values ($1, $2, $3, $4, 'På taket', $5) returning id`, [oslo, kevinRow.team_id, osloPost, kevin, proofPath])
await rows(boss, `update public.submissions set status = 'approved' where id = $1`, [proof.id])
const galleryPath = `${oslo}/${kevin}/${crypto.randomUUID()}.jpg`
await rows(kevin, `insert into storage.objects (bucket_id, name) values ('trip-media', $1)`, [galleryPath])
const [kevinPhoto] = await rows(kevin, `insert into public.photos (trip_id, uploaded_by, storage_path) values ($1, $2, $3) returning id`, [oslo, kevin, galleryPath])
const osloScores = async (user) => (await rows(user, `select team_id, points, completed from public.team_scores where trip_id = $1 order by team_id`, [oslo]))
const scoresBefore = await osloScores(ola)
assert.ok(scoresBefore.some((s) => s.team_id === kevinRow.team_id && s.points === 20))

// Uvedkommende og arrangørraden
assert.equal((await rows(ola, `delete from public.trip_members where id = $1 returning id`, [kevinRow.id])).length, 0, 'deltaker sletter')
assert.equal((await rows(A, `delete from public.trip_members where id = $1 returning id`, [kevinRow.id])).length, 0, 'arrangøren av en annen tur sletter')
assert.equal((await rows(boss, `delete from public.trip_members where trip_id = $1 and user_id = $2 returning id`, [oslo, boss])).length, 0, 'arrangørraden')
assert.ok(await memberOf(kevin) && await memberOf(boss)); ok('en deltaker, arrangøren av en annen tur og arrangørens egen rad: 0 rader slettes')
await fails(ola, `update public.trip_members set role = 'organizer' where trip_id = $1 and user_id = $2`, [oslo, ola], 'deltaker endrer egen rolle', /permission denied/)
await fails(boss, `update public.trip_members set role = 'organizer' where id = $1`, [kevinRow.id], 'arrangøren endrer rolle', /permission denied/)
await fails(boss, `update public.trip_members set display_name = 'Kevin 2' where id = $1`, [kevinRow.id], 'arrangøren endrer navn', /permission denied/)
await fails(A, `update public.trip_members set role = 'participant' where trip_id = $1 and user_id = $2`, [oslo, boss], 'annen tur endrer rolle', /permission denied/)
await rows(boss, `update public.trip_members set team_id = $1 where id = $2`, [lagB, (await memberOf(ola)).id])
assert.equal((await memberOf(ola)).team_id, lagB); ok('rolle og navn kan ikke endres av klienten, men arrangøren kan fortsatt flytte deltakere')

// Den nye økten får ikke «Kevin» før den gamle er fjernet
await taken(nyKevin, 'Kevin', 'ny økt før fjerning')
assert.deepEqual((await rows(boss, `delete from public.trip_members where id = $1 returning id`, [kevinRow.id])).map((r) => r.id), [kevinRow.id])
assert.equal(await memberOf(kevin), null)
assert.equal((await rows(boss, `delete from public.trip_members where id = $1 returning id`, [kevinRow.id])).length, 0, 'andre gang')
assert.deepEqual(await osloScores(ola), scoresBefore)
assert.equal((await rows(ola, `select id from public.submissions where id = $1 and team_id = $2 and status = 'approved'`, [proof.id, kevinRow.team_id])).length, 1)
assert.equal((await rows(ola, `select id from public.photos where id = $1`, [kevinPhoto.id])).length, 1)
assert.equal((await rows(ola, `select name from storage.objects where name = any($1)`, [[proofPath, galleryPath]])).length, 2)
ok('arrangøren fjerner en deltaker: 1 rad, deretter 0. Laget beholder poeng og innsendinger, og bildene blir liggende')

const counts = async () => (await db.query(`select t.id, count(m.id)::int as n from public.teams t left join public.trip_members m on m.team_id = t.id where t.trip_id = $1 group by t.id, t.color order by count(m.id), t.color`, [oslo])).rows
const fewest = (await counts())[0].id
await joinOslo(nyKevin, 'Kevin')
assert.equal((await memberOf(nyKevin)).team_id, fewest); ok('den nye økten blir med som «Kevin» etter fjerningen, på laget med færrest')

const livRow = await memberOf(liv)
assert.equal((await rows(boss, `delete from public.trip_members where id = $1 returning id`, [livRow.id])).length, 1)
const fewestNow = (await counts())[0].id
await joinOslo(liv, 'Liv Berg')
const back = await memberOf(liv)
assert.notEqual(back.id, livRow.id)
assert.equal(back.team_id, fewestNow); ok('den fjernede blir med igjen med samme navn og kode, på laget med færrest')

// Grensene for KI (202612030001 og 202612090002, Story 6.1): 10 utkast og 30 forslag til poster, som teller hver for seg
for (let i = 30; i <= 32; i++) await db.exec(`insert into auth.users values ('${uid(i)}')`)
const [kiA, kiB, kiAnon] = [30, 31, 32].map(uid)
const claim = async (user, kind) => (await as(user, kind === undefined ? `select public.claim_ai_generation() as ok` : `select public.claim_ai_generation($1) as ok`, kind === undefined ? [] : [kind]))[0].ok
const claims = async (user, kind, n) => { const out = []; for (let i = 0; i < n; i++) out.push(await claim(user, kind)); return out }
assert.deepEqual(await claims(kiA, undefined, 11), [...Array(10).fill(true), false]); ok('kallet uten argument gir fortsatt 10 utkast, så nei')
assert.deepEqual(await claims(kiA, 'post', 31), [...Array(30).fill(true), false]); ok('forslag til poster har 30 plasser, også når utkastene er brukt opp')
assert.equal(await claim(kiA, 'draft'), false); ok('utkastene er fortsatt brukt opp etter forslagene')
assert.deepEqual(await claims(kiB, 'post', 31), [...Array(30).fill(true), false])
assert.deepEqual(await claims(kiB, 'draft', 10), Array(10).fill(true)); ok('30 brukte forslag stopper ikke nye utkast (eget tak på 10)')
for (const kind of ['annet', '', 'DRAFT']) assert.equal(await claim(kiB, kind), false, kind)
assert.equal((await db.query(`select count(*)::int as n from private.ai_generations where user_id = $1`, [kiB])).rows[0].n, 40); ok('ukjent type gir nei og tar ingen plass')
await assert.rejects(db.query(`insert into private.ai_generations (user_id, kind) values ($1, 'annet')`, [kiB]), /check/i); ok('kolonnen kind godtar bare draft og post')
await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify({ sub: kiAnon, is_anonymous: true })}', false); set role authenticated;`)
try { assert.equal((await db.query(`select public.claim_ai_generation('post') as ok`)).rows[0].ok, false) } finally { await db.exec('reset role') }
ok('anonym bruker får ingen plass')
await assert.rejects((async () => { await db.exec(`set role anon`); try { await db.query(`select public.claim_ai_generation('post')`) } finally { await db.exec('reset role') } })(), /permission denied/); ok('rollen anon kan ikke kalle claim_ai_generation')
const claimDefs = (await db.query(`select pg_get_function_identity_arguments(oid) as args, prosecdef from pg_proc where proname = 'claim_ai_generation'`)).rows
assert.deepEqual(claimDefs, [{ args: 'p_kind text', prosecdef: true }]); ok('bare én claim_ai_generation (med p_kind), så kallet uten argument ikke er tvetydig')
