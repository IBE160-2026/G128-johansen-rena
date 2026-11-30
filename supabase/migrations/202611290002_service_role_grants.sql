-- Nye Supabase-prosjekter gir ikke lenger service_role tilgang til tabeller i public automatisk.
-- service_role brukes bare på serveren og i live-testen (secret key, aldri i frontend), og går forbi RLS.
-- Uten disse rettighetene kan verken live-testen rydde opp eller senere administrasjon lese tabellene.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
