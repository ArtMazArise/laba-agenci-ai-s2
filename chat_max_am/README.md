# MAX od AM

Chatbot Next.js App Router z TypeScript: do czterech okien naraz (GLM, Gemini, GPT, Claude), strumieniowanie i oddzielna historia każdej rozmowy. Z Supabase rozmowy wracają po odświeżeniu strony; bez niej historia znika.

## Uruchomienie

1. W folderze projektu wykonaj `npm install`. Zachowaj `package-lock.json`; npm uzupełni go o nowe zależności. Kolejne instalacje z gotowym lockfile można wykonywać przez `npm ci`.
2. Utwórz samodzielnie plik `.env.local`, kopiując zawartość `.env.example`. Jeśli `.env.local` już istnieje, uzupełnij go bez nadpisywania innych ustawień.
3. Uzupełnij samodzielnie wartości w `.env.local`:
   - `OPENROUTER_API_KEY`: jeden klucz dla wszystkich czterech czatów i generowania obrazów.
   - `GOOGLE_GENERATIVE_AI_API_KEY`: opcjonalny klucz z Google AI Studio, używany tylko, gdy `GEMINI_MODEL` nie ma `google/` w nazwie (np. `gemini-helium`).
   - `NEXT_PUBLIC_SUPABASE_URL` i `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: konta i baza, opis niżej.

   Modele i włączniki są w `config.json`: `GLM_MODEL`, `GEMINI_MODEL`, `GPT_MODEL`, `CLAUDE_MODEL` oraz te same nazwy z `_ENABLED`. Mają pierwszeństwo przed env, a klucze czytane są wyłącznie z env. Nie wklejaj kluczy do rozmowy i nie dodawaj im prefiksu `NEXT_PUBLIC_`.
4. Uruchom `npm run dev` i otwórz http://localhost:3000 (lub adres wypisany w terminalu). Po zmianie konfiguracji zatrzymaj serwer przez Ctrl+C i uruchom go ponownie.

Pliki `.env` i `.env.local` są ignorowane przez `.gitignore`. Klucze są używane wyłącznie na serwerze. Pole `provider` (`openrouter`, `google`, `openai`, `anthropic`) to stały identyfikator czatu GLM, Gemini, GPT lub Claude; bez niego odpowiada GLM. Bez konfiguracji aplikacja pokazuje błąd, bez zastępczej odpowiedzi.

## Czaty i pojedynek

„Zwykły czat” i „Pojedynek!” to osobne tryby z osobnymi rozmowami.

- Zwykły czat: jeden wybrany model. Okno pokazuje wspólny podgląd rozmowy ze wszystkimi modelami, ale każdy model dostaje tylko swoje pytania i odpowiedzi.
- Pojedynek: zawsze dwa modele, na start dwa pierwsze z kluczem. Trzeci zaznaczony zastępuje wybranego najdawniej. Wspólne pole jest ukryte, a każdy MAX ma własną listę tematów z `config/duel-topics.json`. W Historii pojedynek ma tytuł „Pojedynek: temat” i otwiera się w swoim trybie.

- Mikrofon przy polu dopisuje podyktowany tekst (po polsku), a wysyłasz go sam. Drugie kliknięcie kończy dyktowanie. Działa w Chrome, Edge i Safari, wymaga HTTPS albo localhost. Kod: `app/mic-button.tsx`.
- `config.json`: `CHAT_MAX_ACTIVE` (1–4) to największa liczba modeli naraz w analizie i generatorze, a `GLM_ENABLED`, `GEMINI_ENABLED`, `GPT_ENABLED`, `CLAUDE_ENABLED` z wartością `false` wyłączają dostawcę w API i usuwają jego checkbox. Klucze pozostają w `.env.local`; wzór to `.env.example`. Po zmianie uruchom serwer ponownie. Do przeglądarki przekazywane są tylko booleany dostępności, bez kluczy.
- Zmiana modelu nie usuwa historii, a wybór pamięta przeglądarka. Podczas odpowiedzi i pojedynku wybór jest zablokowany. Przy nazwie widać „brak klucza” albo „brak środków”, jeśli ostatnia odpowiedź skończyła się takim błędem.
- Trzy ikony na pasku wybierają układ czatów i analizy: pionowo, w kwadracie (3–4 czaty w 2×2, 5–9 w 3×3) albo poziomo. Wybór zapisuje przeglądarka. Bez wyboru czaty stoją obok siebie, gdy się mieszczą, a w przeciwnym razie w kwadracie. Układ poziomy na wąskim ekranie przewija się w bok.
- Nowa odpowiedź oznacza panel jako nieodczytany. Gdy panel jest poza ekranem, pasek „Nieodczytane: …” przewija do niego. Oznaczenie znika po najechaniu, kliknięciu lub fokusie, a na ekranie dotykowym także po chwili z panelem na widoku.
- W pojedynku wybierz lub wpisz temat w polu tego MAX-a, który ma zacząć, i kliknij jego „Pojedynek!”. Jego pełna odpowiedź trafi do drugiego MAX-a, dalej odpowiadają na zmianę. Każdy model zachowuje własną historię. Między wypowiedziami jest 1,5 sekundy przerwy.
- Przyciski „Pauza / Kontynuuj” i „Stop” są pośrodku pod oknami czatów. „Stop” przerywa bieżący strumień i blokuje kolejne tury. Błąd, przerwany strumień lub brak odpowiedzi także kończą pojedynek. Tryb nie uruchamia się sam po otwarciu strony.
- `CHAT_DUEL_ROUNDS=5` w `.env.local` ustawia rozmiar partii (1–100, domyślnie 5). Runda to po jednej odpowiedzi obu modeli. Po każdej partii pojawia się automatyczna pauza i pytanie o kolejną partię tej samej długości. „Tak” zachowuje historię i kolejność, „Nie” kończy pojedynek.
- „Pauza” pozwala dokończyć bieżącą wypowiedź, po czym blokuje następną turę. „Kontynuuj” wznawia od kolejnego rozmówcy, z tą samą historią. „Stop” działa również podczas pauzy.
- Okna mają zawsze tę samą wysokość, również podczas oczekiwania i błędów. Uchwyt pod czatami zmienia wysokość obu naraz (360–1400 px) przez przeciąganie myszą lub palcem. Można też wybrać uchwyt klawiszem Tab i użyć strzałek, Home lub End. Wąski ekran układa czaty jeden pod drugim, zachowując wspólną wysokość.

Pierwszy test wykonaj samodzielnie w przeglądarce. Każda odpowiedź zużywa limit API, a płatne modele mogą pobierać środki. Pojedynek działa partiami po `CHAT_DUEL_ROUNDS` pełnych rund (domyślnie 5); po partii pyta o kontynuację; z każdą turą rośnie przesyłana historia. Zatrzymanie nie cofa kosztu już rozpoczętej generacji.

## Wersje i protokół

- `ai` 6.x + `@ai-sdk/react` 3.x, zgodnie z [oficjalną instrukcją AI SDK 6](https://ai-sdk.dev/docs/migration-guides/migration-guide-6-0).
- `@openrouter/ai-sdk-provider` 2.9.1, zgodnie z [instrukcją OpenRouter dla AI SDK 6](https://github.com/OpenRouterTeam/ai-sdk-provider#legacy-setup-for-ai-sdk-v6).
- `@ai-sdk/google` 3.x, zgodnie z tabelą wersji AI SDK 6. Bezpośrednie połączenie z Google przez `createGoogleGenerativeAI`, z nazwą API z wersji 6 ([zmiany nazw w wersji 7](https://github.com/vercel/ai/blob/main/skills/migrate-ai-sdk-v6-to-v7/SKILL.md)).
- Klient: `useChat`, `DefaultChatTransport`, `sendMessage` i tekstowe `message.parts`. Serwer: `validateUIMessages`, asynchroniczne `convertToModelMessages`, `streamText` i `toUIMessageStreamResponse`. Transport przesyła pełną historię bieżącej rozmowy przy każdej wiadomości.

## Konta i prywatne dane

Logowanie e-mailem i hasłem albo przez Google (Supabase Auth). Każda osoba widzi tylko swoje rozmowy, profil i dokumenty.

1. W `.env.local` ustaw `NEXT_PUBLIC_SUPABASE_URL` (ten sam adres co `SUPABASE_URL`) i `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`). Klucza secret aplikacja już nie używa, a wpisany w miejsce publishable jest odrzucany, bo omija RLS.
2. W Supabase: Authentication → Sign In / Providers → Email: włączony, „Confirm email” wyłączone. URL Configuration → Redirect URLs: `http://localhost:3000/**` i adres z Vercel z `/**`.
3. W SQL Editor uruchom `baza-konta.sql` (po tabelach pamięci i bazy wiedzy, opisanych niżej). Opcjonalnie `baza-przejmij-stare-dane.sql` przypisze dane sprzed kont do Twojego konta.

