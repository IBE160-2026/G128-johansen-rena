-- Story 6.1: egen grense for KI-forslag til én post (beslutning Kevin 2026-12-03). Hver bruker kan be om høyst
-- 30 forslag, i tillegg til de 10 utkastene fra 202612030001. Edge Function regenerate-part tar en plass med
-- claim_ai_generation('post') før den kaller KI-en. generate-trip kaller fortsatt claim_ai_generation() uten
-- argument og får grensen for utkast som før.
-- Tallene må være like MAX_AI_DRAFTS_PER_USER og MAX_AI_POST_SUGGESTIONS i src/lib/aiDraft.js (testes i tests/aiDraft.test.js).
--
-- Nullstille eller øke for én bruker (kjøres i SQL Editor av en administrator), per kind:
--   delete from private.ai_generations where user_id = '<bruker-id>' and kind = 'draft';   -- utkast
--   delete from private.ai_generations where user_id = '<bruker-id>' and kind = 'post';    -- forslag til poster

-- Radene som finnes, er utkast (default 'draft').
alter table private.ai_generations
  add column kind text not null default 'draft' check (kind in ('draft', 'post'));
create index ai_generations_user_kind_idx on private.ai_generations (user_id, kind);

-- Den gamle funksjonen uten argument slettes. Ellers ville to funksjoner med samme navn gjort
-- rpc('claim_ai_generation') tvetydig. Den nye har p_kind med default, så kallet uten argument virker som før.
drop function public.claim_ai_generation();

-- Tar en plass av typen p_kind for den innloggede brukeren. Gir false når grensen er nådd, ved ukjent type og for
-- anonyme brukere. Plassen gis ikke tilbake.
create function public.claim_ai_generation(p_kind text default 'draft') returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_user uuid := (select auth.uid());
  v_max integer := case p_kind when 'draft' then 10 when 'post' then 30 end;
begin
  if v_max is null then return false; end if;
  if v_user is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then return false; end if;
  -- to samtidige kall for samme bruker må vente på hverandre, ellers kunne begge tatt den siste plassen
  perform pg_advisory_xact_lock(hashtext('ai_generations'), hashtext(v_user::text));
  if (select count(*) from private.ai_generations where user_id = v_user and kind = p_kind) >= v_max then return false; end if;
  insert into private.ai_generations (user_id, kind) values (v_user, p_kind);
  return true;
end;
$$;
revoke all on function public.claim_ai_generation(text) from public, anon;
grant execute on function public.claim_ai_generation(text) to authenticated;
