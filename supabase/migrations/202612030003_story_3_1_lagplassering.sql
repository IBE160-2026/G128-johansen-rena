-- Story 3.1: en ny deltaker plasseres på laget med færrest medlemmer når hen blir med (EXPERIENCE.md:
-- «Lagtildeling (besluttet)»). Før dette fikk deltakeren ingen lag og kunne ikke sende inn før arrangøren
-- flyttet hen i Admin.
--
-- Endringer i join_trip(p_slug, p_code, p_name):
-- - Ny deltaker får laget med færrest medlemmer. Ved likt antall vinner laget med lavest farge (team-1 først),
--   så navn og id, slik at resultatet er forutsigbart. En tur uten lag gir team_id null som før.
-- - En som alt er med (også arrangøren), beholder rollen og laget. Bare navnet oppdateres, som før.
-- - Én innmelding om gangen per tur (låsen slippes når transaksjonen er ferdig), så to som blir med samtidig
--   ikke begge ser samme lag som minst.
-- Sjekkene og feilmeldingene er uendret, og samme feil for feil kode og upublisert tur er bevisst: den røper
-- ikke at en tur med denne adressen finnes.

create or replace function public.join_trip(p_slug text, p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = public, extensions, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_trip uuid;
  v_hash text;
  v_team uuid;
begin
  if v_user is null then raise exception 'Logg inn først.'; end if;
  if length(trim(p_name)) not between 2 and 50 then raise exception 'Navn må være 2–50 tegn.'; end if;
  select t.id, a.code_hash into v_trip, v_hash
    from public.trips t join private.trip_access a on a.trip_id = t.id
    where t.slug = p_slug;
  if v_trip is null or v_hash is null or crypt(p_code, v_hash) is distinct from v_hash then
    raise exception 'Ugyldig invitasjonskode.';
  end if;

  perform pg_advisory_xact_lock(hashtext('join_trip'), hashtext(v_trip::text));

  if exists (select 1 from public.trip_members m where m.trip_id = v_trip and m.user_id = v_user) then
    update public.trip_members set display_name = trim(p_name) where trip_id = v_trip and user_id = v_user;
    return v_trip;
  end if;

  select t.id into v_team
    from public.teams t
    left join public.trip_members m on m.trip_id = t.trip_id and m.team_id = t.id
    where t.trip_id = v_trip
    group by t.id, t.color, t.name
    order by count(m.id), t.color nulls last, t.name, t.id
    limit 1;

  insert into public.trip_members (trip_id, user_id, display_name, team_id)
    values (v_trip, v_user, trim(p_name), v_team);
  return v_trip;
end;
$$;
revoke all on function public.join_trip(text, text, text) from public, anon;
grant execute on function public.join_trip(text, text, text) to authenticated;