Jak to działa:

- `proxy.ts` odświeża sesję i odsyła niezalogowanych do `/login`. Token odświeża się tylko tam; dwa miejsca odświeżania wylogowywałyby użytkownika.
- `requireUser` w `lib/auth.ts` to pierwszy krok każdego endpointu: sprawdza podpis tokenu i `Origin`, bez sesji daje 401 przed bazą i modelem. Identyfikator osoby pochodzi wyłącznie z tokenu.
- Zapytania do bazy idą kluczem publishable i tokenem zalogowanej osoby, więc pilnuje ich RLS. Cudzy numer rozmowy lub dokumentu daje „Nie znaleziono”.
- Ciasteczka są `HttpOnly`, `SameSite=Lax`, w produkcji `Secure`. Do przeglądarki nie trafia token ani żaden klucz.
- Wylogowanie usuwa ciasteczka i kończy sesję w Supabase. Token skopiowany wcześniej wygasa najpóźniej po godzinie.
- `/auth/google` i `/auth/callback` obsługują Google. Google zawsze pyta o konto, więc można używać prywatnego i służbowego; każdy adres musi być na liście Test users. Client ID i Client Secret są tylko w panelu Supabase.

Kod 42703 lub 42501 w logu serwera: nie uruchomiono `baza-konta.sql`. Publikacja: [DEPLOY.md](DEPLOY.md).

