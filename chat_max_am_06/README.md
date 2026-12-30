# MAX od AM

Chatbot Next.js App Router z TypeScript: do czterech okien naraz (GLM, Gemini, GPT, Claude), strumieniowanie i oddzielna historia każdej rozmowy. Z Supabase rozmowy wracają po odświeżeniu strony; bez niej historia znika.

## Uruchomienie

1. W folderze projektu wykonaj `npm install`. Zachowaj `package-lock.json`; npm uzupełni go o nowe zależności. Kolejne instalacje z gotowym lockfile można wykonywać przez `npm ci`.
2. Utwórz samodzielnie plik `.env.local`, kopiując zawartość `.env.example`. Jeśli `.env.local` już istnieje, uzupełnij go bez nadpisywania innych ustawień.
3. Uzupełnij samodzielnie wartości w `.env.local`:
   - `OPENROUTER_API_KEY`: jeden klucz dla wszystkich czterech czatów i generowania obrazów.
   - `GOOGLE_GENERATIVE_AI_API_KEY`: opcjonalny klucz z Google AI Studio, używany tylko, gdy `GEMINI_MODEL` nie ma `google/` w nazwie (np. `gemini-helium`).
   - `CHAT_PASSWORD` i `SESSION_SECRET`: ochrona dostępu, opis niżej.

   Modele i włączniki są w `config.json`: `GLM_MODEL`, `GEMINI_MODEL`, `GPT_MODEL`, `CLAUDE_MODEL` oraz te same nazwy z `_ENABLED`. Mają pierwszeństwo przed env, a klucze czytane są wyłącznie z env. Nie wklejaj kluczy do rozmowy i nie dodawaj prefiksu `NEXT_PUBLIC_`.
4. Uruchom `npm run dev` i otwórz http://localhost:3000 (lub adres wypisany w terminalu). Po zmianie konfiguracji zatrzymaj serwer przez Ctrl+C i uruchom go ponownie.

Pliki `.env` i `.env.local` są ignorowane przez `.gitignore`. Klucze są używane wyłącznie na serwerze. Pole `provider` (`openrouter`, `google`, `openai`, `anthropic`) to stały identyfikator czatu GLM, Gemini, GPT lub Claude; bez niego odpowiada GLM. Bez konfiguracji aplikacja pokazuje błąd, bez zastępczej odpowiedzi.

## Czaty i pojedynek

Pojedynek jest dostępny tylko przy dokładnie dwóch zaznaczonych czatach, w dowolnej parze. W układzie telefonu (szerokość do 850 px albo wybrany „Telefon”) czaty są zawsze jeden pod drugim, a ich liczbę ogranicza `CHAT_MAX_ACTIVE_PHONE`. Kolejny zaznaczony ponad limit zastępuje najdawniej zaznaczony. Przy innej liczbie niż dwa przyciski pojedynku są ukryte. Na start zaznaczone są najwyżej dwa pierwsze czaty, które mają klucz.

- `config.json`: `CHAT_MAX_ACTIVE` (1–4) to największa liczba czatów naraz, a `GLM_ENABLED`, `GEMINI_ENABLED`, `GPT_ENABLED`, `CLAUDE_ENABLED` z wartością `false` wyłączają dostawcę w API i usuwają jego checkbox. Klucze pozostają w `.env.local`; wzór to `.env.example`. Po zmianie uruchom serwer ponownie. Do przeglądarki przekazywane są tylko booleany dostępności, bez kluczy.
- Checkboxy „Aktywne czaty” na stronie pozwalają przełączyć się na od jednego do czterech dostępnych modeli bez edycji plików. Ukrycie okna nie usuwa historii; wybór obowiązuje do odświeżenia strony. Podczas odpowiedzi i pojedynku checkboxy są zablokowane. Przy nazwie widać „brak klucza” albo „brak środków”, jeśli ostatnia odpowiedź skończyła się takim błędem.
- Trzy ikony na pasku wybierają układ czatów i analizy: pionowo, w kwadracie (3–4 czaty w 2×2, 5–9 w 3×3) albo poziomo. Wybór zapisuje przeglądarka. Bez wyboru czaty stoją obok siebie, gdy się mieszczą, a w przeciwnym razie w kwadracie. Układ poziomy na wąskim ekranie przewija się w bok.
- Nowa odpowiedź oznacza panel jako nieodczytany. Gdy panel jest poza ekranem, pasek „Nieodczytane: …” przewija do niego. Oznaczenie znika po najechaniu, kliknięciu lub fokusie, a na ekranie dotykowym także po chwili z panelem na widoku.
- Własne pole pod każdym oknem wysyła wiadomość tylko do tego dostawcy.
- Obok „Ślij” przy każdym czacie jest „Pojedynek!”. Wpisz temat w polu tego MAX-a, który ma zacząć, i kliknij jego „Pojedynek!”. Oba czaty muszą być aktywne i gotowe. Jego pełna odpowiedź trafi do drugiego MAX-a, dalej odpowiadają na zmianę. Każdy model zachowuje własną historię. Między wypowiedziami jest 1,5 sekundy przerwy.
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

