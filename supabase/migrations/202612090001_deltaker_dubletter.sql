-- Ingen dobbeltføringer av deltakere (Oslo-testen 9. desember, godkjent av Stian samme dag). En anonym deltaker som
-- mister innloggingen (logger ut, bytter telefon eller sletter data), ble en ny deltaker neste gang, og turen fikk tre
-- «Kevin». Denne migrasjonen avviser et navn som en annen deltaker på turen alt har, og lar arrangøren fjerne deltakere.
--
-- 1. Rensket navn (private.clean_member_name, det som lagres): usynlige formattegn (U+00AD, U+200B–U+200D, U+2060 og
--    U+FEFF) fjernes, teksten gjøres om til NFC, indre blanke tegn slås sammen til ett mellomrom, og mellomrom i endene
--    fjernes. Blanke tegn er de samme som \s i JavaScript, også tabulator og U+00A0 (cleanJoinName i joinTrip.js gjør det
--    samme). Navnenøkkelen (private.member_name_key) er det rensede navnet etter NFKC, med små bokstaver. Æ, Ø og Å gjøres
--    små uansett databasens locale (translate), så «øystein» og «Øystein» er like.
-- 2. join_trip(p_slug, p_code, p_name):
--    - Etter låsen: et navn med samme nøkkel som en annen rad med role = 'participant' på turen gir 'Navnet er i bruk.'.
--      Arrangørens navn teller ikke. Sjekken gjelder ved ny innmelding, og når egen nøkkel endres. Den som blir med på
--      nytt med samme nøkkel, godtas alltid, også når det alt finnes dubletter (de fra før Oslo-testen blir stående).
--    - Navnet lagres trimmet og med indre mellomrom slått sammen. Lengden (2–50) sjekkes på det renskede navnet.
--    - Ingen unik indeks: låsen gjør at to innmeldinger på samme tur ikke kan sjekke samtidig, og gamle dubletter skal ikke
--      stoppe migrasjonen. En økt kobles aldri til en gammel deltaker på navn.
--    - Kodesjekken, lagplasseringen og feilmeldingene som fantes fra før, er uendret. Lagplasseringen teller alle rader,
--      så en fjernet deltaker som blir med igjen, havner på laget med færrest medlemmer.
-- 3. Fjerning: turens arrangør kan slette rader med role = 'participant' (members_delete). Innsendinger og bilder peker
--    på brukeren (auth.users), ikke på raden, så laget beholder poeng og innsendinger, og bildene blir liggende.
--    Slettinger sendes ikke i sanntid (se 202612030002_sanntid.sql). Den fjernede ser det ved neste fokus eller lasting.
-- 4. Klienten kan bare oppdatere team_id i trip_members (før: alle kolonner for arrangøren). Da kan ikke arrangøren endre
--    role eller navn direkte for å omgå regelen. join_trip er security definer og oppdaterer navnet selv.
--
-- Leses av et menneske før `npx supabase db push`.

-- Usynlige formattegn: myk bindestrek, nullbredde mellomrom, skjøter og ikke-skjøter, ordskjøt og BOM.
-- Blanke tegn: [[:space:]] (blant annet mellomrom og tabulator) og resten av \s i JavaScript.
create or replace function private.clean_member_name(p_name text) returns text
language sql immutable set search_path = pg_catalog, pg_temp
as $$
  select btrim(regexp_replace(
    normalize(regexp_replace(p_name, '[\u00ad\u200b-\u200d\u2060\ufeff]', '', 'g'), NFC),
    '[[:space:]\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+', ' ', 'g'), ' ')
$$;

-- NFKC gjør bokstaver med full bredde og andre kompatibilitetstegn om til vanlige tegn, så «Ｋｅｖｉｎ» får samme nøkkel
-- som «Kevin». Renskingen kjøres etter NFKC, fordi NFKC kan gi nye mellomrom.
create or replace function private.member_name_key(p_name text) returns text
language sql immutable set search_path = pg_catalog, pg_temp
as $$ select translate(lower(private.clean_member_name(normalize(p_name, NFKC))), 'ÆØÅ', 'æøå') $$;

revoke all on function private.clean_member_name(text), private.member_name_key(text) from public, anon, authenticated;

create or replace function public.join_trip(p_slug text, p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = public, extensions, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_name text := private.clean_member_name(p_name);
  v_key text := private.member_name_key(p_name);
  v_trip uuid;
  v_hash text;
  v_team uuid;
  v_own_key text;
  v_is_member boolean;
begin
  if v_user is null then raise exception 'Logg inn først.'; end if;
  if coalesce(length(v_name), 0) not between 2 and 50 then raise exception 'Navn må være 2–50 tegn.'; end if;
  select t.id, a.code_hash into v_trip, v_hash
    from public.trips t join private.trip_access a on a.trip_id = t.id
    where t.slug = p_slug;
  if v_trip is null or v_hash is null or crypt(p_code, v_hash) is distinct from v_hash then
    raise exception 'Ugyldig invitasjonskode.';
  end if;

  perform pg_advisory_xact_lock(hashtext('join_trip'), hashtext(v_trip::text));

  select true, private.member_name_key(m.display_name) into v_is_member, v_own_key
    from public.trip_members m where m.trip_id = v_trip and m.user_id = v_user;

  if (v_is_member is null or v_own_key is distinct from v_key) and exists (
    select 1 from public.trip_members m
    where m.trip_id = v_trip and m.user_id <> v_user and m.role = 'participant'
      and private.member_name_key(m.display_name) = v_key
  ) then
    raise exception 'Navnet er i bruk.';
  end if;

  if v_is_member then
    update public.trip_members set display_name = v_name where trip_id = v_trip and user_id = v_user;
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
    values (v_trip, v_user, v_name, v_team);
  return v_trip;
end;
$$;
revoke all on function public.join_trip(text, text, text) from public, anon;
grant execute on function public.join_trip(text, text, text) to authenticated;

-- Klienten kan bare flytte deltakere mellom lag. revoke fjerner også eventuelle kolonnerettigheter.
revoke update on public.trip_members from authenticated;
grant update (team_id) on public.trip_members to authenticated;

grant delete on public.trip_members to authenticated;
create policy members_delete on public.trip_members for delete to authenticated
  using ((select private.is_organizer(trip_id)) and role = 'participant');
