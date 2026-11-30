-- Story 2.4: klienten lagrer et KI-utkast som tur (status draft) med programposter, poster og lag (AD-17).
-- Feiler en innsetting etter turen, sletter klienten turen igjen. Derfor får arrangøren lov å slette
-- sin egen tur, men bare mens den er et utkast. Programposter, poster, lag og arrangørraden forsvinner
-- med on delete cascade. En publisert tur kan ikke slettes.

grant delete on public.trips to authenticated;

create policy trips_delete on public.trips for delete to authenticated
  using ((select private.is_organizer(id)) and status = 'draft');
