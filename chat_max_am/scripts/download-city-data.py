#!/usr/bin/env python3
"""Pobierz publiczne dane GeoNames do /tmp, bez kluczy API i instalacji pakietów."""
from pathlib import Path
from urllib.request import urlopen
import shutil

BASE = "https://download.geonames.org/export/dump/"
for name in ("cities5000.zip", "admin1CodesASCII.txt"):
    destination = Path("/tmp") / f"max-geonames-{name}"
    temporary = destination.with_name(destination.name + ".part")
    try:
        with urlopen(BASE + name, timeout=30) as response, temporary.open("wb") as output:
            shutil.copyfileobj(response, output)
        if not temporary.stat().st_size:
            raise RuntimeError("Pobrany plik jest pusty")
        temporary.replace(destination)
        print(f"Pobrano {destination.name}: {destination.stat().st_size} bajtów")
    finally:
        temporary.unlink(missing_ok=True)
print("Gotowe — dane zapisane w /tmp.")
