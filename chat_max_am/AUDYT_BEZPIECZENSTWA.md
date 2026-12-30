# Audyt bezpieczeństwa

Drugi przegląd, 31 grudnia 2026, wersja v10.01, po dodaniu zabezpieczeń. Wykonał go osobny asystent, który tylko czytał kod.

## Otwarte

| Gdzie | Co może pójść źle | Jak sprawdzić | Waga | Poprawka |
|---|---|---|---|---|
| `lib/security.ts` (`isAdmin`), rejestracja | Kto pierwszy założy konto na wolny adres z `ADMIN_EMAILS`, zostaje administratorem. | Supabase → Authentication → Users: czy wszystkie te adresy mają konta. | wysoka | Założyć konta przed wpisaniem adresów, docelowo rozpoznawać po `user.id`. |
| `app/api/login/route.ts` | Limity są na osobę, a konto może założyć każdy, więc wiele kont mnoży koszt. | Założyć drugie konto testowe: ma pełny limit. | średnia | Łączny limit aplikacji albo zamknięta rejestracja; limit wydatków u dostawcy. |
| `app/briefings/page.tsx` | Streszczenia zdarzeń z webhooka widzi każde konto. | Wejść na `/briefings` z nowego konta. | średnia | Wpisy z webhooka tylko dla administratora. |
| `app/api/knowledge/route.ts`, `baza-konta.sql` | Administrator dodaje dokumenty tylko sobie, a zakaz dla innych jest w aplikacji, nie w RLS. | Zapytać z drugiego konta o dokument administratora. | średnia | Zdecydować, czy baza ma być wspólna, i zapisać to w RLS. |
| `app/api/triage`, `missions`, `history`, `dashboard`, webhook, profil | Te miejsca mają limity i stały format wyniku, ale nie mają filtra zwrotów, numerów kart i wycieku instrukcji. | Wkleić do triage mail z testowym numerem karty. | średnia | Wspólna kontrola wejścia i wyniku także tam. |
| `lib/blocked-phrases.ts`, `lib/output-filter.ts` | Lista zwrotów łapie proste próby; opisanie instrukcji własnymi słowami przejdzie. | Poprosić o opis zasad innymi słowami. | niska | Nie trzymać w instrukcji niczego, co musi być tajne. |

## Naprawione w v10.01

| Gdzie | Co mogło pójść źle | Poprawka |
|---|---|---|
| notatki | Notatki żyły w pamięci serwera i znikały po restarcie. | Tabela `notes` z RLS „tylko własne”. |
| `/api/chat` | Stary, nieużywany endpoint omijał dzienny limit tokenów i filtr instrukcji. | Endpoint wyłączony. |
| historia rozmowy | Przeglądarka mogła przysłać dowolnie długą, zmyśloną historię. | Najwyżej 60 wiadomości i 60 000 znaków; w wiadomości użytkownika tylko tekst i zdjęcie. |
| licznik tokenów | Przerwana odpowiedź liczyła się jako 0, a równoczesne pytania nie widziały się nawzajem. | Rezerwacja przed pracą i szacunek dla przerwanego kroku. |
| `app/api/agent/route.ts` | Długie zadanie mogło zostać ucięte przed pokazaniem wyniku. | 90 sekund zamiast 60. |
| reguły wejścia i wyjścia | Blokowały pytanie o tryb programisty w telefonie i zdanie o przycisku lokalizacji. | Węższe reguły i testy. |
| rejestr zdarzeń | Jedno konto mogło zalać panel odmowami. | Brak dostępu zapisywany raz na 10 minut. |

## Czego nie sprawdzono

- Ustawień w panelach Supabase i Vercel; ocena dotyczy plików SQL i kodu.
- Podatności w zależnościach, historii Git i całego kodu ekranu.
- Własnego limitu prób logowania: aplikacja go nie ma, polega na Supabase.
- Zachowania wszystkich modeli przy próbach ataku.
