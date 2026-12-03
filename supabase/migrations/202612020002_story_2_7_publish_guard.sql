-- Story 2.7 (live), etter review: tetter to hull i statusregelen fra 202612020001.
--
-- 1. Triggeren der gjaldt bare oppdatering. En arrangør kunne derfor sette inn en ny tur med status = 'published'
--    direkte (insert-rettigheten på status kom i 202611290001). Turen fikk ingen kode, ingen kunne bli med, og den
--    kunne aldri slettes. Nå må en ny tur opprettes som utkast.
-- 2. Fra utkast til publisert krevde bare at en rad i private.trip_access fantes. Seed-turen har en slik rad uten
--    lagret kode, så den kunne publiseres uten publish_trip. Nå kreves en rad med kode, som bare publish_trip lager.
--
-- Feilmeldingen ved endring av status på en publisert tur gjelder nå alle statusendringer, ikke bare tilbake til utkast.

create function private.guard_trip_insert() returns trigger
language plpgsql set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from 'draft' then
    raise exception 'En ny tur opprettes som utkast. Den publiseres med publish_trip.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_trip_insert() from public, anon, authenticated;

create trigger trips_guard_insert
  before insert on public.trips
  for each row execute function private.guard_trip_insert();

create or replace function private.guard_trip_status() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if new.status is not distinct from old.status then return new; end if;
  if old.status = 'published' then
    raise exception 'En publisert tur kan ikke få en annen status.' using errcode = 'check_violation';
  end if;
  if new.status = 'published' and not exists (
    select 1 from private.trip_access a where a.trip_id = new.id and a.code is not null
  ) then
    raise exception 'En tur publiseres bare med publish_trip.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_trip_status() from public, anon, authenticated;