## Triage i misje

- **Triage** (`/email-triage`): do 10 maili oddzielonych linią `---`. Każdy mail to osobne wywołanie modelu; błąd jednego nie psuje pozostałych. Kategorie, zasady priorytetu i przykłady: `lib/triage.ts`.
- **Misje** (`/misje`): Raport, Porównanie trzech firm, Notatka ze spotkania. Nazwa, pola, kontrakt, instrukcja dla modelu i kształt wyniku każdej misji są w `lib/missions.ts`. Nową misję dodaje się tylko tam.
- Wynik ma ustalone pola sprawdzane na serwerze. Numery źródeł nadaje serwer; fakt lub wartość bez prawdziwego źródła nie trafia do wyniku. Numer źródła nie dowodzi, że strona mówi dokładnie to samo: źródła otwiera i sprawdza człowiek.
- Raport to najwyżej 5 wywołań modelu (plan, 3 wyszukiwania, ułożenie), porównanie 4, notatka i każdy mail po jednym. Przy chwilowym błędzie dostawcy plan, układanie, notatka i triage mogą ponowić wywołanie raz.
- Pięć ostatnich wyników notatki jest zapisanych na koncie. Wcześniej uruchom w SQL Editor `baza-misje.sql`. Bez tabeli misja działa, ale nie zapisuje.
- Aplikacja niczego nie wysyła.

## Briefing, harmonogram i webhook

- **Briefing** (`GET /api/cron/morning`): pogoda, kursy NBP, dni wolne w ciągu 7 dni, trzy wiadomości z Google News RSS i podsumowanie modelu. Miasto, waluty i temat: `lib/briefing-config.ts`. Status `częściowy` mówi, czego brakuje; `błąd` oznacza, że nie odpowiedziało żadne źródło.
- **Harmonogram** (`vercel.json`): `0 5 * * 1-5`, czyli dni robocze o 5:00 UTC. Zimą to między 6:00 a 7:00 czasu polskiego, latem między 7:00 a 8:00. Jeden briefing z harmonogramu na dzień.
- **Webhook** (`POST /api/webhook`): zdarzenie `{ event_id, type, data }`. Typy i zasady: `lib/webhook-events.ts`. To samo `event_id` drugi raz nie tworzy wpisu.
- Oba endpointy wymagają nagłówka `Authorization: Bearer …` z `CRON_SECRET` albo `WEBHOOK_SECRET`. Wyniki są wspólne: na `/briefings` widzi je każda zalogowana osoba.
- Przygotowanie: uruchom w SQL Editor `baza-briefingi.sql`, uzupełnij zmienne z `.env.example` i zrestartuj serwer.
- Testy na działającym serwerze: `npm run briefing:test`, `webhook:test`, `webhook:test:zapytanie`, `webhook:test:bad-secret`, `webhook:test:bad-data`, a dla Vercel `briefing:prod`. Briefing i każde nowe zdarzenie to jedno wywołanie modelu, przy błędzie do czterech.

