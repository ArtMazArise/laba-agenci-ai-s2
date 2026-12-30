-- Lekcja 11: panel administratora liczy rozmowy.
-- Serwer dostaje dostęp tylko do właściciela i daty rozmowy, bez tytułu i treści.
-- Wklej w Supabase → SQL Editor i kliknij Run. Można uruchomić ponownie.
grant select (id, user_id, created_at) on table public.conversations to service_role;
