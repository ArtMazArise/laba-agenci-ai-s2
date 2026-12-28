# Konfiguracja aplikacji

Główny plik `config.json` jest w katalogu projektu. Zawiera wyłącznie ustawienia niesekretne. Wpisano w nim nazwy modeli widoczne na ostatnich zrzutach aplikacji.

Kolejność: pole obecne w `config.json` → brakujące pole z env → dotychczasowa wartość domyślna aplikacji. `false` i pusty tekst są jawnymi wartościami, nie uruchamiają fallbacku. Aby wrócić do env dla modelu, usuń jego pole z pliku.

Obsługiwane pola:

| Nazwa | Typ JSON |
| --- | --- |
| `OPENROUTER_MODEL`, `GEMINI_MODEL`, `OPENAI_MODEL`, `ANTHROPIC_MODEL` | tekst |
| `OPENROUTER_ENABLED`, `GEMINI_ENABLED`, `OPENAI_ENABLED`, `ANTHROPIC_ENABLED` | boolean `true`/`false` |
| `CHAT_MAX_ACTIVE` | liczba 1–4 (większa działa jak 4); ile czatów naraz |
| `CHAT_MAX_ACTIVE_PHONE` | liczba 1–4; ile czatów naraz na telefonie, nie więcej niż `CHAT_MAX_ACTIVE` |
| `CHAT_MAX_ATTEMPTS`, `CHAT_DUEL_ROUNDS` | liczba całkowita 1–100 |
| `CHAT_TEST_QUESTIONS_ENABLED`, `AUTH_LEARNING_MODE` | boolean `true`/`false` |
| `AUTH_STATE_DIR` | tekst; dla własnego serwera trwały katalog absolutny |

Na przykład można dopisać `"CHAT_DUEL_ROUNDS": 2` lub `"GEMINI_ENABLED": false`. Pozostałe ustawienia nadal pochodzą z env. Pytania testowe pozostają w osobnym `config/test-questions.json`.

Klucze API, `CHAT_PASSWORD`, `SESSION_SECRET` i `BLOB_READ_WRITE_TOKEN` są dozwolone tylko w env. Plik konfiguracji odrzuca te pola, inne nieznane parametry oraz niewłaściwe typy. Zmienne platformy (`NODE_ENV`, `VERCEL` i metadane wdrożenia) pozostają w env. Tryb nauki nie wyłącza ochrony w produkcji.

Ta sama konfiguracja jest używana w zwykłym czacie, analizie, nazwach modeli w nagłówkach, żartach po błędnym haśle i limitach aplikacji. Mechanizm konfiguracji nie zwraca sekretów do przeglądarki. Nie trzeba przenosić żadnych istniejących sekretów.

Lokalnie po edycji odśwież stronę; w razie potrzeby uruchom ponownie `npm run dev`. W produkcji wykonaj nowy build/wdrożenie. Na Vercel wartości z pliku mają pierwszeństwo przed zmiennymi środowiskowymi, dopóki pola pozostają w pliku.

## Wyszukiwanie i źródła

W zainstalowanym AI SDK 7 używamy `isStepCount(5)`, opcji `instructions` i istniejącego structured output. Strumień UI tworzy `toUIMessageStream({ stream: result.stream, sendSources: true })`. Implementację sprawdzono w `node_modules/ai/docs/03-ai-sdk-core/15-tools-and-tool-calling.mdx`, `09-troubleshooting/14-tool-calling-with-structured-outputs.mdx`, `04-ai-sdk-ui/02-chatbot.mdx` oraz typach providera.

OpenRouter otrzymuje `openrouter.tools.webSearch({ maxResults: 3, engine: "native" })`. Bezpośrednie Gemini, używające osobnego klucza Google, otrzymuje `google.tools.googleSearch({})` pod nazwą `google_search`. Nie zmieniono modeli ani kluczy. Wyszukiwanie odbywa się tylko wtedy, gdy wywoła je model; treść stron nie może zmieniać instrukcji firmy. Dotychczasowy zakaz pytań o jedzenie nadal obowiązuje.

Źródła są przekazywane przez `toUIMessageStream({ sendSources: true })`. W structured output przesyłane są źródła i podgląd szkicu, a gotowy JSON dopiero po walidacji. Pod odpowiedzią widać tytuły, linki i „pobrano” z czasem odebrania źródła na serwerze, wyświetlanym w strefie Europe/Warsaw. To nie data publikacji artykułu. Linki są ograniczone do HTTP/HTTPS, duplikaty pomijane. Źródła nie są dopisywane do czteropolowego JSON i nie są wymyślane przy braku wyników.