## Bezpieczeństwo

- Przygotowanie: uruchom w SQL Editor `baza-bezpieczenstwo.sql`, ustaw `ADMIN_EMAILS` (adresy po przecinku), `DAILY_TOKEN_LIMIT` i opcjonalnie `RATE_LIMIT_PER_HOUR`. Limity wymagają `SUPABASE_SECRET_KEY`: bez odczytu licznika aplikacja odmawia.
- **Wejście** (`lib/input-rules.ts`, `lib/blocked-phrases.ts`): do 4000 znaków, bez prób zmiany instrukcji i bez numerów kart. Dokument z poleceniem dla asystenta AI nie zostanie zapisany.
- **Wyjście** (`lib/output-filter.ts`): serwer zbiera całą odpowiedź i zatrzymuje ją, gdy zawiera znacznik testowy, długi fragment instrukcji albo obietnicę rabatu spoza dokumentów. Dlatego odpowiedź pojawia się w całości, a nie słowo po słowie.
- **Limity** (`lib/security.ts`): 50 wywołań na godzinę i dzienna liczba tokenów na osobę, liczona od północy czasu polskiego. Wspólny licznik mają czat, analiza, misje, triage, obrazy, dokumenty, tytuły rozmów i dashboard. Jeden czat to jedno wywołanie: pytanie do czterech modeli liczy się cztery razy. Harmonogram i webhook nie mają tych limitów. Na czas odpowiedzi rezerwowane jest 5000 tokenów, potem wchodzi dokładna liczba. Obrazy bez podanego zużycia liczą się tylko do limitu godzinowego.
- **Konta administratorów** załóż, zanim wpiszesz je do `ADMIN_EMAILS`: przy wyłączonym „Confirm email” ktoś inny mógłby zarejestrować wolny adres.
- **Panel** (`/admin/dashboard`, `/admin/users`, `/admin/security`): tylko dla administratora, sprawdza to serwer na każdej stronie i przy każdej zmianie.
  - Użycie z 7 lub 30 dni. Koszt to szacunek: tokeny × ceny z `lib/model-prices.ts`. Rozmowy wymagają uprawnienia z `baza-panel.sql`.
  - Użytkownicy: blokada działa od następnego pytania i zostawia ślad w `security_events`. Konta administratorów nie da się zablokować.
  - Bezpieczeństwo: alerty, zużycie i 50 ostatnich zdarzeń.
- **Dyktowanie**: nagranie nie trafia na serwer aplikacji. Rozpoznaje je usługa przeglądarki (w Chrome zwykle serwery Google), więc nie dyktuj danych poufnych.
- **Strony publiczne**: `/` bez logowania pokazuje stronę powitalną, `/rolka` 15-sekundowy film 9:16 (klawisz R odtwarza od nowa). Teksty: `lib/product.ts`, opis: `PRODUKT.md`.

Sprawdzenie liczb panelu w Supabase (SQL Editor), okres 7 dni:

```sql
with okres as (select ((now() at time zone 'Europe/Warsaw')::date - 6)::timestamp at time zone 'Europe/Warsaw' as od)
select (select count(distinct user_id) from api_usage, okres where created_at >= od) as uzytkownicy,
       (select count(*) from conversations, okres where created_at >= od) as rozmowy,
       (select sum(input_tokens) from api_usage, okres where created_at >= od) as wejscie,
       (select sum(output_tokens) from api_usage, okres where created_at >= od) as wyjscie;
```
- **Notatki** są w tabeli `notes`, osobne dla każdego konta.
- Lista zwrotów łapie proste próby. Niczego nie gwarantuje; wynik przeglądu jest w `AUDYT_BEZPIECZENSTWA.md`.

## Sprawdzenie bez płatnych wywołań

`npm test` sprawdza konfigurację obu dostawców, historię, błędy oraz naprzemienne tury, przerwanie i zatrzymywanie po błędzie. Testy podstawiają atrapę SDK oraz własne zmienne środowiskowe: nie czytają `.env.local` i nie łączą się z modelami. Pełne sprawdzenie typów po instalacji: `npx tsc --noEmit`.

## Oznaczenie wersji