Bez bazy danych. Dark i animacje pozostają w aplikacji.

## Hasło warsztatowe i sesja

Cała konfiguracja pozostaje w `.env.local` (wzór: `.env.example`). Nie nadpisuj istniejącego pliku ani kluczy dostawców.

1. Dodaj `CHAT_PASSWORD=` i po znaku `=` wpisz własne hasło warsztatowe (1–512 znaków, nie same spacje). Nie udostępniaj go w rozmowie.
2. `SESSION_SECRET` został wygenerowany lokalnie kryptograficznie i dopisany do istniejącego `.env.local`, bez odczytu jego wcześniejszej zawartości. Nie kopiuj na niego pustego pola z przykładu. Przy nowej instalacji wygenerujesz sekret poleceniem `node scripts/generate-session-secret.mjs`; kolejne uruchomienie dopisuje nową wartość i unieważnia wcześniejsze sesje. Skrypt nigdy nie wypisuje sekretu.
3. Lokalnie `AUTH_STATE_DIR` zostaw puste — serwer użyje ignorowanego przez Git katalogu `.auth-state/`. Zrestartuj `npm run dev` po zmianie `.env.local`.

Hasło porównywane jest wyłącznie na serwerze. Sesja trwa 8 godzin i ma podpis HMAC oparty na `SESSION_SECRET`. Cookie zawiera tylko losowy identyfikator sesji, datę wygaśnięcia oraz podpis: bez hasła i kluczy API. Ustawienia: `HttpOnly`, `SameSite=Strict`, `Path=/`, a w produkcji także `Secure`. Strona i `/api/chat` sprawdzają sesję przed dostępem do czatu, obu dostawców i modeli. Brak sesji daje 401, brak konfiguracji lub magazynu daje 503; ochrona nigdy nie wyłącza się sama. Żądania logowania, wyjścia i zalogowanego czatu muszą mieć prawidłowy `Origin`.

„Wyjdź” zatrzymuje odpowiedzi i pojedynek, unieważnia sesję po stronie serwera, usuwa cookie i wraca do ekranu hasła. Skopiowane wcześniej cookie też przestaje działać. Zmiana hasła lub sekretu unieważnia stare sesje.

