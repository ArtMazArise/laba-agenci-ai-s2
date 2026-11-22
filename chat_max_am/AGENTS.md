# Zasady tego projektu

- Pisz po polsku i krótko. Realizuj bieżący krok użytkownika.
- Widoczna wersja ma format `v04.xx`; obecna to `v04.03`.
- W oznaczeniu wersji pokazuj tylko numer. Nie dodawaj opisów jego znaczenia ani tematu.
- Przy kolejnej ukończonej zmianie aplikacji zwiększaj tylko `xx`, raz na spójny zestaw zmian.
- Prefiks `04` zmieniaj wyłącznie na wyraźny sygnał użytkownika.
- W `package.json` zachowuj poprawny SemVer: `0.4.3` odpowiada widocznemu `v04.03`. Synchronizuj wersję główną i pakietu głównego w `package-lock.json`. Stopka formatuje ją automatycznie.
- Nie odczytuj ani nie wypisuj istniejących sekretów. Nie wykonuj samodzielnie płatnych wywołań modeli.