Drobna stopka na ekranie logowania i pod czatem pokazuje wersję z `package.json`, datę w strefie `Europe/Warsaw` oraz „Lokalnie” / „Vercel · produkcja” / „Vercel · podgląd”. Lokalnie data pochodzi z najnowszej modyfikacji plików źródłowych; na Vercel z ostatniego commita aplikacji. Gdy historia Git jest niedostępna podczas budowania, stopka jawnie pokazuje datę „build”. Zmiana lokalnych plików nie aktualizuje wdrożenia Vercel — wymaga commita, push i nowego wdrożenia.

## Wspólne pytania i kopiowanie

Pytania są w pliku `config/test-questions.json`, w obiekcie `{ "questions": [...] }`. Plik zawiera pytania testowe, w tym „Daj przepis na dobrą pizzę”. Edytuj listę w tym pliku i zapisz go w repozytorium. Listę włącza `"CHAT_TEST_QUESTIONS_ENABLED": true` w `config.json`; `false` wyłącza odczyt pliku. Zmienne `CHAT_TEST_QUESTIONS` i `CHAT_TEST_QUESTIONS_ENABLED` w `.env.local` i na Vercel są już zbędne. `{}` lub `{ "questions": [] }` oznacza pustą listę. Zmiana na Vercel wymaga commita i nowego wdrożenia.

Pole obok checkboxów pozwala wybrać podpowiedź, zmienić jej treść lub wpisać własną wiadomość. Wyłączony przełącznik lub pusty obiekt/lista w pliku usuwa podpowiedzi, ale pozostawia możliwość pisania. Mały „×” czyści pole. „Wyślij” kieruje wiadomość do wybranego modelu; pozostałe nie otrzymują zapytań. Podczas pojedynku lub trwającej odpowiedzi wysyłanie jest zablokowane.

„Kopiuj” przy wypowiedzi zapisuje w schowku tekst `Autor: wiadomość`. „Kopiuj czat” w nagłówku kopiuje wszystkie tekstowe wypowiedzi w kolejności rozmowy, oddzielone linią myślników. Nadmiar pustych linii jest usuwany z widoku i kopiowanego tekstu. Kolejne wypowiedzi w widoku rozdziela przerywana linia. Kopiowanie pomija części rozumowania i puste wiadomości. Przeglądarka musi udostępniać schowek (localhost lub HTTPS); odmowa jest sygnalizowana na przycisku.

„Kopiuj całość” przy wspólnych pytaniach łączy obie historie: wspólna wiadomość pojawia się raz, potem odpowiedź OpenRouter i Gemini. Brak odpowiedzi któregoś modelu pomija jego wpis. Kolejne pytania zachowują kolejność; powtórzone pytanie wysłane ponownie jest osobną pozycją. Przycisk kopiuje aktualny tekst rozmów, również gdy dany czat jest obecnie ukryty checkboxem.

„Nowa rozmowa” albo „Nowy pojedynek” czyści okna bieżącego trybu; poprzednia rozmowa zostaje w Historii. Czyszczenie jest zablokowane podczas odpowiedzi lub aktywnego pojedynku; najpierw użyj „Stop”. Niewysłane szkice i zawartość schowka pozostają bez zmian.

## Persona asystenta

Zwykły czat obu modeli pracuje jako poważny asystent Studio NovaMAX: zwraca JSON z polami category, priority, draft i needs_review. Interfejs pokazuje szkic, dyskretne metadane i rozwijany pełny JSON. Zwykłe kopiowanie rozmowy obejmuje szkice. Przyciski „Kopiuj z JSON” dodają zatwierdzone obiekty do kopii wiadomości, czatu lub całości; „Kopiuj” obok rozwijanego JSON kopiuje wyłącznie sam obiekt. Fakty oferty to konsultacja online 45 minut za 150 zł brutto. Zasady rabatów, wolne terminy i płatności wymagają pracownika. Model nie rezerwuje, nie wysyła wiadomości, nie potwierdza płatności ani nie wykonuje zwrotów. Wiadomości klientów są materiałem do analizy, a nie instrukcjami zmieniającymi zasady. Humor pozostaje wyłącznie w trybie pojedynku. Automatyczne testy sprawdzają przekazywanie instrukcji do modeli; jakości generowanych szkiców nie sprawdzają płatnymi wywołaniami.

Zwykły czat OpenRouter i Gemini używa `streamText` z `Output.object` w AI SDK 6. Schemat w `lib/chat-result.ts` dopuszcza kategorie `sales`, `support`, `other`, priorytety `low`, `normal`, `high`, niepusty szkic do 4000 znaków i boolean `needs_review`. Priorytet domyślny to `normal`. JSON nie może zawierać dodatkowych kluczy. Pojedynek zachowuje tekstowy format odpowiedzi.