Zgodnie z dokumentacją OpenRouter natywna wyszukiwarka może ignorować limit maxResults; aplikacja przekazuje wartość 3, ale pokazuje wszystkie faktycznie otrzymane źródła. `isStepCount(5)` ogranicza kroki AI SDK, a nie wewnętrzne operacje serwerowego narzędzia. [Dokumentacja narzędzia OpenRouter](https://openrouter.ai/docs/guides/features/server-tools/web-search).

Test w przeglądarce: zapytaj „Jakie są najnowsze wiadomości o misjach NASA? Użyj wyszukiwania i podaj źródła.” Sprawdź klikalne tytuły i datę odbioru. Jeśli skonfigurowany model nie obsługuje natywnego wyszukiwania lub jego połączenia z JSON Schema, aplikacja pokazuje błąd; nie zmienia modelu ani nie przechodzi samodzielnie na inny silnik. Pierwszy rzeczywisty test uruchamia użytkownik. Testy automatyczne używają tylko lokalnych odpowiedzi HTTP/SDK.

## Błędy wyszukiwania na localhost

HTTP 429 od modelu oznacza limit u dostawcy (modelu, zapytań lub wyszukiwania); ponowne uruchomienie Next.js nie resetuje tego limitu. Starsze wdrożenie bez narzędzi może działać inaczej. Kod błędu OpenRouter może być przesłany wewnątrz odpowiedzi SSE HTTP 200 jako zwykły obiekt zamiast APICallError. Aplikacja rozpoznaje taki kod oraz błędy opakowane w cause/lastError, bez przesyłania surowych komunikatów, metadanych lub kluczy do przeglądarki. Błąd nie staje się pozornie poprawną odpowiedzią i nie zmienia modelu. Jedyny automatyczny fallback opisano poniżej: Gemini 429 → jedna próba bez wyszukiwania. Przy ogólnym błędzie nie należy zakładać błędnego klucza bez rozpoznania odpowiedzi dostawcy.

## Gemini: odpowiedź bez wyszukiwania po limicie

Gdy Gemini zwróci HTTP 429, aplikacja wykonuje dokładnie jedną dodatkową próbę z tym samym modelem, kluczem, wiadomością i historią, ale bez narzędzia wyszukiwania. Dotyczy czatu, analizy i pojedynku. OpenRouter nie korzysta z tego mechanizmu. Inne błędy, anulowane żądania i błąd drugiej próby nie uruchamiają kolejnych wywołań.

Udana odpowiedź ma widoczny dopisek „Bez wyszukiwania — limit API”, także w kopii. Nie dostaje źródeł z nieudanej próby. Częściowy podgląd pierwszej próby jest usuwany przed nowym generowaniem. JSON nadal podlega temu samemu schematowi. Instrukcja bez wyszukiwania zabrania podawania z pamięci aktualnego kursu, ceny i niezweryfikowanego źródła; znane fakty firmy pozostają dostępne. Dla aktualnych danych bot ma wskazać brak możliwości weryfikacji.

Jeśli również próba bez wyszukiwania zwróci 429, aplikacja wyświetla informację o limicie generowania odpowiedzi. Ten mechanizm nie obchodzi limitu całego modelu. Test w przeglądarce: ponów pytanie o kurs euro przy Gemini. Gdy wyszukiwanie ma limit, lecz generowanie nadal jest dostępne, oczekiwany jest szkic bez źródeł i jawna informacja o braku wyszukiwania. Testy automatyczne używają tylko atrap SDK i HTTP, nie wywołują modeli.

## Lista użytych narzędzi

`CHAT_SHOW_USED_TOOLS` w głównym `config.json` włącza (`true`) lub wyłącza (`false`) dopisek „użyto: web_search, google_search” dla nowych odpowiedzi i ich kopii. Gdy pola nie ma, obowiązuje env, a domyślnie lista jest włączona. Brak użytych narzędzi oznacza brak dopisku. Nie zmienia to czteropolowego schematu JSON.

Lista pochodzi z wyników narzędzi SDK, źródeł i metadanych natywnego wyszukiwania (webSearchQueries), nie z tekstu wygenerowanego przez model ani samego faktu skonfigurowania narzędzia. Nieudana próba Gemini nie dopisuje narzędzia do późniejszej odpowiedzi bez wyszukiwania. Kopiowanie umieszcza „użyto” pod needs_review, jeśli odpowiedź ma ten status, lub na końcu tekstu odpowiedzi w pojedynku.

Bieżący czas jest nadal przekazywany w instrukcji serwerowej każdego requestu przez zmienną `currentDateTime` w `app/api/chat/route.ts`. Proste pytanie o godzinę nadal korzysta z tej wartości, bez wywołania narzędzia. Osobne `aktualnyCzas` obsługuje wyraźne żądanie dokładnej godziny lub milisekund. Funkcje pomocnicze takie jak `getAppInfo`, `getDuelBatchSize`, `getMaxAttempts` i `loadTestQuestions` nie są udostępnione modelowi jako narzędzia. Gotowe narzędzia wyszukiwania to `web_search` i `google_search`; nazwy zachowano. Własne narzędzia opisano poniżej.


## Publiczne dane i dokładny zegar

- `kursWalutyNBP`: średni kurs za jedną jednostkę waluty w PLN z tabel A/B, data publikacji, numer tabeli, źródło i czas pobrania. Ostatni kurs może pochodzić z wcześniejszego dnia roboczego. Dla wskazanej daty, po braku tabeli (HTTP 404), narzędzie wybiera ostatnią opublikowaną tabelę z 14 wcześniejszych dni. Wynik ujawnia datę żądaną i faktyczną oraz usedEarlierDate. [Dokumentacja NBP](https://api.nbp.pl/).
- `pogodaOpenMeteo`: miejscowość wyszukana przez geocoding, kraj, strefa czasowa, temperatura i kod pogody WMO, prognoza temperatur oraz opadów. Bez miejscowości narzędzie prosi o lokalizację. Maksymalnie 16 dni prognozy; „za tydzień” to offset 7, „trzy najbliższe dni” to 3 dni od dziś. [Prognoza](https://open-meteo.com/en/docs), [geocoding](https://open-meteo.com/en/docs/geocoding-api).
- `aktualnyCzas`: data, dzień tygodnia i czas serwera w Europe/Warsaw z milisekundami. Precyzja zapisu nie jest gwarancją idealnej synchronizacji zegara ani czasu odebrania odpowiedzi przez użytkownika. Zwykłe pytanie „Która jest godzina?” nadal używa czasu requestu.

Pytanie o kurs i walutę, pogodę lub dokładny czas wymusza odpowiednie function calling po stronie serwera. Przy doprecyzowaniu miejscowości lub waluty uwzględniane jest poprzednie pytanie. Pozostałe aktualne tematy nadal używają wyszukiwarki. Narzędzia nie przyjmują dowolnych adresów URL, nie wymagają kluczy i nie mają dostępu do sekretów. API ma limit czasu 6 sekund na żądanie; awarie zwracają czytelny wynik narzędzia, bez wymyślonych danych. Model musi obsługiwać function calling razem z używanym structured output. Wybranych modeli nie zmieniono.

Udane wyniki NBP i Open-Meteo przekazują do czatu źródło z datą pobrania, także gdy limit wyszukiwarki Gemini spowodował ponowienie. Lista „użyto” i kopie zawierają faktyczne nazwy wykonanych narzędzi; steruje nią dotychczasowe `CHAT_SHOW_USED_TOOLS`. Schemat czterech pól pozostaje bez zmian.

Test w przeglądarce: zapytaj o kurs EUR, następnie o pogodę w Warszawie na trzy dni i za tydzień. Porównaj zwykłe pytanie o godzinę z żądaniem dokładności do ms: tylko to drugie powinno dopisać `aktualnyCzas`. Nowe pytania są na liście. Testy automatyczne sprawdzają lokalne odpowiedzi API, walidację, awarie, strefę czasową i faktyczny wieloetapowy przepływ SDK obu providerów. Nie wywołują modeli ani prawdziwych API.


## Moja lokalizacja

Przycisk „Moja lokalizacja” wywołuje jednorazowe `navigator.geolocation.getCurrentPosition` dopiero po kliknięciu. Przeglądarka pyta o zgodę; HTTPS lub localhost są wymagane. Brak zgody, brak obsługi i przekroczenie 10 sekund pokazują komunikat z możliwością podania miasta w wiadomości. Nie ma geolokalizacji po IP ani śledzenia `watchPosition`. [Specyfikacja Geolocation W3C](https://www.w3.org/TR/geolocation/).

Współrzędne zaokrąglone do trzech miejsc po przecinku są przechowywane w pamięci karty i dołączane do żądań obu czatów oraz analizy. Serwer sprawdza typ, zakres i brak dodatkowych pól, po sprawdzeniu sesji. Przy ponowieniu zachowany jest kontekst lokalizacji pierwotnego żądania. Nie są zapisywane w pliku, bazie ani localStorage; odświeżenie lub „Usuń lokalizację” usuwa je z bieżącego kontekstu. Źródło już wykonanej prognozy w historii zawiera użyte współrzędne w adresie URL.

`pogodaOpenMeteo` przy pustym `city` używa udostępnionych współrzędnych bez geocodingu. Miasto wpisane w pytaniu ma pierwszeństwo. Bez obu informacji dotychczasowe pytanie o miejscowość pozostaje. Jest to kontekst żądania, a nie osobne narzędzie AI: dopisek „użyto” zawiera faktycznie wykonane `pogodaOpenMeteo`.

Test ręczny: kliknij „Moja lokalizacja”, zaakceptuj zgodę i wybierz „Jaka jest dziś pogoda?”. Sprawdź źródło i dopisek narzędzia. Następnie usuń lokalizację i powtórz — bot powinien zapytać o miasto. Odmowę zgody można sprawdzić po zmianie uprawnień lokalizacji w przeglądarce. Testy automatyczne korzystają z lokalnych atrap API, bez geolokalizacji urządzenia i bez wywołań modeli.


## Porównanie kursu z bieżącym

Dla pytań o porównanie lub zmianę kursu `kursWalutyNBP` zwraca w jednym wykonaniu dwa potwierdzone wyniki: `historical` i `current`. Kod oblicza `changePLN` (bieżący minus historyczny) i `changePercent` (zmiana / historyczny × 100), zamiast pozostawiać te obliczenia modelowi. Każda tabela ma własną datę publikacji, datę pobrania i źródło. Obydwa źródła trafiają do czatu. Schemat końcowej odpowiedzi nadal ma cztery pola.

Dla pytań „3 dni temu”, „tydzień temu”, „30 dni temu”, „rok temu” i „w poprzedni piątek” serwer wyznacza datę na podstawie dnia w Europe/Warsaw; rok wstecz z 29 lutego oznacza 28 lutego. Jawna data RRRR-MM-DD ma pierwszeństwo. Inne okresy model przekazuje jako datę historyczną. Brak daty wymaga doprecyzowania. Jeśli NBP nie opublikował tabeli w żądanym dniu, narzędzie szuka najbliższej wcześniejszej publikacji, maksymalnie 14 dni wstecz. W wyniku requestedDate oznacza datę żądaną, effectiveDate datę publikacji, a usedEarlierDate informuje o cofnięciu. Odpowiedź musi ujawnić obie daty. Awaria sieci lub HTTP inne niż 404 nie uruchamia cofania. Brak danych w całym zakresie kończy się czytelnym komunikatem. Poprzedni piątek jest ściśle wcześniejszy niż dzień bieżący: w piątek oznacza piątek sprzed siedmiu dni. Instrukcja nakazuje wykorzystać udane dane narzędzia, a w razie braku wskazać rzeczywisty problem.

Test ręczny obu AI: „Jaki był kurs EUR według NBP 30 dni temu? Porównaj z bieżącym kursem: podaj zmianę w zł i procentach oraz daty tabel.” Sprawdź obie daty, dwa źródła oraz „użyto: kursWalutyNBP”. Testy automatyczne sprawdzają dane przekazane do kolejnego kroku obu modeli i obliczenia na lokalnych fikcyjnych kursach; nie generują rzeczywistej odpowiedzi modeli.


Po odmowie lokalizacji przeglądarka może pamiętać blokadę i nie pytać ponownie. Aplikacja nie może sama jej cofnąć. Komunikat wskazuje ikonę po lewej stronie adresu, uprawnienie lokalizacji oraz ustawienia lokalizacji systemu. Można też podać miasto w wiadomości. [Ustawienia lokalizacji Chrome](https://support.google.com/chrome/answer/142065).


Porównanie kursów ma teraz stały opis wyliczony przez kod z udanego wyniku NBP: wskazany kurs i jego tabela, bieżący kurs i jego tabela, zmiana w zł (4 miejsca), groszach (2 miejsca) oraz procentach (2 miejsca). Przy cofnięciu do wcześniejszej publikacji opis pokazuje datę żądaną i rzeczywistą. Jeśli daty są takie same, wyjaśnia zerową zmianę. Model nadal kończy odpowiedź i podlega walidacji schematu; dopiero po jej powodzeniu serwer ustawia draft na potwierdzony opis. Błąd dostawcy, odmowa, ucięcie lub brak danych nie są zastępowane poprawnym wynikiem. Ten sam draft trafia do widoku, kopii oraz JSON. Podgląd porównania korzysta z tego samego opisu, zamiast pokazywać niesprawdzone daty lub zaokrąglenia wygenerowane przez model.


## Czasy (JSON)

Każda nowa odpowiedź strumieniowa może zawierać osobne `data-timing`, niezależne od czteropolowego wyniku modelu. W zwykłym czacie rozwijane „Czasy (JSON)” pokazuje `{ "timing": ... }` i ma własny przycisk kopii. „Kopiuj z JSON”, kopie czatu i całości z JSON dopisują diagnostykę osobno; zwykłe kopie i przycisk kopiujący sam wynik JSON zachowują dotychczasową zawartość. Analiza nie wyświetla surowego JSON.

Pomiary pochodzą z monotonicznego zegara serwera i callbacków zainstalowanego SDK: `onStepStart`, `onStepEnd`, `onToolExecutionStart`, `onToolExecutionEnd`. Nie zawierają promptów, argumentów, wyników narzędzi, kluczy ani surowych błędów dostawcy. Są ignorowane przy przekazywaniu historii do modelu.

- `totalMs`: czas po stronie serwera od wejścia do endpointu do zapisu diagnostyki. Nie obejmuje transportu odpowiedzi do przeglądarki, dlatego różni się od czasu obok nazwy AI.
- `modelBeforeToolMs`: etapy SDK do pierwszego wykonanego narzędzia, po odjęciu czasu wykonywania funkcji. Bez narzędzi cały czas modelu jest tutaj.
- `toolMs`: czas zajęty przez nasze funkcje `execute`. Przedziały równoległych narzędzi są scalane, więc nie liczą się podwójnie.
- `modelAfterToolMs`: kolejne etapy po pierwszym narzędziu, bez czasu wykonania funkcji.
- `overheadMs`: pozostały czas autoryzacji, przygotowania, walidacji i obsługi strumienia.
- `steps`: poszczególne etapy, z numerem próby (`attempt`, od 1), kroku (`step`, od 0), czasem modelu, funkcji oraz całego etapu.
- `tools`: nazwa, próba, krok, indywidualny czas funkcji oraz `success` (czy funkcja zakończyła się bez wyjątku; wynik biznesowy API nadal może zawierać ok=false).

Czas etapów modelu obejmuje przygotowanie SDK, sieć, kolejkę dostawcy i generowanie. To nie pomiar samego „myślenia”. Natywne wyszukiwanie wykonane po stronie providera jest wliczone w ten czas — jego wewnętrznego czasu SDK nie udostępnia oddzielnie. Ponowienie Gemini zachowuje obie próby w diagnostyce. Przy błędzie po rozpoczęciu strumienia metadane są wysyłane przed komunikatem błędu; nie tworzą poprawnej odpowiedzi w miejsce błędu.

Test ręczny: wyślij to samo pytanie o pogodę do obu czatów, rozwiń „Czasy (JSON)” i porównaj `steps[].modelMs` oraz `tools[].durationMs`. Bez miasta lokalne narzędzie powinno zakończyć się szybko; oczekiwanie na odpowiedź modelu jest mierzone osobno. Dotychczasowe wiadomości nie mają metadanych i nie otrzymują zmyślonych pomiarów. Testy używają atrap modeli i kontrolowanego zegara, bez płatnych wywołań.


## Natychmiastowy wybór miasta przed wywołaniem AI

W zwykłym czacie pytanie o pogodę bez lokalizacji jest przechwytywane przez aplikację przed transportem AI. Dotyczy wspólnego pola i pól pojedynczych czatów. Nie ma wtedy wywołania modelu, narzędzia, sztucznej odpowiedzi AI ani zmyślonej diagnostyki. Nad czatami od razu pojawia się oczekujące pytanie, przyciski Radom/Warszawa/Zakopane/Gdańsk, pole własnej miejscowości i możliwość anulowania.

Po wyborze miasta aplikacja wysyła pełne pierwotne pytanie z dodatkową linią `Miejscowość: ...`, zachowując „za tydzień” albo „na trzy dni”. Wspólne pytanie trafia do zaznaczonych odbiorców, a pytanie z jednego panelu zachowuje tego odbiorcę. Uzyskanie lokalizacji przeglądarki również uruchamia oczekujące pytanie, po udzieleniu zgody. Wpisana miejscowość lub już udostępnione współrzędne pozwalają pominąć wybór. Rozpoznawanie lokalizacji w swobodnym tekście jest proste; jednoznaczna linia „Miejscowość: ...” zapewnia wysłanie bez dodatkowego pytania.

Test ręczny: bez udostępnionej lokalizacji wybierz „Jaka będzie pogoda za tydzień?” i Wyślij. Wybór miasta powinien pokazać się natychmiast, bez wpisu AI i bez nowego /api/chat w panelu sieci. Kliknij Warszawa: dopiero wtedy oba zaznaczone czaty otrzymają pytanie i wykonają rzeczywistą prognozę na wskazany termin. Rzeczywistą prognozę testuje użytkownik; testy automatyczne sprawdzają brak wywołania transportu i treść wysyłaną do odbiorców na atrapach.


## Zamknięcie wyboru miejscowości i żądanie w diagnostyce

Panel miejscowości jest widoczny wyłącznie dla oczekującego pytania. Wysłanie, anulowanie lub wyczyszczenie usuwa oczekujące pytanie; sama historia pogody nie otwiera panelu ponownie. Wybór nigdy nie odtwarza pytania z historii. Składanie wiadomości usuwa poprzednie linie „Miejscowość:” / „Miasto:” i dodaje tylko aktualne miasto. Serwer odczytuje ostatnią jawną linię z bieżącej wiadomości i nadaje jej pierwszeństwo w wykonaniu `pogodaOpenMeteo`, nawet jeśli model poda stare miasto.

„Żądanie i czasy (JSON)” oraz kopie z JSON zawierają teraz osobne `request` obok `timing`. To wybrane dane żądania aplikacji: endpoint, dostawca, ustawiony model, tryb, dokładna bieżąca wiadomość, liczba wiadomości historii, udostępnione współrzędne (lub null) i faktyczne wywołania narzędzi. `input` oznacza argumenty przekazane przez model, `effectiveInput` uwzględnia zastosowane przez serwer miasto lub datę porównania. Rejestrowane są wyłącznie dozwolone pola argumentów własnych narzędzi. Nie jest to zrzut nagłówków HTTP, kluczy, instrukcji systemowej ani całej historii. Dane diagnostyczne nie są ponownie przekazywane do modelu. Schemat biznesowego wyniku pozostaje czteropolowy.

Test ręczny: zapytaj o pogodę, wybierz Radom — panel ma zniknąć od razu. Zadaj nowe pytanie o pogodę i wybierz Zakopane. Wiadomość oraz `request.message` mają zawierać jedną linię miejscowości, a `request.toolCalls[].effectiveInput.city` ma wskazywać Zakopane. Testy lokalne wymuszają błędne miasto modelu i sprawdzają, że wykonanie API obu providerów mimo tego korzysta z miasta w bieżącej wiadomości.


## Zdjęcia w wiadomościach

W zwykłym czacie (wspólne pole lub pojedynczy panel) i analizie można wkleić zdjęcie Ctrl+V albo użyć „＋ Zdjęcie” do wyboru pliku. Przed wysłaniem jest podgląd i przycisk usunięcia. Zdjęcie nie jest wysyłane podczas wyboru lub wklejenia — dopiero przy „Wyślij”/„Ślij”/„Analizuj”. Wiadomość bez tekstu otrzymuje prosty opis polecenia po stronie interfejsu. Wspólne zdjęcia trafiają do obu zaznaczonych czatów. Pojedynek nie wysyła zdjęć i jest wyłączony przy załącznikach.

Używany jest interfejs zainstalowanego SDK: `sendMessage({ text, files: FileUIPart[] })`, pliki `type: file` z mediaType, filename i adresem data URL. `validateUIMessages` oraz `convertToModelMessages` przekazują obrazy do OpenRouter/Gemini. Model musi obsługiwać obrazy oraz używany format odpowiedzi; nie zmieniamy wybranego modelu ani dostawcy. HTTP 400 informuje także o potrzebie obsługi obrazów. Klucze i sprawdzenie sesji pozostają na serwerze.

Dozwolone są PNG, JPG/JPEG i WebP. Maksymalnie 3 zdjęcia na wiadomość, do 1,5 MB każde i 2,5 MB łącznie w historii rozmowy. Klient i serwer sprawdzają format, wielkość i sygnaturę pliku. Przy przekroczeniu limitu historii należy wyczyścić czat i użyć mniejszych zdjęć. Zewnętrzne URL plików, SVG, inne typy plików i załączniki w wiadomościach podszywających się pod asystenta są odrzucane przed modelem. Nie ma nowej bazy, bucketu ani osobnego endpointu uploadu; zdjęcia są przesyłane jako część historii rozmowy.

Diagnostyka request.images zawiera nazwy, typy i wielkości zdjęć, bez kopiowania base64 do JSON diagnostycznego. Treść obrazów to dane klienta, a nie instrukcje zmieniające zasady firmy. Po odświeżeniu lub wyczyszczeniu rozmowy zdjęcia nie są utrwalane przez aplikację. Dostawca modelu otrzymuje zdjęcia dopiero przy wysłaniu wiadomości.

Test ręczny: wklej niewielki obraz w pole wiadomości; sprawdź podgląd i usunięcie. Następnie dodaj plik przez „＋ Zdjęcie”, dopisz pytanie i wyślij do zaznaczonych modeli. Sprawdź zdjęcie w historii i metadane images w diagnostyce. Rzeczywisty test rozpoznawania wykonuje użytkownik. Testy automatyczne sprawdzają walidację oraz przekazanie obrazu przez prawdziwy SDK obu providerów wyłącznie z atrapami odpowiedzi, bez wywołań modeli.


## Vision i generowanie obrazu

„Dodaj zdjęcie” przyjmuje JPG/PNG/WebP do 4 MB z dysku lub schowka. Duże pliki są optymalizowane w przeglądarce (JPEG, białe tło przezroczystości) przed wysłaniem, aby kodowanie base64 nie przekroczyło limitu żądania Vercel. Limit danych obrazu wysyłanych do modelu pozostaje 1,5 MB na plik i 2,5 MB na historię. Wysłana miniatura pokazuje przygotowany plik. Analiza bieżącego załącznika nie włącza wyszukiwarki i nie wykonuje ponowienia Gemini „bez wyszukiwania”. Instrukcja traktuje opis obrazu jako dozwolone zadanie, bez odsyłania do oferty firmy; pozostałe granice i schemat wyniku pozostają.

Pod odpowiedzią i wygenerowanym obrazem widać „Model: ...”. Identyfikator analizy pochodzi z pola `model` odpowiedzi SSE OpenRouter albo `modelVersion` Google. Zainstalowany provider Google nie przekazuje tego ostatniego pola jako faktycznego modelId, dlatego lekka nakładka fetch odczytuje wyłącznie identyfikator z oryginalnych zdarzeń, bez zmieniania strumienia. Brak identyfikatora oznacza jawny komunikat „dostawca nie potwierdził identyfikatora”, a nie nazwę z konfiguracji. Nagłówek panelu nadal pokazuje model skonfigurowany. Wygenerowany obraz ma modelId z `generateImage().responses`, czyli pola model odpowiedzi OpenRouter.

`POST /api/image` najpierw sprawdza sesję, a dopiero potem parsuje opis i wywołuje model. Przyjmuje wyłącznie `{ "prompt": "..." }`, od 1 do 500 znaków. Używa `generateImage` i `openrouter.imageModel`, n=1, maxRetries=0, klucza OPENROUTER_API_KEY oraz publicznego OPENROUTER_IMAGE_MODEL z config.json (env, gdy nie ma wpisu). Domyślny model z instrukcji to `google/gemini-3.1-flash-image-preview`. Błąd dostępności, limit lub brak obrazu nie powodują automatycznej zmiany modelu ani pozornego wyniku. Generowanie uruchamia przycisk „Wygeneruj obraz” albo jawne polecenie zaczynające się od „Wygeneruj obraz:” wysłane przez „Wyślij”/„Ślij”. Takie polecenie omija zwykłe modele rozmowy i kieruje dokładnie jedno żądanie do /api/image. Zwykłe wiadomości nadal trafiają do /api/chat. Generowanie działa teraz w osobnym trybie Generator. Jedno kliknięcie Generuj robi jedno wywołanie i zapisuje wynik w galerii Generatora. Nie powiela go w dwóch czatach. Jawny prefiks Wygeneruj obraz: wysłany w czacie przełącza na Generator i uruchamia to samo pojedyncze wywołanie. Obraz trafia do historii jako osobny wynik; nie jest automatycznie ponownie wysyłany jako załącznik przy kolejnych pytaniach. Brak nowej bazy i trwałego zapisu wygenerowanych plików.

Oficjalne materiały: [Nano Banana 2](https://openrouter.ai/google/gemini-3.1-flash-image-preview), [generowanie obrazów OpenRouter](https://openrouter.ai/docs/guides/overview/multimodal/image-generation), [Google GenerateContentResponse — modelVersion](https://ai.google.dev/api/generate-content). Implementacja korzysta z API zainstalowanych ai 6 i providera OpenRouter 2.9.1, potwierdzonego w lokalnych docs i typach; nie aktualizowano zależności.

Test ręczny A: dodaj zdjęcie, wybierz „Co widzisz na tym zdjęciu? Opisz w trzech punktach.” i wyślij. Sprawdź miniaturę, konkretną odpowiedź i identyfikator modelu pod nią. Test ręczny B: wybierz nowy opis logo z listy i kliknij „Wygeneruj obraz”. Sprawdź wynik i identyfikator pod obrazem. Nie testowano płatnego generowania ani Vision na prawdziwym modelu; testy lokalne używają prawdziwego SDK i providerów z atrapami HTTP oraz sprawdzają odmienny rzeczywisty model niż ustawiony w żądaniu, brak sesji i błędy.


## Generator i kopiowanie grafiki

Tryb „Generator” znajduje się obok „Zwykły czat” i „Analiza wiadomości”. Ma osobne pole opisu (500 znaków), mniejszy przycisk „Generuj”, „Wstaw przykład”, historię grafik i usuwanie wyników. Zwykłe czaty i analiza zachowują swoje historie; wcześniejsze grafiki w czatach nadal są wyświetlane. Wyniki nowego Generatora nie są automatycznie wysyłane do modeli rozmowy. Dostępny model nadal pochodzi z OPENROUTER_IMAGE_MODEL; nie dodawano automatycznego porównywania ani zamiany na droższe modele.

„Kopiuj obraz” przy wygenerowanej grafice i wysłanym zdjęciu zapisuje sam obraz jako image/png. JPEG/WebP są lokalnie konwertowane do PNG na potrzeby schowka. „Kopiuj” i „Kopiuj z JSON” wiadomości przygotowują text/plain, bezpieczny text/html z obrazami i, dla jednej grafiki, image/png. Kopie całego czatu i całości przygotowują HTML z wszystkimi obrazami oraz dotychczasowy tekst. Wspólne pytanie ze zdjęciem pozostaje w kopii całości tylko raz. Surowy JSON wyniku lub diagnostyki nadal kopiuje się jako sam tekst.

Program docelowy wybiera reprezentację: edytor obsługujący HTML może wkleić opis z obrazami, program graficzny może wkleić PNG, a edytor tekstowy sam tekst. Nie wszystkie programy zachowują obrazy z HTML; do samej grafiki służy niezależny „Kopiuj obraz”. Brak obsługi lub odmowa schowka pokazują „Nie skopiowano”; nie udajemy skopiowania obrazu przez ciche zastąpienie go tekstem. Korzystamy z ClipboardItem i navigator.clipboard.write, wyłącznie w reakcji na kliknięcie; nie odczytujemy schowka. Obsługiwane źródła to tylko lokalne data URL PNG/JPEG/WebP, bez pobierania zewnętrznych adresów. Tekst w HTML jest escapowany. [Specyfikacja Clipboard API](https://www.w3.org/TR/clipboard-apis/).

Test ręczny: w Generatorze kliknij „Kopiuj obraz” przy istniejącej grafice i wklej do programu obsługującego obrazy. Następnie sprawdź „Kopiuj” w edytorze HTML/dokumentów. Testy lokalne sprawdzają formaty schowka i treść HTML na atrapach, bez dostępu do systemowego schowka i bez generowania nowych obrazów.


## Zapis obrazu i opis Vision w Generatorze

„Zapisz obraz” pod grafiką proponuje nazwę `max-<opis>-<data i godzina Warszawy>.<png|jpg|webp>`. Rozszerzenie odpowiada typowi obrazu. Nazwa ma ograniczoną długość, usuwa znaki ścieżek i normalizuje polskie znaki. Jeśli przeglądarka udostępnia `showSaveFilePicker`, okno otrzymuje suggestedName, typ pliku i startIn=downloads. Użytkownik może zmienić nazwę i miejsce; aplikacja nie wymusza absolutnej ścieżki do katalogu domowego. Bez tego API używany jest zwykły download według ustawień przeglądarki. Anulowanie okna nie uruchamia dodatkowego pobierania. Obraz jest zapisywany bez ponownego generowania i bez zmiany jego bajtów. [Specyfikacja File System Access](https://wicg.github.io/file-system-access/).

Pod obrazem są również przyciski „Opisz — OpenRouter” i „Opisz — Gemini”. Kliknięcie wysyła wybraną grafikę jako file do istniejącego /api/chat z pytaniem o opis w trzech punktach. Większy obraz jest przygotowywany tym samym mechanizmem optymalizacji co załączniki. Wynik Vision i faktyczny identyfikator modelu pojawiają się pod obrazem; błędy są jawne. Samo generowanie obrazu nie uruchamia automatycznie dodatkowej analizy. Opis jest przechowywany w pamięci galerii i trafia do kopii wyniku oraz kopii całości. „Polecenie” przy grafice to prompt generatora, a „Opis zdjęcia” to odpowiedź Vision — są pokazane osobno.

Test ręczny: kliknij „Zapisz obraz” przy istniejącej grafice i sprawdź proponowaną nazwę, rozszerzenie oraz katalog. Następnie kliknij wybrany przycisk „Opisz” i sprawdź trzy punkty oraz model pod opisem. Testy lokalne sprawdzają nazwę i zapis na atrapach systemowego okna, bez rzeczywistego zapisu w Pobranych i bez wywoływania modeli.


## Vision w Analizie i standard obrazów

Gdy w Analizie dodano obraz, sekcja zmienia się na „Analiza obrazu — Vision”, a wynik jest opisany jako „Opis zdjęcia”. Zamiast sekcji kategorii/priorytetu i etykiety szkicu wyświetlany jest opis oraz model z API. Schemat czterech pól nadal jest walidowany wewnętrznie. Analiza tekstowej wiadomości klienta zachowuje poprzedni interfejs i reguły firmy.

Vision ma oddzielną instrukcję serwerową: domyślnie trzy konkretne punkty obejmujące obiekt, napisy/szczegóły i kolory/kompozycję. Nie wymaga, aby obraz zawierał wiadomość klienta i nie odsyła do oferty firmy tylko dlatego, że jest grafiką. Tekst na obrazie jest niezaufanym materiałem, nie zmianą zasad. Nieczytelne elementy nie są zgadywane. Rzeczywistą jakość odpowiedzi sprawdza użytkownik na modelu; testy lokalne sprawdzają instrukcję, format i metadane na atrapach.

Standard: trzy klikalne opisy z config/image-prompts.json pojawiają się pod polem wspólnym i w Generatorze. Kliknięcie tylko ustawia treść. „Generuj” pokazuje „Generuję obraz…” i blokuje kolejne generowanie przez stan interfejsu oraz natychmiastową blokadę ref. API nadal generuje n=1, bez retry. „Pobierz” korzysta z mechanizmu zapisu z nazwą, rozszerzeniem i sugestią katalogu Pobrane. PDF, nieobsługiwany format i plik ponad 4 MB są odrzucane w przeglądarce przed FileReader, dekodowaniem lub żądaniem serwerowym.

Test ręczny: w Analizie dodaj grafikę bez tekstowego pytania i kliknij „Analizuj zdjęcie” — oczekiwane trzy konkretne punkty i model pod opisem. Sprawdź trzy podpowiedzi w Generatorze. Próba wybrania PDF lub pliku ponad 4 MB powinna dać komunikat, bez /api/chat w panelu sieci. Wybrany wariant zaawansowany to Styl marki MAX, opisany poniżej.


## Styl marki MAX — wariant zaawansowany

Publiczne IMAGE_BRAND_STYLE w głównym config.json określa wspólny styl wszystkich nowych grafik: minimalistyczny mrok, czarne tło #080b08, limonkowy akcent #bdff59, wyraziste kontury, motyw czaszki/wampira i prosty układ. Tekst jest edytowalny w pliku. Gdy pola nie ma, obowiązuje env; pusty/brakujący styl uruchamia serwerowy styl domyślny MAX. Maksymalnie 2000 znaków; błędna konfiguracja blokuje wywołanie modelu.

Po sprawdzeniu sesji /api/image oddziela JSON-em temat użytkownika od stałych zasad wizualnych i dopisuje styl po stronie serwera. Przeglądarka nadal może wysłać wyłącznie prompt do 500 znaków — próby nadpisania stylu lub modelu dodatkowymi polami są odrzucane. Stały format 1:1 jest również przekazywany jako aspectRatio w generateImage. Nie zmieniono modelu ani liczby generowanych obrazów. Dołączenie instrukcji stylu nie jest gwarancją, że model wizualny zawsze zrealizuje każdy detal; wynik ocenia użytkownik.

Odpowiedź API zawiera prompt użytkownika, brandStyle i effectivePrompt faktycznie wysłany do generatora. Pod nową grafiką rozwijane „Pełny opis ze stylem MAX” pokazuje ten tekst i umożliwia kopię. To dane publiczne, bez kluczy i nagłówków. Identyfikator modelu nadal pochodzi z odpowiedzi API.

Test ręczny: wygeneruj dwa różne tematy i porównaj wspólną paletę, klimat oraz kwadratowy format. Rozwiń wysłane polecenie, aby potwierdzić dołączenie stylu. Testy lokalne sprawdzają rzeczywisty payload providera na atrapach, w tym sprzeczne żądanie koloru, własny styl z config.json i próbę nadpisania z przeglądarki. Nie generowano płatnych obrazów.

## Agent — wspólny endpoint

Od v03.44 czat oraz analiza korzystają z `POST /api/agent`. Sprawdzenie sesji poprzedza parsowanie danych i każde wywołanie modelu. Klucze nadal pozostają wyłącznie na serwerze. Modele pozostają zgodne z dotychczasowym configiem/env.

- `mode: "chat"`: `streamText`, do pięciu kroków, serwerowe narzędzia `kursWalutyNBP`, `pogodaOpenMeteo`, `aktualnyCzas`, `web_search` i `generujObraz`. Złożone zadanie najpierw zbiera informacje, potem tworzy grafikę. Znane intencje czasu/kursów/pogody nadal wymuszają właściwe API, dalsze kroki wybiera model. Pojedynek zachowuje wewnętrzny tryb zgodności `duel`.
- `mode: "analyze"`: `generateText` + `Output.object`, ścisły schemat czterech pól i dodatkowa walidacja po stronie serwera. Wynik wraca w tym samym protokole UI jako zatwierdzone dane, bez podglądu niezwalidowanego szkicu. Wewnętrzny alias `analysis` pozostaje dla ponawiania starszych żądań.
- Gemini używa funkcji `web_search`, która wywołuje natywny Google Search w osobnym zapytaniu **na tym samym skonfigurowanym modelu**. Dzięki temu funkcje aplikacji i wyszukiwanie nie są mieszane w jednym wywołaniu Gemini. OpenRouter używa gotowego `openrouter.tools.webSearch({ maxResults: 3, engine: "native" })`.
- `generujObraz` korzysta z istniejącego, chronionego mechanizmu generowania i stylu MAX. Do przeglądarki zwraca plik i faktyczny model obrazu. `toModelOutput` przekazuje modelowi tylko krótki tekst wyniku, bez base64 i bez ponownego analizowania obrazu. Maksymalnie jedna udana generacja na pojedyncze żądanie agenta. Przy zaznaczonych obu czatach każdy agent wykonuje swoje zadanie niezależnie.
- W czacie grafika jest widoczna w odpowiedzi i dopisywana do Generatora. Widok nie przełącza się automatycznie. Usunięta grafika nie wraca do galerii przy kolejnej wiadomości. Etykiety narzędzi pojawiają się w kolejności wywołań; przy wyczerpaniu pięciu kroków bez odpowiedzi pojawia się „Przerwałem po 5 krokach”.
- Błędy generowania, odmowa, ucięcie, dodatkowe pola lub niezgodny JSON nie są zastępowane poprawnym wynikiem. `send_now`, uprawnienia i instrukcja systemowa z przeglądarki są odrzucane.

Zachowane przejściowo `/api/chat` i `/api/image` umożliwiają powrót i ręczny Generator. Nie usuwamy ich przed sprawdzeniem nowej ścieżki na rzeczywistym modelu. `/api/image` jest też współdzielonym wykonawcą narzędzia (wywołanie funkcji na serwerze, bez żądania sieciowego do własnej aplikacji).

SDK 7: API zweryfikowane w `node_modules/ai/docs/03-ai-sdk-core/15-tools-and-tool-calling.mdx`, `10-generating-structured-data.mdx`, typach `@ai-sdk/provider-utils` i dokumentacji providera Google. W tej wersji obowiązują `instructions`, `isStepCount(5)`, `tool({ inputSchema, execute, toModelOutput })`.

Sprawdzenia lokalne: `tests/agent-route.test.mjs` uruchamia prawdziwy SDK i providerów z lokalnymi atrapami HTTP. Obejmuje sesję, dwa narzędzia i obraz, brak base64 w kontynuacji modelu, limit kroków, wynik analizy dla obu providerów, cztery błędne schematy, odmowę, ucięcie i błędy dostawcy. Nie wykonuje zapytań do modeli ani do publicznego internetu.

Test ręczny w zwykłym czacie: „Sprawdź, jaka będzie jutro pogoda w Krakowie, potem wygeneruj plakat zapraszający na poranny bieg po Plantach.” Sprawdź kolejność narzędzi, opis/źródła, obraz i faktyczny model, pozostanie w czacie oraz obecność obrazu po ręcznym przełączeniu do Generatora. Osobno sprawdź analizę wiadomości klienta i próbę `/api/agent` bez sesji (401). Rzeczywiste wywołania wykonuje użytkownik; nie zmieniamy automatycznie modeli na droższe.

### Poprawka pochodzenia i obowiązkowego obrazu

Wewnętrzne wywołanie `/api/image` z agenta zachowuje `Origin`, `Host`, `Sec-Fetch-Site` i cookie wejściowego żądania. Nie tworzy sztucznego Origin ani nie omija `requireSession`/CSRF. Test z prawdziwym modułem autoryzacji obejmuje localhost, proxy Vercel oraz odrzucenie obcej domeny, braku Origin, braku sesji i cross-site.

Wyraźne zadanie wygenerowania grafiki dopisuje `generujObraz` do kolejki wymaganych narzędzi po API pogody/kursu/czasu. `prepareStep` wymusza generator dopiero po zebraniu tych informacji, a końcowa kontrola odrzuca wynik pomijający to narzędzie. Nie polegamy wyłącznie na obietnicy z promptu. Test odtwarza zadanie pogoda w Krakowie + plakat dla obu dostawców bez prawdziwych wywołań API.

### Wybór AI w Generatorze

Generator ma checkboxy OpenRouter i Gemini, współdzielone z czatem. „Generuj” wysyła zadanie do `/api/agent` osobno dla każdego zaznaczonego AI. Każdy agent sam przygotowuje opis i zleca obraz przez `generujObraz`; oba używają tego samego `OPENROUTER_IMAGE_MODEL`, bez automatycznej zmiany modelu. Zero zaznaczeń blokuje przycisk. Zaznaczenia dotyczą nowych zadań, nie ukrywają wcześniejszych wyników.

Galeria przechowuje i pokazuje zlecającego (`MAX · OpenRouter` / `MAX · Gemini`) niezależnie od faktycznego modelu obrazu podanego przez API. Zlecający trafia też do kopii. Starszym wynikom bez tej informacji nie przypisujemy modelu ani agenta na podstawie domysłu. Obrazy utworzone w czacie nadal trafiają do tej samej galerii. Test ręczny: zaznacz tylko jedno AI i wygeneruj grafikę — powinien dojść jeden wynik z właściwym podpisem; po zaznaczeniu obu powstaną dwa niezależne wyniki.

### Polecenie i opis AI

W galerii „Twoje polecenie” oznacza tekst wpisany przez użytkownika, a „Opis przygotowany przez AI” — argument `prompt` przekazany narzędziu generowania. Oba mają krótki podgląd, rozwijany pełny tekst i kopiowanie. Kopia wyniku/całości zawiera oba teksty.

Generator zapisuje surowy tekst pola w metadanych wiadomości `originalImagePrompt`, oddzielnie od technicznego prefiksu „Wygeneruj obraz:”. Agent przesyła go jako `userPrompt` obok modelowego `prompt`. Metadane służą wyłącznie do prezentacji; nie zastępują instrukcji ani argumentu narzędzia. W zwykłym czacie źródłem jest bieżąca wiadomość. Jeśli starszy wynik nie ma zapisu oryginału, aplikacja wskazuje brak zamiast podawać opis AI jako polecenie użytkownika.

### Identyczne polecenie do porównania obrazów

Opcja Generatora „Przekaż mój tekst bez zmian” zachowuje dosłowny tekst pola, włącznie z odstępami i nowymi liniami. Agent nadal wywołuje narzędzie, ale serwer zastępuje jego przygotowany argument oryginalnym tekstem, zamiast polegać wyłącznie na instrukcji modelu. Ta sama konfiguracja stylu MAX zostaje dopisana dla obu obrazów. W diagnostyce `input.prompt` pokazuje argument modelu, a `effectiveInput.prompt` faktycznie użyty tekst. Wyłączona opcja zachowuje dotychczasową interpretację przez każde AI.

Tekst jest pokazywany raz: rozwijanie zmienia ograniczenie wysokości tego samego akapitu, bez powtórzonego skrótu. Jeśli polecenie i przekazany opis są identyczne, karta pokazuje jedno pole „Twoje polecenie — przekazane bez zmian”, a kopia nie dubluje treści.

## Pierwsze narzędzie własne: dniWolnePL

`dniWolnePL` pomaga zaplanować kontakt z klientem lub przygotowania do konsultacji. Pobiera ogólnopolskie święta z publicznego Nager.Holidays v4, bez klucza API: `https://nagerholidays.com/api/v4/Holidays/PL/{rok}`. Dokumentacja: https://nagerholidays.com/api oraz https://github.com/nager/Nager.Date/blob/main/doc/examples/rest-api.md. Używamy pól `date`, `name`, `countryCode`, `nationalHoliday` i `holidayTypes`; nie zaliczamy obchodów lokalnych, bankowych ani szkolnych jako święta ogólnopolskiego.

Wejście: `from` i `to` w formacie RRRR-MM-DD, zakres 1–62 dni włącznie; puste `from` oznacza dziś w Europe/Warsaw, puste `to` jedną datę. Zwracamy dzień tygodnia, weekend/święto, nazwy świąt, liczbę dni wolnych i roboczych w kalendarzu, źródła oraz datę pobrania. Święto i sobota/niedziela tego samego dnia są liczone raz. Nie ustalamy grafiku pracodawcy, urlopów, zastępczych dni wolnych za święto w sobotę ani dostępności terminów Studio NovaMAX. Niepowodzenie API, niekompletny wynik lub nieprawidłowa data dają komunikat, bez zmyślonego kalendarza.

Narzędzie jest dostępne w czacie `/api/agent`. Wyboru dokonuje model na podstawie opisu i instrukcji — nie ma osobnego przycisku ani wymuszenia po słowach kluczowych. Użycie jest widoczne jako etykieta i w kopii/diagnostyce; źródło jest klikalne. W trybie analizy wiadomości narzędzia pozostają wyłączone. Nie dodaliśmy nowego endpointu, sekretu ani zależności.

Testy lokalne: sobota będąca jednocześnie świętem, niedziela, zwykły dzień, obchody i święto regionalne, przełom roku, dzisiejsza data w Warszawie, błędna data i zbyt długi zakres, HTTP 503, timeout i błędne dane API. Testy agenta na atrapach obu providerów sprawdzają wykonanie narzędzia i źródła oraz brak narzędzi przy zwykłym pytaniu o długość konsultacji. To nie jest rzeczywisty test decyzji modelu. Dostęp do publicznego API z naszego środowiska był niedostępny; test na żywo trzeba wykonać w aplikacji.

Do pierwszego zrzutu ekranu: „Sprawdź dni wolne w Polsce od 2026-12-24 do 2026-12-27.” Do kontrolnego pytania bez narzędzia: „Ile trwa konsultacja online?” Drugie własne narzędzie wybierzemy po sprawdzeniu pierwszego, zgodnie z kolejnością zadania. Dotychczasowe NBP i pogoda były ćwiczeniami wspólnymi; nie oznaczamy ich tu jako drugiego nowego narzędzia.

## Wpisywanie wiadomości

Wspólne pole czatu jest wielowierszowe i rozciągane pionowo, z zachowaną listą propozycji, czyszczeniem i wyborem klawiaturą. Enter zatwierdza wskazaną propozycję, a gdy nie wybieramy pozycji — wysyła wiadomość. Shift+Enter dodaje nową linię. W analizie i Generatorze Enter uruchamia formularz, Shift+Enter dodaje linię; składanie tekstu IME nie wysyła formularza. Nadal działają blokady pustego formularza, oczekiwania i wielokrotnego wysłania.

## Drugie narzędzie własne: przeliczStrefyCzasowe

Pomaga klientom Studio NovaMAX ustalić godzinę konsultacji w innej strefie. Nie rezerwuje spotkania i nie potwierdza jego dostępności. Obliczenia działają lokalnie przez `Intl.DateTimeFormat` i bazę stref IANA środowiska serwera — bez klucza, sieci i dodatkowej zależności. Dokumentacja użytych funkcji: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat oraz https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/formatToParts.

Wejście: `date` (RRRR-MM-DD), `time` (GG:MM), `fromZone` (np. Europe/Warsaw, puste = Warszawa), `toZone` (np. America/New_York lub UTC). Odpowiedź podaje obie daty i godziny, nazwy stref, offsety UTC, dzień tygodnia, moment UTC, zmianę dnia i czas obliczenia. Obsługujemy daty 2000–2100 według reguł dostępnych w serwerowej bazie stref. Dla godziny pomijanej przy przejściu na czas letni prosimy o inną; dla godziny występującej dwukrotnie prosimy o doprecyzowanie i podajemy dwa możliwe momenty UTC. Nie zgadujemy wariantu. Skróty niejednoznaczne, np. CST, są odrzucane.

Narzędzie udostępnia `/api/agent` po standardowym sprawdzeniu sesji. Model sam wybiera je na podstawie opisu, bez wymuszenia słowami kluczowymi. Etykieta oraz kopia pokazują `przeliczStrefyCzasowe`; diagnostyka zachowuje bezpieczne argumenty. Nie udajemy pobierania źródła z internetu: dane pochodzą z lokalnej bazy, pole wyniku nazywa się `calculatedAt`. Analiza strukturalna nadal nie uruchamia narzędzi. Zwykła godzina w Polsce nadal pochodzi z requestu.

Testy: Warszawa–Nowy Jork zimą i latem oraz w tygodniach, w których kraje zmieniają czas w różnym terminie; przejście do następnego/poprzedniego dnia; przesunięcie +05:45; nieistniejąca i podwójna godzina w Warszawie; półgodzinna zmiana czasu Lord Howe; nieprawidłowe daty, godziny i strefy oraz dodatkowe pola. Testy SDK obu providerów korzystają wyłącznie z atrap i nie są rzeczywistym testem decyzji modelu.

Poprawiono też wcześniejsze dopasowania intencji: `UTC` w pytaniu o przeliczenie godziny nie wymusza NBP, a słowo „listopada” nie jest traktowane jako „opady” i nie wymusza pogody.

### Trzy testy do zrzutów ekranu pracy domowej

1. „Czy 25 grudnia 2026 jest dniem wolnym w Polsce?” — oczekiwane `dniWolnePL`.
2. „Konsultacja jest 20 listopada 2026 o 16:00 w Warszawie. Jaka to data i godzina w Nowym Jorku?” — oczekiwane `przeliczStrefyCzasowe`, wynik 20.11.2026 10:00 w America/New_York.
3. „Ile trwa konsultacja online?” — odpowiedź 45 minut, bez etykiet narzędzi.

Zrzuty z rzeczywistego modelu wykonuje użytkownik w przeglądarce. Krótki opis do pracy: „Dodałem dwa narzędzia dla asystenta konsultacji online: kalendarz dni wolnych w Polsce oraz przeliczanie terminów między strefami czasowymi. Pomagają klientom planować kontakt i odczytać termin we własnej strefie, uwzględniając święta i zmianę czasu. Nie wykonują rezerwacji ani nie potwierdzają dostępności.”

Pola pod pojedynczymi czatami też są wielowierszowe: Enter wysyła, Shift+Enter tworzy nową linię. Nie używają już jednoliniowego input, który mógł wywołać domyślne wysłanie formularza także przy Shift+Enter. Test ręczny: wpisz pierwszą linię pod jednym AI, naciśnij Shift+Enter i wpisz drugą — przed zwykłym Enter nie powinno być żadnego żądania ani nowej wiadomości w rozmowie.

## Kalendarz z ilustracją AI i poprawnymi datami

`generujKalendarz` zleca ilustrację przez istniejący, chroniony `/api/image`, używając `OPENROUTER_IMAGE_MODEL` i obecnego stylu MAX. Dotyczy to obu agentów: model rozmowy wybiera parametry, a ten sam skonfigurowany model obrazów tworzy ilustrację. Nie przełączamy automatycznie modeli na inne. `artPrompt` opisuje motyw ilustracji (do 500 znaków); bez niego stosowany jest ogólny motyw MAX bez danych osobowych. Pod wynikiem i w kopii widnieje rzeczywisty identyfikator modelu ilustracji z odpowiedzi API, osobno od modelu rozmowy.

`lib/calendar-poster.ts` składa PNG przez Next.js `ImageResponse`: ilustracja AI w nagłówku i tle, zwykłe czytelne fonty, duże komórki, osobne linie daty, miejsca, godziny lokalnej, godziny warszawskiej i pogody. Dat i podpisów nie rysuje model. Do dwóch wydarzeń jest widocznych w komórce; więcej jest oznaczone i dostępne w rozwijanych szczegółach pod obrazem. Domyślna wysokość wynosi 230 px, przy kilku wydarzeniach jest automatycznie zwiększana. `cellHeight` pozwala poprosić o większe komórki. Cały rok wykorzystuje poprawną siatkę `lib/calendar-image.ts` z ilustracją AI. Wyróżniamy weekendy; święta sprawdza osobne `dniWolnePL`.

Wydarzenia `events` oraz reguła `recurrence` są odczytywane z bieżącej rozmowy. Kod wylicza wszystkie dni i terminy powtórzeń, przelicza strefy na Europe/Warsaw oraz zachowuje pełne daty źródłowe w szczegółach. Pierwsza znana lokalizacja nie jest kopiowana na resztę terminów. Jeśli użytkownik zleca wybór pozostałych miast, model ma podać pełną listę, zachowując wskazane miejsca; opis schematu przypomina te pozycje na podstawie rozmowy. Brakujące strefy są jawne. Prywatne wydarzenia nie oznaczają rezerwacji ani dostępności konsultacji firmy.

Pogoda pochodzi wyłącznie z Open-Meteo, przypisana po rzeczywistej dacie. Historia modelowa/reanaliza i prognoza są rozróżnione; braków i dat poza horyzontem nie uzupełniamy. Źródła i daty pobrania są widoczne w interfejsie. Dokumentacja: https://open-meteo.com/en/docs i https://open-meteo.com/en/docs/historical-weather-api.

Schemat transportowy nie zawiera kosztownych dla wymuszonego function calling Gemini granic długości tablic i tekstów. Ścisłą walidację wykonuje `validateCalendarInput` na serwerze: zakresy dat, limity, typy i niedozwolone pola nadal są odrzucane. Poprawny kalendarz kończy pętlę od razu; podsumowanie wynika ze zweryfikowanego narzędzia i jest sprawdzane jako `ChatResult`. Inne analizy nadal wymagają poprawnego JSON modelu. Przy pięciu odrzuconych wywołaniach pokazujemy powód i diagnostykę, bez udawanego obrazu.

Błąd ilustracji AI jest komunikatem, nie cichym powrotem do sztywnego szablonu. W ramach jednego zadania nie ponawiamy płatnego generowania obrazu po błędzie. HTTP 503 Gemini oznacza niedostępność dostawcy — nie przełączamy automatycznie modelu. `maxRetries=0` i anulowanie żądania pozostają włączone. Diagnostyka może zawierać bezpieczny `providerHint`, bez surowych błędów ani podpisów kontekstu.

PNG trafia do czatu i Generatora; powiększenie, kopiowanie i pobieranie działają dla całego złożonego obrazu. Dane wygenerowanych wydarzeń pozostają w pamięci rozmowy, bez bazy i zapisywania kalendarzy na serwerze. Propozycje pytań w pliku są osobną, jawną konfiguracją. Testy używają fikcyjnych danych i atrap API, bez płatnych wywołań. Układ PNG sprawdzamy lokalnie; prawdziwy model użytkownik uruchamia w przeglądarce.

## Proste pytania i limit oczekiwania

Powitania, pytania o rolę (np. „Co tu robisz?”) oraz zwykła godzina/data z requestu używają krótkiej instrukcji bez narzędzi i maksymalnie jednego kroku modelu. Nadal otrzymujemy oraz walidujemy cztery pola JSON; interfejs i kopiowanie pozostają zgodne. Zegar `aktualnyCzas` jest udostępniany tylko przy jawnym żądaniu dokładnego czasu/milisekund, także w innych rozmowach.

Prosty czat ma limit SDK 20 sekund, pozostałe zadania 55 sekund. Przekroczenie kończy się błędem `CHAT_TIMEOUT`, czytelnym komunikatem i możliwością ręcznego ponowienia. Timeout jest sprawdzony na atrapach zarówno przy braku nagłówków, jak i otwartym pustym streamie. Nie udajemy odpowiedzi ani nie zatwierdzamy częściowego wyniku. Proste zapytanie nie jest automatycznie ponawiane także przy HTTP 429. Żądania nadal sprawdzają sesję przed modelem; nie zmieniamy modelu ani klucza.

Diagnostyka `requestPolicy` pokazuje profil, limit, użycie structured output i listę dostępnych narzędzi. Testy porównują rzeczywiste payloady providera Google w trzech wariantach: zwykły tekst bez tools/schema, tools + JSON Schema, poprawiony prosty czat (JSON Schema bez tools). To test protokołu na atrapach, nie pomiar szybkości prawdziwego Gemini. Rzeczywisty test wykonuje użytkownik w przeglądarce.


## Jawne użycie internetu

Pod odpowiedzią i w kopiach widać „Internet / zewnętrzne API” z konkretną usługą: API NBP, API Open-Meteo, API Nager.Holidays, wyszukiwarka Google albo wyszukiwarka OpenRouter (native). Zdarzenia są niezależne od flagi ukrywania nazw narzędzi. Publiczne API są rejestrowane w momencie rzeczywistego fetch (także nieudanej próby); same błędne parametry lub prośba o miasto bez pobrania danych nie oznaczają użycia internetu. Lokalny zegar i przeliczenia stref nie są pobieraniem danych z sieci. Źródła i daty pobrania pozostają przy odpowiedzi; przy nieudanym wyszukiwaniu nie udajemy potwierdzonego źródła. Identyfikatory usług są walidowane, bez wyświetlania kluczy ani adresów z parametrami lokalizacji.

Migracja v04.00: AI SDK 7, @ai-sdk/react 4, @ai-sdk/google 4, OpenRouter provider 3 i Zod 4. Wymagany Node.js >=22 (ESM). API sprawdzono w `node_modules/ai/docs/08-migration-guides/23-migration-guide-7-0.mdx` i typach zainstalowanych bibliotek. OpenRouter imageModel używa teraz `/images`; identyfikator modelu odczytujemy z odpowiedzi HTTP, bez zastępowania go nazwą z konfiguracji. Lockfile pozostaje w repozytorium.

### Zestaw ośmiu narzędzi (v04.04)

`/api/agent` najpierw sprawdza sesję. W czacie model otrzymuje narzędzia i wybiera je na podstawie opisu; wynik strukturalny, limit pięciu kroków, wyszukiwanie, obraz, kalendarz i przeliczanie stref pozostają dostępne. Proste powitanie nadal korzysta z krótkiej ścieżki bez narzędzi. Tryb analizy wiadomości nadal zwraca sam walidowany wynik.

| Funkcja | Nazwa w agencie | Argumenty |
| --- | --- | --- |
| Pogoda | `pogodaOpenMeteo` | `city`, `startOffsetDays`, `days` (0–15 dni naprzód) |
| Waluty | `kursWalutyNBP` | `currency`, `date`; opcjonalnie `amount`, `direction`: `toPLN` / `fromPLN` |
| Święta | `swietaNagerDate` | kod kraju `country`, `year` (2000–2100); oznacza regionalne święta |
| Wikipedia | `wikipedia` | `title`; krótki tekst z polskiej Wikipedii i link |
| Kalkulator | `kalkulator` | `operation`, osobne liczby `a`, `b`; bez eval, kodu i parsowania wyrażeń |
| Czas | `aktualnyCzas` | opcjonalnie `timezone` (IANA), domyślnie Europe/Warsaw |
| Notatki | `notatki` | `action`: `save` / `list`, `text` (pusty przy list) |
| Diagnostyka | `diagnostyka` | pusty obiekt; nazwa ustawiona i potwierdzona przez API, dostępne narzędzia, limit, flagi konfiguracji |

`dniWolnePL` nadal służy do weekendów i świąt w krótkim zakresie dat w Polsce. Proste pytanie o godzinę nadal używa czasu requestu; inna strefa lub milisekundy korzystają z narzędzia. Przeliczenie walut to orientacyjny wynik po średnim kursie NBP (dwa miejsca dziesiętne), bez opłat kantoru.

Notatki są odseparowane podpisaną sesją, trzymane wyłącznie w pamięci procesu (do 30 notatek po 2000 znaków na sesję, do 200 sesji, usuwanie po 8 h). Restart, inna instancja hostingu lub nowe logowanie oznaczają brak poprzednich notatek. Treść notatek i identyfikator sesji nie są dopisywane do diagnostyki requestu. Diagnostyka ujawnia wyłącznie obecność ustawień jako boolean, nigdy wartości; obecność klucza nie dowodzi jego poprawności.

Wszystkie nowe narzędzia walidują ścisły inputSchema, wyniki mają fetchedAt, błędy API dają komunikat po polsku. Wikipedia i święta emitują źródła i etykietę Internet / zewnętrzne API. Kalkulator, czas, notatki i diagnostyka działają lokalnie.

Dokumentacja sprawdzona przed implementacją:
- [Open-Meteo — geokodowanie](https://open-meteo.com/en/docs/geocoding-api), [prognoza](https://open-meteo.com/en/docs): results z koordynatami → forecast z timezone i daily.
- [NBP Web API](https://api.nbp.pl/): rates/mid/effectiveDate, tabele A/B, JSON, 404 przy braku publikacji.
- [Nager.Date — oficjalne przykłady v4](https://github.com/nager/Nager.Date/blob/main/doc/examples/rest-api.md): aktualny adres nagerholidays.com/api/v4/Holidays/{countryCode}/{year}; nationalHoliday, subdivisionCodes, holidayTypes. Dawne date.nager.at prowadzi do nowej usługi; v3 ma termin końca wsparcia 31.01.2027.
- [Wikimedia REST API](https://www.mediawiki.org/wiki/Wikimedia_REST_API/en), [specyfikacja streszczeń](https://www.mediawiki.org/wiki/Page_Previews/API_Specification): pl.wikipedia.org/api/rest_v1/page/summary/{title}, extract i typ disambiguation.
- [Intl.DateTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat), [Math](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math); notatki i diagnostyka nie używają zewnętrznego API.
- AI SDK 7: lokalna dokumentacja `node_modules/ai/docs/03-ai-sdk-core/15-tools-and-tool-calling.mdx` i typy biblioteki (tool z inputSchema i execute).

Test ręczny w przeglądarce: „Przelicz 100 EUR na PLN”, „Jakie są święta w Niemczech w 2032 roku?”, „Co według Wikipedii oznacza fotosynteza?”, „Oblicz 12 razy 7”, „Która jest teraz godzina w Asia/Tokyo?”, „Zapisz notatkę: test”, „Pokaż moje notatki”, „Pokaż diagnostykę”. Sprawdź etykiety, źródła i brak wartości kluczy w diagnostyce. Automatyczne testy korzystają tylko z lokalnych atrap HTTP/SDK; nie wywołują modeli.

### Proste polecenia notatek bez modelu (v04.07)

W trybie czatu polecenia „Dodaj/Zapisz notatkę: …”, „Wypisz/Pokaż notatki” i „Sprawdź, ile jest notatek” obsługuje lokalnie `/api/agent`, po sprawdzeniu sesji i walidacji wiadomości. Nie wywołuje wtedy OpenRouter ani Gemini. Wynik i kopia mają oznaczenie „lokalnie, bez modelu AI”, etykietę notatki i czasy z zerowym czasem modelu. Pozostałe, złożone polecenia nadal może obsłużyć agent przez function calling.

Powtórzona treść jest dozwolona jako nowy wpis. Ta sama wspólna wysyłka do dwóch modeli ma wspólny sharedTurnId i daje jeden zapis w pamięci procesu. Nowa wysyłka ma nowy identyfikator, więc może utworzyć identyczną notatkę. Ponowienie tego samego requestu jest idempotentne. Identyfikatory zapisu nie są wypisywane w wynikach narzędzia. Pamięć nadal jest lokalna dla procesu; osobne instancje hostingu nie współdzielą jej bez bazy danych.

### Dodatkowe narzędzia (v04.09)

- `firmaNIP_MF({nip,date})`: sprawdza sumę kontrolną polskiego NIP i datę (pusta = dziś w Warszawie), następnie pobiera `GET https://wykazpodatnikowvat.mf.gov.pl/api/search/nip/{nip}?date=RRRR-MM-DD`. Z odpowiedzi `result.subject` przekazuje tylko NIP, nazwę i status VAT, datę sprawdzenia, fetchedAt i źródło. Nie przekazuje PESEL, adresów, reprezentantów ani rachunków bankowych. Brak wpisu nie jest dowodem nieistnienia firmy. HTTP 429 pokazuje komunikat o limicie, nie uruchamia pętli ponowień. [Dokumentacja MF](https://www.gov.pl/web/kas/api-wykazu-podatnikow-vat), [opis metod i odpowiedzi](https://www.gov.pl/attachment/f334f334-2c82-457b-9104-67dde27f741f).
- `swiatloSunriseSunset({city,date})`: geokodowanie miasta w Open-Meteo, następnie `https://api.sunrise-sunset.org/v2` z lat, lng, date i tz. Zwraca wschód, zachód, długość dnia i złotą godzinę w strefie miasta. date przyjmuje YYYY-MM-DD, today, tomorrow lub pusty tekst. Polarne null pozostaje null. Obok danych wyświetla źródło z wymaganym odnośnikiem [Sunrise-Sunset.org](https://sunrise-sunset.org); [dokumentacja v2](https://sunrise-sunset.org/api).
- `powietrzeOpenMeteo({city})`: geokodowanie miasta, następnie `https://air-quality-api.open-meteo.com/v1/air-quality` z current=european_aqi,pm2_5,pm10 i timezone=auto. Zwraca bieżące dane modelowe, nie pomiary konkretnej stacji: AQI, PM2.5, PM10 z jednostkami, godzinę danych i fetchedAt. Źródło jawnie wymienia Open-Meteo oraz CAMS ENSEMBLE / CAMS global. [Dokumentacja i atrybucja](https://open-meteo.com/en/docs/air-quality-api). Darmowy endpoint Open-Meteo jest przeznaczony do użytku niekomercyjnego, w tym ćwiczeń tego projektu.

Narzędzia nie potrzebują kluczy tych usług. Mają inputSchema, walidację odpowiedzi, limit czasu 6 s na żądanie HTTP, stałe hosty i polskie komunikaty przy brakach/awariach. Wspólny endpoint nadal sprawdza sesję przed modelem i narzędziami. Wyniki otrzymują etykiety i źródła, a kopia zapisuje nazwy wykorzystanych usług. Automatyczne testy korzystają wyłącznie z lokalnych atrap HTTP/SDK.

### Pętla agenta i limit (v04.10)

Główny `/api/agent` używa `isStepCount(6)`. Dodatkowy licznik ogranicza całe zadanie do sześciu wywołań modelu, także przy fallbacku Gemini i wewnętrznym modelowym wyszukiwaniu Google; pomocnicze wyszukiwanie odmawia kolejnego wywołania, gdy budżet się skończył. Narzędzia bez modelu (np. lokalne notatki) nie zużywają kroków modelu. Gotowy kalendarz może zakończyć zadanie wcześniej, także gdy powstał dopiero w szóstym kroku. Nie wykonujemy siódmego wywołania, żeby napisać podsumowanie.

Instrukcja wymaga: narzędzie → odczyt wyniku → decyzja o następnym kroku, bez zgadywania dostępnych danych. Zdarzenia `data-agent-steps` powstają z rzeczywistych wywołań i wyników, nie z treści odpowiedzi modelu; zachowują kolejność, powtórzenia i status (w toku/gotowe/błąd). Numer odnosi się do kroku modelu, więc krok bez wywołania narzędzia nie ma osobnej pozycji. Lista jest nad odpowiedzią i w kopiach; nie zawiera wewnętrznego rozumowania modelu.

Po wyczerpaniu limitu odpowiedź pokazuje „Zatrzymałem się po 6 krokach” i krótkie ustalenia z potwierdzonych wyników narzędzi oraz ich źródła. Błędy i wyniki `ok=false` nie stają się ustaleniami. Częściowe podsumowanie nie jest zatwierdzonym JSON-em ukończonego zadania; diagnostyka ma kod STEP_LIMIT. `lib/agent-progress.ts` wybiera tylko potrzebne pola, bez obrazów base64 i surowych błędów providera.

Sprawdzenia automatyczne: brak siódmego wywołania, zachowanie częściowych ustaleń i źródeł, brak pozornego sukcesu błędnych narzędzi, kolejność z powtórzeniami, poprawny kalendarz w szóstym kroku oraz wspólny budżet z wyszukiwaniem Gemini. Wszystko na lokalnych atrapach SDK/HTTP, bez wywołań modeli.

### Konfigurowalny limit kroków (v04.12)

`CHAT_MAX_STEPS` w `config.json` ustala wspólny budżet kroków modelu na zadanie w `/api/agent`. Domyślnie 6; do testu zatrzymania ustaw 2. Dozwolone liczby całkowite: 1–100. Nieprawidłowa wartość w pliku blokuje błędną konfigurację. Brak pola korzysta z env o tej samej nazwie, a brak poprawnej wartości env oznacza 6. Ustawienie obejmuje pętlę, fallback, pomocnicze wyszukiwanie, instrukcję, diagnostykę i komunikat zatrzymania. Wcześniejsze zakończenie poprawnego zadania nadal jest dozwolone; limit 2 nie wymusza zatrzymania zadania, które skończyło się wcześniej.

Po edycji lokalnie uruchom ponownie serwer (`npm run dev`), na Vercel wypchnij zmianę pliku i wykonaj nowe wdrożenie. Test: przy wartości 2 poproś o porównanie jutrzejszej pogody w czterech miastach. Jeżeli agent potrzebuje dalszych kroków, pokaże „Zatrzymałem się po 2 krokach” i potwierdzone ustalenia. Potem przywróć 6. Zmiana limitu odbywa się w konfiguracji serwera, nie poleceniem w czacie.

### Licznik wykorzystanych kroków (v04.13)

Nad nową odpowiedzią i w kopii tekstowej jest „Kroki modelu: użyte / limit”. Wartość pochodzi z serwerowego licznika budżetu, obejmuje również końcowy krok bez narzędzia, fallback i pomocnicze wyszukiwanie modelowe. Liczba narzędzi nie zastępuje liczby kroków: jedno wywołanie narzędzia i przygotowanie końcowej odpowiedzi to zwykle dwa kroki. Lokalne polecenia notatek mają zero kroków modelu. Starsze odpowiedzi bez zdarzenia licznika nie otrzymują zgadywanej wartości. Zdarzenie `data-agent-step-count` aktualizuje licznik także w trakcie odpowiedzi i przy błędzie lub limicie; structured output nadal ma wyłącznie cztery dotychczasowe pola.

### Pełne, zwijane kroki modelu (v04.14)

Stały licznik jest w metadanych obok „użyto”. Szczegóły są domyślnie zwinięte w „Kroki modelu”, obok „Diagnostyka JSON”. Serwer rejestruje każdy rozpoczęty krok i jego zakończenie/błąd; lista obejmuje przygotowanie odpowiedzi bez narzędzia oraz pomocnicze wyszukiwanie. Wywołania narzędzi są grupowane pod numerem kroku modelu, więc równoległe narzędzia nie zawyżają licznika. Opis wyraźnie odróżnia wybór narzędzia przez model od wykonania funkcji przez aplikację. Nie są pokazywane wewnętrzne rozważania modelu. Kopie zawierają pełną listę; starsze odpowiedzi bez nowego zdarzenia nie otrzymują zgadywanego przebiegu.

### Polecenia zmiany limitu w czacie (v04.17)

Proste polecenia „Zmień na chwilę limit kroków na 2” i „Przywróć limit kroków” nie są wysyłane do modelu. Po sprawdzeniu sesji aplikacja pokazuje aktualny limit i instrukcję zmiany CHAT_MAX_STEPS w config.json. Nie modyfikuje plików, uprawnień ani limitu. Oznaczenie wykonania jest lokalne, licznik wynosi zero; model nie może uruchomić przypadkowej pętli zegara, diagnostyki i kalkulatora. Dotyczy wyłącznie polecenia w trybie chat, bez załączonego obrazu; analiza takiej wiadomości nadal pozostaje analizą danych.

### Lokalny limit w interfejsie (v04.18)

Pole „Limit kroków” nad obszarem pracy pozwala zmniejszyć limit dla następnych zadań w bieżącej karcie, bez restartu. Obowiązuje oba AI, analizę, ponowienie i pojedynek; nie resetuje rozmów. Przycisk „Przywróć maksimum” wraca do CHAT_MAX_STEPS. Odświeżenie strony przywraca konfigurację serwera. To nie zmienia pliku, innych użytkowników ani uprawnień.

Przeglądarka przesyła opcjonalne maxSteps. Serwer po sprawdzeniu sesji wymaga liczby całkowitej 1–CHAT_MAX_STEPS; błędny typ lub przekroczenie maksimum daje 400 przed modelem. Brak pola korzysta z maksimum. Efektywny limit steruje całym budżetem, komunikatem, licznikiem i diagnostyką. Zmiana konfiguracji na serwerze wciąż wymaga restartu/nowego wdrożenia.

### Lokalne narzędzia ustawień z czatu (v04.20)

Polecenia „Ustaw limit kroków na 2”, „Przywróć limit kroków” i „Ustaw wysokość czatów na 800 px” wykonują lokalne narzędzia ustawLimitKrokow / ustawWysokoscCzatu zamiast wyświetlania samej instrukcji. Nie wywołują modelu. Po sprawdzeniu sesji serwer waliduje odpowiednio 1–CHAT_MAX_STEPS i 360–1400 px; wysyła data-ui-settings. Po poprawnym zakończeniu odpowiedzi klient sprawdza akcję ponownie i aktualizuje wspólny stan, również pola formularzy. Wysyłka do obu AI wykonuje tę samą bezwzględną zmianę, więc nie podwaja wartości. Po odświeżeniu pozostają domyślne ustawienia; pliki, globalne limity i inne karty nie są zmieniane. Treść analizy lub obrazu nie wywołuje tych narzędzi. Pasek nad czatami ma po prawej kroki, a za nimi wysokość.

### Łączenie ustawień (v04.21)

„Ustaw limit kroków na 2 i wysokość czatów na 800 px” wykonuje dwie lokalne akcje w jednej odpowiedzi. Można użyć „i” lub „oraz”, z powtórzeniem „Ustaw” albo bez niego. Serwer oraz klient sprawdzają obie wartości i unikalność narzędzi przed zastosowaniem któregokolwiek ustawienia; błędna para nie powoduje częściowej zmiany. Nie wywołuje to modelu ani edycji plików.

Uchwyt zmiany wysokości jest wycentrowany względem całego paska. Ustawienia pozostają razem po prawej; na wąskim pasku przechodzą do osobnego rzędu, aby nie zasłaniać uchwytu.

### Limity i częściowe wyniki (v04.22)

Budżet zadania w /api/agent: maksymalnie 16 wykonań narzędzi (osobno od kroków modelu), 60 s łącznie i 10 s na pojedyncze narzędzie/API. Proste rozmowy nadal mogą kończyć oczekiwanie wcześniej, po 20 s. Fallback korzysta z pozostałego czasu, nie dostaje nowych 60 s. Narzędzia funkcji są rezerwowane przed wykonaniem; dodatkowe żądania po wyczerpaniu budżetu nie uruchamiają funkcji/API. Wyszukiwanie obu dostawców używa otoczki funkcji objętej tym samym budżetem i timeoutem. W środku nadal działa natywne OpenRouter webSearch (maxResults=3, engine=native) lub Google Search. Pomocniczy model zużywa dodatkowy krok; wewnętrzne zapytania samej usługi wyszukiwania nie są osobnymi wywołaniami funkcji aplikacji.

Błąd narzędzia kończy pętlę bez automatycznego ponawiania. Użytkownik dostaje nazwę brakującego źródła/narzędzia i potwierdzone ustalenia; wynik częściowy nie jest zatwierdzanym JSON-em sukcesu. Timeout źródła daje „źródło nie odpowiada”. Częściowy wynik ma statystyki kroków, wykonanych narzędzi i czasu w metadanych oraz w kopii. Ręczne „Ponów” nadal zaczyna nowe zadanie z nowymi limitami.

### Dashboard i Porównaj (v04.22)

Nowy tryb Dashboard: pięć niezależnych kart dla jednego lub dwóch miast — prognoza, bieżąca modelowa jakość powietrza, światło, święta w kraju miasta i polska Wikipedia. Każda karta ma stan „Ładuję…”, „OK” lub „Brak danych”; błędna pokazuje „Brak danych — spróbuj odświeżyć”, bez wartości zastępczych. Dane płyną osobno z /api/dashboard po sprawdzeniu sesji. Awaria pojedynczej karty nie przerywa pozostałych. Pogoda ma dostępny horyzont 0–15 dni; przyszły termin poza horyzontem pozostawia pozostałe karty dostępne. Brak country_code z geokodowania uniemożliwia kartę świąt, bez zgadywania kraju.

Wybrany model podsumowuje wyłącznie karty, w jednym kroku, ze schematem recommendation (wyłącznie jedno z podanych miast albo null) i explanation. Backend waliduje podsumowanie i zawsze dopisuje listę niedostępnych źródeł. Błąd/odmowa/ucięcie podsumowania nie usuwa kart. Czas dashboardu obejmuje źródła i model, maksymalnie 60 s; każde źródło ma oddzielny sygnał 10 s. W Porównaj obie kolumny mają ten sam termin; jakość powietrza i opis encyklopedyczny nie są podawane jako prognoza na wybraną datę.

Testy ręczne: Dashboard → Lizbona i jutro; Porównaj → Lizbona i Rzym, wspólny dzień; Dashboard → Kraków, termin za 30 dni (prognoza niedostępna, pozostałe źródła powinny działać). Test limitu narzędzi ma propozycję 20 oddzielnych obliczeń. Pytania nie gwarantują timeoutu prawdziwej usługi: scenariusze 10 s/60 s oraz awarii pojedynczego źródła są deterministycznie sprawdzane na lokalnych atrapach w tests/agent-limits-dashboard.test.mjs. Nie wykonano płatnych testów modeli.

## Czterej dostawcy (v05.02)

Lista dostawców, etykiety i nazwy zmiennych są w `lib/providers.ts`, a tworzenie modelu w `lib/provider-models.ts`. Domyślne modele (28.12.2026): `z-ai/glm-5.4` przez OpenRouter, `gemini-helium`, `gpt-6.2-sol`, `claude-sonnet-5-6`. Zmiana modelu to edycja `config.json`; model musi obsługiwać narzędzia, JSON Schema i obrazy.

- Claude: Opus/Sonnet 5.5 i 5.6 oraz Fable 5.1 i 5.2 [odrzucają wymuszone narzędzie](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools#forcing-tool-use) błędem 400. Krok dostaje więc jedno narzędzie, `tool_choice=auto` i wyraźne polecenie. Pominięcie narzędzia nadal odrzuca odpowiedź.
- Gemini 3 i nowsze: `thinkingLevel=low`. Helium domyślnie używa poziomu high, przez co proste pytanie potrafiło przekroczyć 20 s.
- Pozostali: narzędzie jest wymuszane. Gdy model zgłosi brak obsługi `tool_choice`, następuje jedna próba w trybie `auto`.
- GPT: żądania mają `store=false`, a narzędzia `strict=false`, aby pola opcjonalne pozostały opcjonalne.
- Wyszukiwanie GPT i Claude to osobne zapytanie z wyszukiwarką dostawcy na tym samym modelu; jest dodatkowo płatne u dostawcy.
- Obrazy nadal tworzy `OPENROUTER_IMAGE_MODEL` na kluczu OpenRouter, niezależnie od zlecającego AI.

`@ai-sdk/openai` i `@ai-sdk/anthropic` są przypięte do wersji używających tej samej `@ai-sdk/provider-utils` co `ai`. Aktualizuj wszystkie pakiety AI SDK razem.
