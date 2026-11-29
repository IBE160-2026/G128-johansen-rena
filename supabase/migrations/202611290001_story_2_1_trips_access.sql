-- Story 2.1: arrangøren logger inn med magisk lenke og kan opprette turer.
-- Gir trips status/area/theme, lar en innlogget e-postbruker (ikke anonym) sette inn en tur
-- og lager arrangørraden i trip_members automatisk (AD-8, AD-17). Ingen organizer_id, ingen RPC.

alter table public.trips
  add column status text not null default 'draft' check (status in ('draft', 'published')),
  add column area jsonb,
  add column theme jsonb;

-- Kolonnevis lesetilgang, som i den første migrasjonen (destination leses fortsatt bare via RPC).
grant select (status, area, theme) on public.trips to authenticated;

-- Innsetting: klienten lager id selv og setter inn uten returning (trips_read krever medlemskap).
grant insert (id, slug, name, destination, description, start_date, end_date, announcement, status, area, theme)
  on public.trips to authenticated;

create policy trips_insert on public.trips for insert to authenticated
  with check (coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false);

-- Arrangørraden lages i samme transaksjon som turen. Uten innlogget bruker (for eksempel seed
-- kjørt som postgres) lages ingen rad.
create function private.add_trip_organizer() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_name text := trim(split_part(coalesce(auth.jwt()->>'email', ''), '@', 1));
begin
  if v_user is null then return new; end if;
  if length(v_name) not between 1 and 50 then v_name := 'Arrangør'; end if;
  insert into public.trip_members (trip_id, user_id, display_name, role)
    values (new.id, v_user, v_name, 'organizer');
  return new;
end;
$$;
revoke all on function private.add_trip_organizer() from public, anon, authenticated;

create trigger trips_add_organizer
  after insert on public.trips
  for each row execute function private.add_trip_organizer();