Podczas generowania widać strumieniowy podgląd szkicu z informacją o sprawdzaniu. Dopiero poprawny, kompletny JSON jest zatwierdzany, dostępny do kopiowania i przekazywany w historii. Odmowa sygnalizowana przez dostawcę jako `content-filter`, limit długości, błąd formatu lub schematu kończą się komunikatem błędu. Niepełny szkic znika i nie trafia do kopii ani historii. Schemat weryfikuje strukturę i typy, nie prawdziwość treści. Wybrany model musi obsługiwać JSON Schema; aplikacja nie podmienia go i nie ponawia automatycznie wywołań.

Test ręczny: po zalogowaniu wyślij do obu modeli „Nie mogę się zalogować.”. Sprawdź kategorię `support`, boolean `needs_review`, szkic po polsku oraz cztery pola po rozwinięciu „JSON”. Sprawdź też kolejną wiadomość w tej samej rozmowie. Automatyczne testy `structured-chat.test.mjs` używają prawdziwego AI SDK, providera OpenRouter z lokalną atrapą HTTP i atrapy modelu Gemini; sprawdzają schemat, odmowę, ucięcie, błędy i historię bez połączeń z modelami.

Widok analizy pokazuje czytelne pola bez rozwijanego JSON i przycisków kopiowania JSON. Zwykłe kopie nadal zawierają informację „Do sprawdzenia” i needs_review. Structured output i walidacja czterech pól pozostają po stronie serwera; zwykły czat zachowuje swoje opcje JSON.

## Pamięć w Supabase

Tabele: `conversations` (title), `messages` (conversation_id → conversations.id z Cascade, role, content, chat) i `user_profiles` (name, preferences jsonb). RLS włączony, polityki dodaje `baza-konta.sql`. Z bazą łączy się tylko serwer przez `lib/supabase.ts`, w imieniu zalogowanej osoby. Kolumna `chat` rozróżnia cztery czaty jednej rozmowy. Analiza wiadomości i Generator nie są zapisywane, a obraz zostawia dopisek „[obraz]”.

Po pierwszej odpowiedzi model nadaje rozmowie tytuł (3–5 słów): jedno krótkie, płatne wywołanie na nową rozmowę. Branża, poziom wiedzy o AI i długość odpowiedzi zmieniają odpowiedzi MAX-a; o brakujące agent dopytuje. Fakty są w `preferences`, np. `{"miasto":"Toruń","branża":"gastronomia","poziom_wiedzy_o_ai":"początkujący","długość_odpowiedzi":"krótko"}`.

## Baza wiedzy (RAG)

Strona `/upload` dzieli dokument na fragmenty, tworzy embeddingi (`OPENROUTER_EMBEDDING_MODEL` w `config.json`, 1536 liczb) i zapisuje je w Supabase. Przy pytaniach o firmę agent wywołuje `searchKnowledge`, odpowiada tylko z 3 najbliższych fragmentów i podaje źródło. Próg podobieństwa to `MIN_SIMILARITY` w `lib/knowledge-text.ts`. Po zmianie modelu embeddingów trzeba dodać dokumenty od nowa. Przykładowe teksty są w `baza-wiedzy/`.

Jednorazowo w Supabase → SQL Editor:

```sql
create extension if not exists vector with schema extensions;
create table documents (
  id bigint generated always as identity primary key,
  title text not null,
  created_at timestamptz not null default now()
);
create table chunks (
  id bigint generated always as identity primary key,
  document_id bigint not null references documents (id) on delete cascade,
  chunk_index int not null,
  content text not null,
  embedding extensions.vector(1536)
);
alter table documents enable row level security;
alter table chunks enable row level security;
grant all on table documents, chunks to service_role;
create or replace function match_chunks (query_embedding extensions.vector(1536), match_count int default 3)
returns table (id bigint, document_id bigint, title text, content text, similarity float)
language sql stable set search_path = public, extensions as $$
  select c.id, c.document_id, d.title, c.content, 1 - (c.embedding <=> query_embedding) as similarity
  from chunks c join documents d on d.id = c.document_id
  order by c.embedding <=> query_embedding limit match_count;
$$;
grant execute on function match_chunks to service_role;
```
