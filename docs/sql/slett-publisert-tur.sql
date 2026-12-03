-- Sletting av en publisert tur (beslutning i arbeidsmøtet 2026-12-03, PRD §8 punkt 15).
-- Appen kan ikke slette en publisert tur. En administrator gjør det i Supabase → SQL Editor, steg for steg.
-- Fremgangsmåten står i docs/slette-publisert-tur.md. Bytt ut <slug> og <tur-id> før hvert steg.
-- Samme SQL kjøres av scripts/test-migrasjoner.mjs, så den er prøvd mot alle migrasjonene.

-- Steg 1: finn turen
select id, slug, name, status, start_date, end_date
from public.trips
where slug = '<slug>';

-- Steg 2: se hva som slettes (kjør igjen etter steg 3: filer skal da være 0)
select
  (select count(*) from public.trip_members where trip_id = '<tur-id>') as medlemmer,
  (select count(*) from public.teams where trip_id = '<tur-id>') as lag,
  (select count(*) from public.program_items where trip_id = '<tur-id>') as programposter,
  (select count(*) from public.checkpoints where trip_id = '<tur-id>') as poster,
  (select count(*) from public.submissions where trip_id = '<tur-id>') as innsendinger,
  (select count(*) from public.photos where trip_id = '<tur-id>') as bilder,
  (select count(*) from storage.objects where bucket_id = 'trip-media' and name like '<tur-id>/%') as filer;

-- Steg 3 gjøres i Storage, ikke her: åpne bøtta trip-media, velg mappen <tur-id> og slett den.

-- Steg 4: slett turen. Alt som hører til turen (medlemmer, lag, program, poster, innsendinger, bilderader og
-- turkoden), slettes med den. Ingenting slettes hvis det fortsatt ligger filer i mappen (steg 3).
delete from public.trips t
where t.id = '<tur-id>'
  and not exists (select 1 from storage.objects o where o.bucket_id = 'trip-media' and o.name like '<tur-id>/%')
returning t.id, t.slug, t.name;
