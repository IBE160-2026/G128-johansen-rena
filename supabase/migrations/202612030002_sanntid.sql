-- Sanntid i live-modus (Story 4.3 og 5.4, SM-5). Appen lytter på endringer i disse tabellene (TripContext.jsx),
-- men Supabase sender bare endringer for tabeller som ligger i publikasjonen supabase_realtime. Før denne
-- migrasjonen lå ingen av dem der, så ledertavlen, køen og programmet ble ikke oppdatert uten ny lasting.
--
-- Tilgang: Realtime sjekker RLS for hver mottaker, så en deltaker får bare endringer i rader hen kan lese
-- (private.is_member). private.trip_access legges ikke inn.
--
-- Kjent begrensning: Supabase kan ikke filtrere slettinger på trip_id når tabellen har RLS (den gamle raden
-- har da bare primærnøkkelen). En slettet programpost eller et slettet bilde kommer derfor ikke som hendelse
-- til de andre. De ser det ved neste endring, når nettet kommer tilbake, eller ved ny lasting.
--
-- Migrasjonen kan kjøres flere ganger: tabeller som alt er med, hoppes over.

do $$
declare
  v_table text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime; -- finnes alltid i Supabase, men ikke i en tom Postgres
  end if;
  foreach v_table in array array['trips', 'trip_members', 'teams', 'program_items', 'checkpoints', 'submissions', 'photos'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
