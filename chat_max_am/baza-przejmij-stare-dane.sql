-- Opcjonalnie, raz, po założeniu swojego konta w aplikacji.
-- Rozmowy, profil i dokumenty sprzed kont nie mają właściciela, więc nikt ich nie widzi.
-- Wpisz swój e-mail w jednym miejscu poniżej i kliknij Run: dane bez właściciela trafią na Twoje konto.
do $$
declare
  moj_email text := 'TU_WPISZ_SWOJ_EMAIL';
  ja uuid;
begin
  select id into ja from auth.users where lower(email) = lower(moj_email);
  if ja is null then raise exception 'Nie ma konta z adresem %. Najpierw załóż je w aplikacji.', moj_email; end if;
  update public.conversations set user_id = ja where user_id is null;
  update public.messages      set user_id = ja where user_id is null;
  update public.documents     set user_id = ja where user_id is null;
  update public.chunks        set user_id = ja where user_id is null;
  -- Profil jest jeden na osobę: stary przejmujemy tylko wtedy, gdy nowego jeszcze nie ma.
  if not exists (select 1 from public.user_profiles where user_id = ja) then
    update public.user_profiles set user_id = ja where id = (select min(id) from public.user_profiles where user_id is null);
  end if;
end $$;
