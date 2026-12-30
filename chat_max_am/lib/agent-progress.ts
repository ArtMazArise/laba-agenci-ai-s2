// Krótkie, jawne ustalenia z wyników narzędzi. Bez dodatkowego wywołania modelu,
// promptów, rozumowania modelu, plików obrazów i surowych błędów dostawcy.
export function toolFinding(name: string, value: unknown): string | undefined {
  if (!value || typeof value !== "object" || !("ok" in value) || value.ok !== true) return;
  const v = value as Record<string, any>;
  const text = (x: unknown, max = 600) => typeof x === "string" ? x.slice(0, max) : "";
  const number = (x: unknown) => typeof x === "number" && Number.isFinite(x) ? String(x) : "";
  switch (name) {
    case "kalkulator": return number(v.result) ? `Wynik obliczenia: ${number(v.result)}.` : undefined;
    case "kursWalutyNBP":
      if (typeof v.comparisonDraft === "string") return text(v.comparisonDraft, 1200);
      return number(v.rate) ? `${text(v.currency)}: ${number(v.rate)} PLN, data publikacji ${text(v.effectiveDate)}.${v.conversion ? ` Przeliczenie: ${number(v.conversion.amount)} ${text(v.conversion.from)} = ${number(v.conversion.result)} ${text(v.conversion.to)}.` : ""}` : undefined;
    case "pogodaOpenMeteo": return Array.isArray(v.forecast) ? `${text(v.location)}: ${v.forecast.slice(0, 4).map((day: any) => `${text(day.date)}: ${number(day.temperatureMinC)}–${number(day.temperatureMaxC)}°C, opady ${number(day.precipitationMm)} mm`).join("; ")}. Prognoza, nie gwarancja.` : undefined;
    case "aktualnyCzas": return `${text(v.date)} ${text(v.time)} (${text(v.timezone)}), zegar serwera w chwili wykonania narzędzia.`;
    case "notatki": return `Liczba notatek: ${number(v.count)}. Operacja: ${text(v.action)}.`;
    case "zapiszProfil": return `Zapamiętano: ${[v.saved?.name, ...Object.values(v.saved?.preferences ?? {})].map((item) => text(item)).filter(Boolean).join(", ")}.`;
    case "searchKnowledge": return Array.isArray(v.fragments) && v.fragments.length ? v.fragments.map((item: any) => `${text(item.title)}: ${text(item.content, 300)}`).join(" ") : "Baza wiedzy: brak pasujących fragmentów.";
    case "wikipedia": return `${text(v.title)}: ${text(v.summary)}`;
    case "firmaNIP_MF": return `${text(v.name)}: status VAT ${text(v.statusVAT)}, data sprawdzenia ${text(v.checkedDate)}.`;
    case "swiatloSunriseSunset": return `${text(v.city)}, ${text(v.date)}: wschód ${v.sunrise === null ? "brak zdarzenia" : text(v.sunrise)}, zachód ${v.sunset === null ? "brak zdarzenia" : text(v.sunset)} (${text(v.timezone)}).`;
    case "powietrzeOpenMeteo": return `${text(v.city)}: AQI ${number(v.europeanAQI)}, PM2.5 ${number(v.pm25)}, PM10 ${number(v.pm10)} ${text(v.concentrationUnit)}; ${text(v.dataTime)} (${text(v.timezone)}), dane modelowe CAMS.`;
    case "dniWolnePL": return `Zakres ${text(v.from)}–${text(v.to)}: ${number(v.freeDaysCount)} dni wolnych w kalendarzu PL; nie potwierdza dostępności konsultacji.`;
    case "swietaNagerDate": return Array.isArray(v.holidays) ? `${text(v.country)}, ${number(v.year)}: ${v.holidays.slice(0, 6).map((h: any) => `${text(h.date)} — ${text(h.name)}${h.nationwide ? "" : " (regionalne)"}`).join("; ")}. Pełny wynik: ${v.holidays.length} świąt.` : undefined;
    case "generujObraz": return "Obraz został wygenerowany i przekazany do rozmowy.";
    case "generujKalendarz": return text(v.summary, 1500) || "Kalendarz został wygenerowany i przekazany do rozmowy.";
    case "web_search": case "google_search": return text(v.text) || "Otrzymano źródła wyszukiwania — zobacz listę źródeł.";
    case "przeliczStrefyCzasowe": return `Przeliczono strefy: ${text(v.source?.date || v.from?.date)} ${text(v.source?.time || v.from?.time)} → ${text(v.target?.date || v.to?.date)} ${text(v.target?.time || v.to?.time)}.`;
    default: return `${name}: otrzymano wynik narzędzia.`;
  }
}
export function limitReport(findings: string[], issue?: string, stepLimit = 6) {
  return `Zatrzymałem się po ${stepLimit} krokach\n${findings.length ? `Dotychczasowe ustalenia:\n${findings.map((finding, index) => `${index + 1}. ${finding}`).join("\n")}` : "Nie uzyskałem jeszcze potwierdzonych danych."}${issue ? `\nNieukończone: ${issue.slice(0, 500)}` : ""}\nZadanie nie zostało ukończone w całości.`;
}