W lokalnym `npm run dev` domyślnie działa `AUTH_LEARNING_MODE=true`: po wyczerpaniu limitu błędnych prób wystarczy odświeżyć ekran hasła klawiszem F5, aby dostać nowy limit prób. Nie trzeba czekać 15 minut. Ustawienie `AUTH_LEARNING_MODE=false` przywraca pełny limit również lokalnie. W produkcji tryb nauki jest zawsze wyłączony: po wyczerpaniu limitu błędów obowiązuje 15-minutowe okno liczone od pierwszego błędu. Limit dotyczy całego wspólnego hasła warsztatowego, więc błędy jednej osoby mogą chwilowo zablokować logowanie pozostałym. Już zalogowane sesje pozostają aktywne. Limit i identyfikatory sesji zapisują się w pliku stanu; licznik nie zależy od cookie, adresu IP ani pamięci procesu. Atomowa blokada plikowa chroni również przed równoczesnymi próbami. Sukces nie kasuje wcześniejszych błędów w oknie. Po każdej z dozwolonych błędnych prób serwer prosi tylko jeden aktywny model o żart. Pierwszy MAX jest losowany na serwerze; przy kolejnych próbach w tym samym ekranie Gemini i OpenRouter odpowiadają naprzemiennie. Przy jednym aktywnym modelu odpowiada on sam. F5 zaczyna nowe losowanie. To jawny wyjątek na ekranie logowania; zużywa limit API i ewentualne środki dostawców. Modele dostają wyłącznie stały prompt, bez wpisanego hasła ani danych z formularza. Wykonywane jest jedno wywołanie na próbę, bez ponowień. OpenRouter ma 30 sekund i 1024 tokeny, Gemini 30 sekund i 180 tokenów. Komunikaty odróżniają przekroczenie czasu, brak tekstu, wyczerpanie tokenów i błędy HTTP dostawcy. Brak konfiguracji, pusty tekst lub błąd daje jawny komunikat „Żart niedostępny”, bez lokalnej imitacji. Kolejne żądania po wyczerpaniu prób nie uruchamiają modeli. `/api/chat` nadal wymaga sesji i nigdy nie wywołuje modelu bez niej.

Limit błędnych prób ustawia `CHAT_MAX_ATTEMPTS` w `.env.local` (domyślnie 5; zakres 1–100). Ekran pokazuje licznik błędów i „ZABLOKOWANO” po wyczerpaniu limitu, bez instrukcji odświeżania.

### Hosting

Instrukcje publikacji na własnym GitHub, konfiguracji Vercel i obowiązkowych testów hasła po wdrożeniu: [DEPLOY.md](DEPLOY.md).

Na Vercel sesje i limit prób korzystają z prywatnego Vercel Blob Store przez `BLOB_READ_WRITE_TOKEN`. Bez niego logowanie jest zablokowane. Wspólne odczyty bez cache i warunkowe zapisy ETag zapewniają spójny stan przy wielu instancjach. Magazyn nie zawiera haseł ani kluczy API; nie zapisuje też historii czatu. Nie dodano bazy danych.

Lokalnie nadal używany jest ignorowany katalog `.auth-state/`. Przy własnym serwerze można wskazać `AUTH_STATE_DIR` jako trwały katalog współdzielony przez wszystkie instancje. Dysk lokalny funkcji serverless lub `/tmp` nie zapewnia globalnego limitu. Niedostępny lub uszkodzony magazyn blokuje dostęp zamiast zerować licznik.

### Sprawdzenia ręczne w przeglądarce

Po ustawieniu hasła i restarcie serwera (błędne hasło uruchomi teraz generowanie żartów przez aktywne modele):

1. W prywatnym oknie przeglądarki zobacz ekran „Wpisz hasło”. Wpisz jeden raz błędne hasło: komunikat o 2 pozostałych próbach i żarty aktywnych MAX-ów.
2. Wpisz prawidłowe hasło: zobaczysz czaty. Nie wysyłaj wiadomości do modeli w ramach tego testu.
3. Kliknij „Wyjdź”: ekran hasła wraca; odświeżenie nadal nie pokazuje czatu.
4. Lokalnie sprawdź limit błędnych prób: po ostatniej pojawi się „ZABLOKOWANO”. Odśwież stronę i sprawdź poprawne hasło — bez czekania. W produkcji lub przy wyłączonym trybie nauki F5 nie resetuje blokady 15-minutowej.
5. Opcjonalnie w konsoli przeglądarki wykonaj `fetch('/api/chat', {method: 'POST', credentials: 'omit'}).then(r => console.log(r.status))`. Oczekiwane 401; brak cookie zatrzymuje żądanie przed modelem.

Automatyczne testy używają oddzielnego katalogu tymczasowego, sztucznych haseł i sekretów. Nie odczytują rzeczywistego `.env.local`, nie zmieniają limitu warsztatu i nie wykonują płatnych wywołań. Obejmują dobre i złe hasło, trzecią próbę, blokadę równoległych prób i nowych instancji, wyjście i odrzucanie starej sesji, wygaśnięcie/podmianę cookie, zmianę hasła, brak konfiguracji, niedostępny magazyn, cookie produkcyjne oraz 401 obu modeli bez sesji, reset prób w lokalnym trybie nauki, zgodność Origin/Host i generowanie żartów bez przekazywania hasła.

