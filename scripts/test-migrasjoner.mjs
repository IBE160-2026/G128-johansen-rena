// Kjører alle migrasjonene i supabase/migrations/ mot en tom Postgres i minnet (PGlite), og prøver join_trip med
// lagplassering (Story 3.1) og publikasjonen for sanntid. Supabase-objektene migrasjonene bruker (auth, storage,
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
