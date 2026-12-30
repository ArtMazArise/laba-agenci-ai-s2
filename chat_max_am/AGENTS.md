# Zasady tego projektu

- Pisz po polsku i krótko. Realizuj bieżący krok użytkownika.
- Widoczna wersja ma format `v10.xx`; obecna to `v10.01`.
- W oznaczeniu wersji pokazuj tylko numer. Nie dodawaj opisów jego znaczenia ani tematu.
- Przy kolejnej ukończonej zmianie aplikacji zwiększaj tylko `xx`, raz na spójny zestaw zmian.
- Prefiks `10` zmieniaj wyłącznie na wyraźny sygnał użytkownika.
- W `package.json` zachowuj poprawny SemVer: `0.10.1` odpowiada widocznemu `v10.01`. Synchronizuj wersję główną i pakietu głównego w `package-lock.json`. Stopka formatuje ją automatycznie.
- Nie odczytuj ani nie wypisuj istniejących sekretów. Nie wykonuj samodzielnie płatnych wywołań modeli.

## Dostęp

- Endpoint dla człowieka najpierw wywołuje `requireUser`. Dane osoby czyta tylko jej połączeniem (`user.db`), pod kontrolą RLS.
- Świadome wyjątki: tabele `api_usage` i `security_events` obsługuje tylko `lib/security.ts` kluczem secret, po sprawdzeniu logowania, a tabela `briefings` korzysta z klucza secret (`serviceDatabase`), bo wpisy są wspólne, a endpointy dla automatu (`/api/cron/morning`, `/api/webhook`) sprawdzają sekret z nagłówka `Authorization` zamiast zalogowanej osoby. Odmowa to 401, zanim ruszy baza lub model.
- Kluczem secret nie czytaj rozmów, notatek, profili ani bazy wiedzy. Sekretu nie umieszczaj w adresie URL.
- Agent niczego nie wysyła na zewnątrz.
- Każda nowa tabela z danymi osoby ma `user_id`, włączony RLS i politykę „tylko własne”. Notatki żyją w tabeli `notes`, nie w pamięci serwera.
- Endpoint z wywołaniem modelu zakładaj przez `guarded` albo `guardedChat` (`route.ts`), a pracę trzymaj w `handler.ts`: logowanie, limity, walidacja, dopiero potem model.
- Odpowiedź rozmowy przechodzi przez filtr wyjścia przed ekranem i przed zapisem. W zdarzeniach bezpieczeństwa nie zapisuj treści rozmów.
- Strony i zmiany tylko dla administratora sprawdza serwer (`isAdmin`); ukryty link nie jest zabezpieczeniem.

## Historia zmian

- Przy każdej kolejnej ukończonej zmianie dopisz krótki wpis do pliku `chat_max_am_v0N.txt` w katalogu aplikacji, gdzie `0N` odpowiada serii widocznej wersji (np. v04.xx → `chat_max_am_v04.txt`).
- Wpis zawiera dokładny numer wersji i zwięzłe podsumowanie. Między wpisami zostaw pustą linię. Zachowuj istniejącą historię, nie nadpisuj jej.
- Nie dopisuj sekretów ani treści prywatnych wiadomości. Nie zgaduj numerów dawnych zmian: niepotwierdzone wpisy oznacz jako zakres lub brak danych.
- Zmiany wyłącznie dokumentacji opisuj osobno przy bieżącej wersji, bez podbijania numeru aplikacji.
