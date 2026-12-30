/** Wszystko, co dopasowuje poranny briefing: miasto, waluty, temat prasówki i liczba dni w kalendarzu. */
export const briefingConfig = {
  reader: "Studio NovaMAX, które wdraża AI w małych firmach",
  city: "Warszawa",
  currencies: ["EUR", "USD"],
  newsTopic: "sztuczna inteligencja w małych firmach",
  newsCount: 3,
  calendarDays: 7,
} as const;