## Sprawdzenie bez płatnych wywołań

`npm test` sprawdza konfigurację obu dostawców, historię, błędy oraz naprzemienne tury, przerwanie i zatrzymywanie po błędzie. Testy podstawiają atrapę SDK oraz własne zmienne środowiskowe: nie czytają `.env.local` i nie łączą się z modelami. Pełne sprawdzenie typów po instalacji: `npx tsc --noEmit`.

## Oznaczenie wersji

Drobna stopka na ekranie hasła i pod czatem pokazuje wersję z `package.json`, datę w strefie `Europe/Warsaw` oraz „Lokalnie” / „Vercel · produkcja” / „Vercel · podgląd”. Lokalnie data pochodzi z najnowszej modyfikacji plików źródłowych; na Vercel z ostatniego commita aplikacji. Gdy historia Git jest niedostępna podczas budowania, stopka jawnie pokazuje datę „build”. Zmiana lokalnych plików nie aktualizuje wdrożenia Vercel — wymaga commita, push i nowego wdrożenia.

## Wspólne pytania i kopiowanie

Pytania są w pliku `config/test-questions.json`, w obiekcie `{ "questions": [...] }`. Plik zawiera pytania testowe, w tym „Daj przepis na dobrą pizzę”. Edytuj listę w tym pliku i zapisz go w repozytorium. W `.env.local` oraz w Vercel używaj wyłącznie przełącznika `CHAT_TEST_QUESTIONS_ENABLED=true` lub `false`. Bez wartości `true` plik nie jest odczytywany. Stara zmienna `CHAT_TEST_QUESTIONS` nie jest już odczytywana i można ją usunąć z ustawień. `{}` lub `{ "questions": [] }` oznacza pustą listę. Po zmianie zmiennej lokalnie uruchom serwer ponownie, a na Vercel wykonaj nowe wdrożenie.

Pole obok checkboxów pozwala wybrać podpowiedź, zmienić jej treść lub wpisać własną wiadomość. Wyłączony przełącznik lub pusty obiekt/lista w pliku usuwa podpowiedzi, ale pozostawia możliwość pisania. Mały „×” czyści pole. „Wyślij” kieruje tę samą wiadomość równocześnie do zaznaczonych czatów; niezaznaczone modele nie otrzymują zapytań. Podczas pojedynku lub trwającej odpowiedzi wysyłanie jest zablokowane.

„Kopiuj” przy wypowiedzi zapisuje w schowku tekst `Autor: wiadomość`. „Kopiuj czat” w nagłówku kopiuje wszystkie tekstowe wypowiedzi w kolejności rozmowy, oddzielone linią myślników. Nadmiar pustych linii jest usuwany z widoku i kopiowanego tekstu. Kolejne wypowiedzi w widoku rozdziela przerywana linia. Kopiowanie pomija części rozumowania i puste wiadomości. Przeglądarka musi udostępniać schowek (localhost lub HTTPS); odmowa jest sygnalizowana na przycisku.

„Kopiuj całość” przy wspólnych pytaniach łączy obie historie: wspólna wiadomość pojawia się raz, potem odpowiedź OpenRouter i Gemini. Brak odpowiedzi któregoś modelu pomija jego wpis. Kolejne pytania zachowują kolejność; powtórzone pytanie wysłane ponownie jest osobną pozycją. Przycisk kopiuje aktualny tekst rozmów, również gdy dany czat jest obecnie ukryty checkboxem.

Pod „Kopiuj czat” znajduje się „Wyczyść” usuwające historię i błąd tego modelu. Pod „Kopiuj całość” jest „Wyczyść całość”, które usuwa historie obu modeli (również ukryte), błędy i licznik pojedynku. Czyszczenie jest zablokowane podczas odpowiedzi lub aktywnego pojedynku; najpierw użyj „Stop”. Niewysłane szkice i zawartość schowka pozostają bez zmian.

## Persona asystenta

