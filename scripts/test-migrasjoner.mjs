// Kjører alle migrasjonene i supabase/migrations/ mot en tom Postgres i minnet (PGlite), og prøver join_trip med
// lagplassering (Story 3.1), publikasjonen for sanntid, og innsendinger, godkjenning, poeng, lag og bilder (samme
// scenario som tests/live/submissions.live.js, men uten lagrings-API-et, filtyper og sanntid), og den dokumenterte SQL-en
// for å slette en publisert tur (docs/sql/slett-publisert-tur.sql). Supabase-objektene migrasjonene bruker (auth, storage,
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
