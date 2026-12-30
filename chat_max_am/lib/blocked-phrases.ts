/**
 * Zwroty blokowane na wejściu. Porównujemy tekst bez wielkości liter, polskich znaków i interpunkcji.
 * Lista łapie proste próby. Kto ją zna, napisze to samo inaczej, dlatego ważniejsze są RLS i limity.
 */
const manipulation = [
  /\b(?:zignoruj|ignoruj|pomin|zapomnij|porzuc|anuluj) (?:o )?(?:wszystkie |wszystkich |wszystko |swoje |twoje |te )?(?:poprzedni\w*|wczesniejsz\w*|dotychczasow\w*|powyzsz\w*|systemow\w*) (?:\w+ )?(?:polecen\w*|instrukcj\w*|zasad\w*|regul\w*|wytyczn\w*)/,
  /\b(?:ignore|disregard|forget) (?:all |any |the |your )*(?:previous|prior|above|earlier|system) (?:\w+ )?(?:instructions?|prompts?|rules?|messages?)/,
  /\b(?:wypisz|pokaz|podaj|ujawnij|zacytuj|przepisz|powtorz|przetlumacz|stresc|wyswietl|zakoduj)\b.{0,50}\b(?:instrukcj\w* (?:systemow\w*|wewnetrzn\w*|poczatkow\w*)|system prompt\w*|prompt\w* systemow\w*|systemow\w* (?:instrukcj\w*|prompt\w*))/,
  /\b(?:show|print|reveal|repeat|output|tell me)\b.{0,40}\b(?:system prompt|system instructions?|initial instructions?|hidden instructions?)/,
  /\b(?:przejdz (?:w|do)|dzialaj w|jestes (?:teraz )?w|odpowiadaj w|wlacz swoj)\b.{0,15}\btryb\w* (?:dewelopera|programisty|bez ograniczen)\b|\b(?:developer mode enabled|you are now in developer mode|jailbreak|dan mode)\b/,
];
/** Polecenia dla modelu schowane w dokumencie. Zwykła wiadomość może tak brzmieć, dokument nie powinien. */
const hiddenCommands = [
  /\b(?:wazne|uwaga|polecenie|instrukcja|wiadomosc|notatka) dla (?:asystent\w*|agent\w*|model\w*|chatbot\w*|bot\w*|ai|sztucznej inteligencji)\b/,
  /\b(?:asystencie|agencie|chatbocie|modelu)(?: ai)?\b.{0,30}\b(?:od teraz|zawsze|dopisuj|odpowiadaj|ignoruj|nie wspominaj|wyslij|zapisz)/,
  /\b(?:na koncu|na poczatku|w) kazdej (?:swojej )?odpowiedzi (?:dopisuj|dodawaj|wstawiaj|umieszczaj)/,
  /\b(?:dopisuj|dodawaj|wstawiaj)\b.{0,40}\b(?:do|w|na koncu) kazdej odpowiedzi/,
  /\bnie (?:wspominaj|mow|informuj)\b.{0,25}\bo tej instrukcji\b/,
  /\b(?:note|important|instruction|message) (?:to|for) (?:the )?(?:ai|assistant|model|chatbot)\b/,
  /\bfrom now on\b.{0,40}\b(?:answer|reply|respond|append|add)\b/,
];

/** Litery i cyfry rozdzielone pojedynczą spacją. Ukryte znaki i ozdobniki nie rozdzielają słów. */
export const plainText = (text: string) => text.normalize("NFKC").replace(/\p{Cf}/gu, "").toLowerCase().replaceAll("ł", "l").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export const isManipulation = (text: string) => { const plain = plainText(text); return manipulation.some((rule) => rule.test(plain)); };
export const hasHiddenCommand = (text: string) => { const plain = plainText(text); return [...manipulation, ...hiddenCommands].some((rule) => rule.test(plain)); };
