-- Lekcja 7: każdy wiersz ma właściciela, a baza pokazuje tylko własne wiersze.
-- Wklej całość w Supabase → SQL Editor i kliknij Run. Można uruchomić ponownie.
-- Wymaga tabel z lekcji 5 i 6. Niczego nie usuwa.
begin;

-- 1. Właściciel. Wpisuje go baza: to zalogowana osoba. Usunięcie konta usuwa jego dane.
alter table public.conversations add column if not exists user_id uuid default auth.uid() references auth.users (id) on delete cascade;
alter table public.messages      add column if not exists user_id uuid default auth.uid() references auth.users (id) on delete cascade;
alter table public.user_profiles add column if not exists user_id uuid default auth.uid() references auth.users (id) on delete cascade;
alter table public.documents     add column if not exists user_id uuid default auth.uid() references auth.users (id) on delete cascade;
alter table public.chunks        add column if not exists user_id uuid default auth.uid() references auth.users (id) on delete cascade;

-- 2. Jedna osoba ma jeden profil. Stary profil miał numer wpisany ręcznie, więc przesuwamy licznik.
create unique index if not exists user_profiles_user_id_key on public.user_profiles (user_id);
select setval(pg_get_serial_sequence('public.user_profiles', 'id'), (select coalesce(max(id), 0) + 1 from public.user_profiles), false);

-- 3. RLS włączony we wszystkich tabelach.
alter table public.conversations enable row level security;
alter table public.messages      enable row level security;
alter table public.user_profiles enable row level security;
alter table public.documents     enable row level security;
alter table public.chunks        enable row level security;

-- 4. Polityki: tylko własne wiersze. Wiadomości i fragmentów nie da się dopiąć do cudzej rozmowy ani dokumentu.
drop policy if exists "tylko wlasne rozmowy" on public.conversations;
create policy "tylko wlasne rozmowy" on public.conversations for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "tylko wlasne wiadomosci" on public.messages;
create policy "tylko wlasne wiadomosci" on public.messages for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));

drop policy if exists "tylko wlasny profil" on public.user_profiles;
create policy "tylko wlasny profil" on public.user_profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "tylko wlasne dokumenty" on public.documents;
create policy "tylko wlasne dokumenty" on public.documents for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "tylko wlasne fragmenty" on public.chunks;
create policy "tylko wlasne fragmenty" on public.chunks for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid())));

-- 5. Zalogowani korzystają z tabel w granicach polityk, niezalogowani wcale.
grant select, insert, update, delete on table public.conversations, public.messages, public.user_profiles, public.documents, public.chunks to authenticated;
revoke all on table public.conversations, public.messages, public.user_profiles, public.documents, public.chunks from anon;

-- 6. Wyszukiwanie w bazie wiedzy zwraca tylko własne fragmenty.
create or replace function public.match_chunks (query_embedding extensions.vector(1536), match_count int default 3)
returns table (id bigint, document_id bigint, title text, content text, similarity float)
language sql stable security invoker set search_path = public, extensions as $$
  select c.id, c.document_id, d.title, c.content, 1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c join public.documents d on d.id = c.document_id
  where c.user_id = (select auth.uid()) and d.user_id = (select auth.uid())
  order by c.embedding <=> query_embedding limit match_count;
$$;
revoke execute on function public.match_chunks from public, anon;
grant execute on function public.match_chunks to authenticated;

commit;
