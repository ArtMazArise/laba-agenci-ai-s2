# Zasady tego projektu

- Pisz po polsku i krótko. Realizuj bieżący krok użytkownika.
- Widoczna wersja ma format `v04.xx`; obecna to `v04.39`.
- W oznaczeniu wersji pokazuj tylko numer. Nie dodawaj opisów jego znaczenia ani tematu.
- Przy kolejnej ukończonej zmianie aplikacji zwiększaj tylko `xx`, raz na spójny zestaw zmian.
- Prefiks `04` zmieniaj wyłącznie na wyraźny sygnał użytkownika.
- W `package.json` zachowuj poprawny SemVer: `0.4.39` odpowiada widocznemu `v04.39`. Synchronizuj wersję główną i pakietu głównego w `package-lock.json`. Stopka formatuje ją automatycznie.
- Nie odczytuj ani nie wypisuj istniejących sekretów. Nie wykonuj samodzielnie płatnych wywołań modeli.

## Historia zmian

- Przy każdej kolejnej ukończonej zmianie dopisz krótki wpis do pliku `chat_max_am_v0N.txt` w katalogu aplikacji, gdzie `0N` odpowiada serii widocznej wersji (np. v04.xx → `chat_max_am_v04.txt`).
- Wpis zawiera dokładny numer wersji i zwięzłe podsumowanie. Między wpisami zostaw pustą linię. Zachowuj istniejącą historię, nie nadpisuj jej.
- Nie dopisuj sekretów ani treści prywatnych wiadomości. Nie zgaduj numerów dawnych zmian: niepotwierdzone wpisy oznacz jako zakres lub brak danych.
- Zmiany wyłącznie dokumentacji opisuj osobno przy bieżącej wersji, bez podbijania numeru aplikacji.
