# Publikacja MAX na własnym GitHub i Vercel

Publikujemy tylko chatbot. Repozytorium nadrzędne zawiera materiały LABA — nie dodawaj tam nowego commita ani nie używaj jego remote do publikacji aplikacji.

## Przygotowanie źródeł

1. `npm install` uzupełnia istniejący `package-lock.json`. Zachowaj lockfile.
2. Wykonaj `npm test`, `npx tsc --noEmit` oraz `npm run build`. Build powinien sprawdzać typy, nie pomijać błędów.
3. Wykonaj `npm run publish:prepare`. Skrypt sprawdza indeks Git pod kątem nazw plików sekretów i rozpoznanych wzorców kluczy, sprawdza zgodność lockfile i kopiuje wyłącznie kod aplikacji do `.publish/max-chatbot/`. Sekrety nie są odczytywane z `.env.local` ani kopiowane. W razie śledzonego sekretu lub wykrytego klucza skrypt zatrzymuje publikację i nie wypisuje jego wartości.
4. W utworzonej kopii jest osobne repo Git z gałęzią `main` i przygotowanymi plikami do commita, bez historii kursu, remote, `.env.local`, `.auth-state`, `.vercel` i `node_modules`. Skrypt nie robi commita ani push. Nie nadpisuje istniejącej kopii.
5. Na swoim koncie GitHub utwórz nowe, puste repozytorium, np. `max-chatbot`. Nie inicjalizuj go dodatkowym README. Następnie w katalogu `.publish/max-chatbot` zapisz commit i ustaw remote na to konkretne repozytorium. Przed push sprawdź `git remote -v`. Nie może to być repo `laba-agenci-ai-s2`, fork kursu ani repo prowadzącego.

Nigdy nie używaj `git add -f` do plików `.env`. `.env.example` może być w repo — pola sekretów muszą być puste. Skan wzorców jest kontrolą pomocniczą, nie gwarancją wykrycia każdego możliwego sekretu. Jeśli sekret był już w historii opublikowanego repo, zatrzymaj publikację i wymień ten sekret; samo dodanie gitignore nie usuwa go z historii.

## Import do Vercel

1. Zaloguj się do Vercel przez własne konto. Wybierz Add New → Project i zaimportuj wyłącznie nowe repo chatbota. Framework: Next.js, Root Directory: katalog główny repo, Build Command: `npm run build`, Install Command: `npm ci`. Wybierz obsługiwaną wersję Node.js 24 LTS.
2. W ustawieniach Environment Variables wpisz wymagane zmienne samodzielnie w panelu. Nie podawaj haseł ani tokenów w rozmowie. Nie używaj prefiksu `NEXT_PUBLIC_` dla sekretów.
3. W Supabase uruchom `baza-konta.sql`, `baza-misje.sql`, `baza-briefingi.sql` oraz `baza-bezpieczenstwo.sql` i ustaw logowanie według README („Konta i prywatne dane”).
4. W Supabase → Authentication → URL Configuration ustaw **Site URL** na adres z Vercel, a w **Redirect URLs** dodaj `https://twoj-adres.vercel.app/**`. Wpis `http://localhost:3000/**` zostaw.
5. Przy logowaniu przez Google dodaj adres z Vercel w Google Cloud → Clients → Authorized JavaScript origins. Authorized redirect URIs zostaje bez zmian (adres z Supabase).
6. Po dodaniu zmiennych opublikuj ponownie: nowe wartości działają dopiero w nowym wdrożeniu.

## Nazwy zmiennych na Vercel

Konta i baza (wymagane, bez nich logowanie jest zablokowane):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Opcjonalne: `CHAT_DUEL_ROUNDS`. Listę pytań włącza `config.json`. Niepotrzebne od v07: `CHAT_PASSWORD`, `SESSION_SECRET`, `CHAT_MAX_ATTEMPTS`, `BLOB_READ_WRITE_TOKEN`.

Briefing i webhook (środowisko Production):

- `SUPABASE_SECRET_KEY` — tabele `briefings`, `api_usage` i `security_events`; bez niego limity odmawiają każdego wywołania modelu
- `CRON_SECRET` — ta sama wartość co w `.env.local`
- `WEBHOOK_SECRET`

Limity i panel bezpieczeństwa: `ADMIN_EMAILS`, `DAILY_TOKEN_LIMIT`, opcjonalnie `RATE_LIMIT_PER_HOUR`.

Harmonogram jest w `vercel.json`; widać go w panelu Vercel → Cron Jobs dopiero po publikacji produkcyjnej.

Klucze modeli:

- `OPENROUTER_API_KEY` — wszystkie cztery czaty i obrazy
- `GOOGLE_GENERATIVE_AI_API_KEY` — opcjonalny; tylko gdy `GEMINI_MODEL` nie ma `google/` w nazwie

Modele (`*_MODEL`, `IMAGE_MODEL`) i włączniki (`*_ENABLED`) są w `config.json`, który ma pierwszeństwo; nie trzeba ich dodawać na Vercel.

## Obowiązkowe sprawdzenie opublikowanego adresu

Nie uznawaj publikacji za skończoną na podstawie samego zielonego builda.

1. Otwórz adres w prywatnym oknie: ma być strona `/login`.
2. Bez sesji wykonaj w konsoli `fetch('/api/agent', {method: 'POST', credentials: 'omit'}).then(async r => console.log(r.status, await r.text()))`. Oczekuj 401 i komunikatu MAX.
3. Załóż konto wymyślonym adresem, napisz „Cześć” i odśwież stronę: rozmowa wraca.
4. W drugim prywatnym oknie załóż drugie konto: czat i Historia są puste.
5. Zaloguj się przez Google, potem kliknij „Wyloguj” i „Wstecz”: nie widać rozmowy.

Dokumentacja: [GitHub → Vercel](https://vercel.com/docs/git/vercel-for-github), [zmienne środowiskowe](https://vercel.com/docs/environment-variables), [prywatny Blob i zapisy warunkowe](https://vercel.com/docs/vercel-blob/using-blob-sdk).
