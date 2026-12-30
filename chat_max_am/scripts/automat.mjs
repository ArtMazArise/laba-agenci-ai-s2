// Wywołuje briefing albo webhook tak jak automat. Sekrety wczytuje Node z .env.local; skrypt ich nie wypisuje.
const opinion = { event_id: "evt-101", type: "nowa_opinia", data: { klient: "Irena Sowa", ocena: 2, tresc: "Kurs był ciekawy, ale kubek pękł po tygodniu i nikt nie odpisał na moją reklamację." } };
const inquiry = { event_id: "evt-201", type: "zapytanie_o_konsultacje", data: { klient: "Marek Lis", firma: "Piekarnia Kłos", temat: "Agent AI do odpowiadania na pytania o zamówienia", termin: "jutro po 14:00" } };
const local = "http://localhost:3000";
const briefing = { path: "/api/cron/morning", secret: "CRON_SECRET", expected: 200 }, webhook = { path: "/api/webhook", secret: "WEBHOOK_SECRET", expected: 200 };
const tasks = {
  briefing,
  "briefing-prod": { ...briefing, production: true },
  webhook: { ...webhook, body: opinion },
  zapytanie: { ...webhook, body: inquiry },
  "zly-sekret": { ...webhook, body: opinion, wrongSecret: true, expected: 401 },
  "zle-dane": { ...webhook, body: { event_id: "evt-102", data: opinion.data }, expected: 400 },
};
const stop = (message) => { console.error(message); process.exit(1); };

const task = tasks[process.argv[2]];
if (!task) stop(`Podaj zadanie: ${Object.keys(tasks).join(", ")}.`);
const secret = process.env[task.secret]?.trim();
if (!secret && !task.wrongSecret) stop(`Brak ${task.secret} w .env.local. Dopisz ją i uruchom serwer ponownie.`);
let address = local;
if (task.production) {
  try { address = new URL(process.env.APP_URL ?? "").origin; } catch { stop("Brak APP_URL w .env.local. Wpisz adres aplikacji na Vercel, np. https://twoj-adres.vercel.app."); }
  if (!address.startsWith("https://")) stop("APP_URL musi zaczynać się od https://, bo z żądaniem idzie sekret.");
}

let response;
console.log("Wysyłam i czekam na odpowiedź. Z modelem trwa to zwykle kilka sekund, najwyżej 2 minuty.");
try {
  response = await fetch(address + task.path, {
    method: task.body ? "POST" : "GET", redirect: "manual", signal: AbortSignal.timeout(130_000),
    headers: { Authorization: `Bearer ${task.wrongSecret ? "celowo-zly-sekret" : secret}`, ...(task.body ? { "Content-Type": "application/json" } : {}) },
    ...(task.body ? { body: JSON.stringify(task.body) } : {}),
  });
} catch { stop(`Serwer ${address} nie odpowiada.${task.production ? "" : " Uruchom go poleceniem npm run dev."}`); }
const result = await response.json().catch(() => ({}));
console.log(`Kod odpowiedzi: ${response.status}${response.status === task.expected ? " (zgodnie z oczekiwaniem)" : `, oczekiwano ${task.expected}`}`);
for (const name of ["wyzwalacz", "status", "godzina"]) if (result[name]) console.log(`${name}: ${result[name]}`);
console.log(`\n${result.tresc ?? result.error ?? "Odpowiedź bez treści."}`);
if (response.status !== task.expected) process.exitCode = 1;
