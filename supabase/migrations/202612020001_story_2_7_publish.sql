-- Story 2.7 (live): arrangøren publiserer turen med turkode.
--
-- 1. private.trip_access får kolonnen code med turkoden i klartekst ved siden av hashen (beslutning 2026-12-02,
--    avvik fra «bare hash» i arkitekturen). Tabellen er fortsatt utilgjengelig for klienten; bare turens
--    arrangør kan lese koden, via get_join_code.
-- 2. publish_trip(p_trip) er den eneste veien fra utkast til publisert: lager koden, lagrer hash og kode og
--    setter status = 'published'. Returnerer koden.
-- 3. En trigger på trips avviser at en publisert tur går tilbake til utkast (da kunne den slettes, jf.
--    trips_delete i 202611290003), og at et utkast publiseres uten en rad i private.trip_access (altså uten
--    publish_trip). Andre felt kan fortsatt endres på en publisert tur (AD-13).
--
-- join_trip(p_slug, p_code, p_name) er uendret og sjekker koden mot hashen.

alter table private.trip_access add column code text;

-- Statusregelen. security definer fordi triggeren må lese private.trip_access, som klienten ikke har tilgang til.
create function private.guard_trip_status() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if new.status is not distinct from old.status then return new; end if;
  if old.status = 'published' then
    raise exception 'En publisert tur kan ikke settes tilbake til utkast.' using errcode = 'check_violation';
  end if;
  if new.status = 'published' and not exists (select 1 from private.trip_access a where a.trip_id = new.id) then
    raise exception 'En tur publiseres bare med publish_trip.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_trip_status() from public, anon, authenticated;

create trigger trips_guard_status
  before update on public.trips
  for each row execute function private.guard_trip_status();

-- Publiserer et utkast. Kalleren må være arrangør av turen. Feil: NOT_FOUND (ingen tur, eller ikke arrangør)
-- og ALREADY_PUBLISHED. Koden er 6 tegn fra et alfabet uten 0, O, 1 og I. 256 er delelig med 32, så
-- get_byte % 32 gir lik sannsynlighet for hvert tegn.
create function public.publish_trip(p_trip uuid) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_status text;
  v_bytes bytea;
  v_code text := '';
begin
  if (select auth.uid()) is null or not private.is_organizer(p_trip) then
    raise exception 'NOT_FOUND';
  end if;
  select t.status into v_status from public.trips t where t.id = p_trip for update;
  if v_status is null then raise exception 'NOT_FOUND'; end if;
  if v_status <> 'draft' then raise exception 'ALREADY_PUBLISHED'; end if;

  v_bytes := gen_random_bytes(6);
  for i in 0..5 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;

  -- Først tilgangsraden, så statusen: triggeren krever raden.
  insert into private.trip_access (trip_id, code_hash, code)
    values (p_trip, crypt(v_code, gen_salt('bf')), v_code)
    on conflict (trip_id) do update set code_hash = excluded.code_hash, code = excluded.code;
  update public.trips set status = 'published' where id = p_trip;
  return v_code;
end;
$$;
revoke all on function public.publish_trip(uuid) from public, anon;
grant execute on function public.publish_trip(uuid) to authenticated;

-- Turkoden for delingssiden. Bare turens arrangør får den; alle andre får NOT_FOUND. null når turen ikke har kode.
create function public.get_join_code(p_trip uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare v_code text;
begin
  if (select auth.uid()) is null or not private.is_organizer(p_trip) then
    raise exception 'NOT_FOUND';
  end if;
  select a.code into v_code from private.trip_access a where a.trip_id = p_trip;
  return v_code;
end;
$$;
revoke all on function public.get_join_code(uuid) from public, anon;
grant execute on function public.get_join_code(uuid) to authenticated;
