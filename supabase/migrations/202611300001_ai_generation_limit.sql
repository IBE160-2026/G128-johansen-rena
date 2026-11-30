-- Grense for KI-utkast (30.11): hver bruker kan be om høyst 10 utkast foreløpig, siden hvert kall til Claude koster
-- penger og alle med e-post kan registrere seg. Edge Function generate-trip tar en plass før den kaller KI-en.
-- Tallet må være likt MAX_AI_DRAFTS_PER_USER i src/lib/aiDraft.js (testes i tests/aiDraft.test.js).
--
-- Nullstille eller øke for én bruker (kjøres i SQL Editor av en administrator):
--   delete from private.ai_generations where user_id = '<bruker-id>';

create table private.ai_generations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index ai_generations_user_idx on private.ai_generations (user_id);

-- Ingen kan lese eller skrive tabellen direkte. Bare funksjonen under gjør det.
alter table private.ai_generations enable row level security;
revoke all on private.ai_generations from public, anon, authenticated;

-- Tar en plass for den innloggede brukeren. Gir false når grensen er nådd. Plassen gis ikke tilbake.
create function public.claim_ai_generation() returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_max constant integer := 10;
begin
  if v_user is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then return false; end if;
  -- to samtidige kall for samme bruker må vente på hverandre, ellers kunne begge tatt den siste plassen
  perform pg_advisory_xact_lock(hashtext('ai_generations'), hashtext(v_user::text));
  if (select count(*) from private.ai_generations where user_id = v_user) >= v_max then return false; end if;
  insert into private.ai_generations (user_id) values (v_user);
  return true;
end;
$$;
revoke all on function public.claim_ai_generation() from public, anon;
grant execute on function public.claim_ai_generation() to authenticated;