Zwykły czat obu modeli pracuje jako poważny asystent Studio NovaMAX: zwraca JSON z polami category, priority, draft i needs_review. Interfejs pokazuje szkic, dyskretne metadane i rozwijany pełny JSON. Zwykłe kopiowanie rozmowy obejmuje szkice. Przyciski „Kopiuj z JSON” dodają zatwierdzone obiekty do kopii wiadomości, czatu lub całości; „Kopiuj” obok rozwijanego JSON kopiuje wyłącznie sam obiekt. Fakty oferty to konsultacja online 45 minut za 150 zł brutto. Zasady rabatów, wolne terminy i płatności wymagają pracownika. Model nie rezerwuje, nie wysyła wiadomości, nie potwierdza płatności ani nie wykonuje zwrotów. Wiadomości klientów są materiałem do analizy, a nie instrukcjami zmieniającymi zasady. Humor pozostaje wyłącznie w trybie pojedynku i żartach po błędnym haśle. Automatyczne testy sprawdzają przekazywanie instrukcji do modeli; jakości generowanych szkiców nie sprawdzają płatnymi wywołaniami.

Zwykły czat OpenRouter i Gemini używa `streamText` z `Output.object` w AI SDK 6. Schemat w `lib/chat-result.ts` dopuszcza kategorie `sales`, `support`, `other`, priorytety `low`, `normal`, `high`, niepusty szkic do 4000 znaków i boolean `needs_review`. Priorytet domyślny to `normal`. JSON nie może zawierać dodatkowych kluczy. Pojedynek zachowuje tekstowy format odpowiedzi.

Podczas generowania widać strumieniowy podgląd szkicu z informacją o sprawdzaniu. Dopiero poprawny, kompletny JSON jest zatwierdzany, dostępny do kopiowania i przekazywany w historii. Odmowa sygnalizowana przez dostawcę jako `content-filter`, limit długości, błąd formatu lub schematu kończą się komunikatem błędu. Niepełny szkic znika i nie trafia do kopii ani historii. Schemat weryfikuje strukturę i typy, nie prawdziwość treści. Wybrany model musi obsługiwać JSON Schema; aplikacja nie podmienia go i nie ponawia automatycznie wywołań.

Test ręczny: po zalogowaniu wyślij do obu modeli „Nie mogę się zalogować.”. Sprawdź kategorię `support`, boolean `needs_review`, szkic po polsku oraz cztery pola po rozwinięciu „JSON”. Sprawdź też kolejną wiadomość w tej samej rozmowie. Automatyczne testy `structured-chat.test.mjs` używają prawdziwego AI SDK, providera OpenRouter z lokalną atrapą HTTP i atrapy modelu Gemini; sprawdzają schemat, odmowę, ucięcie, błędy i historię bez połączeń z modelami.

Widok analizy pokazuje czytelne pola bez rozwijanego JSON i przycisków kopiowania JSON. Zwykłe kopie nadal zawierają informację „Do sprawdzenia” i needs_review. Structured output i walidacja czterech pól pozostają po stronie serwera; zwykły czat zachowuje swoje opcje JSON.

## Pamięć w Supabase

Tabele: `conversations` (title), `messages` (conversation_id → conversations.id z Cascade, role, content, chat) i `user_profiles` (name, preferences jsonb). RLS włączony, bez polityk. Z bazą łączy się tylko serwer przez `lib/supabase.ts`, zmiennymi `SUPABASE_URL` i `SUPABASE_SECRET_KEY` (klucz `sb_secret_…`, nie publishable). Kolumna `chat` rozróżnia cztery czaty jednej rozmowy. Analiza wiadomości i Generator nie są zapisywane, a obraz zostawia dopisek „[obraz]”.

Po pierwszej odpowiedzi model nadaje rozmowie tytuł (3–5 słów): jedno krótkie, płatne wywołanie na nową rozmowę. Branża, poziom wiedzy o AI i długość odpowiedzi zmieniają odpowiedzi MAX-a; o brakujące agent dopytuje. Fakty są w `preferences`, np. `{"miasto":"Toruń","branża":"gastronomia","poziom_wiedzy_o_ai":"początkujący","długość_odpowiedzi":"krótko"}`.

Kod 42501 w logu serwera: wklejono inny klucz niż secret albo rola `service_role` nie ma uprawnień do tabel; log podaje, który to przypadek.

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
