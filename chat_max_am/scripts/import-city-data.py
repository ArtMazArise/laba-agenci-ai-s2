#!/usr/bin/env python3
"""Importuj stolice ADM1 i miasta USA z publicznego zrzutu GeoNames.
Najpierw: python3 scripts/download-city-data.py. Bez sieci, sekretów i dodatkowych pakietów.
"""
from pathlib import Path
from zipfile import ZipFile
from datetime import datetime
import argparse
import hashlib
import json

parser = argparse.ArgumentParser()
parser.add_argument("--source-date", help="Data pobrania źródeł RRRR-MM-DD, jeśli znana")
args = parser.parse_args()
if args.source_date:
    datetime.strptime(args.source_date, "%Y-%m-%d")

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE = Path('/tmp/max-geonames-cities5000.zip')
ADMIN = Path('/tmp/max-geonames-admin1CodesASCII.txt')
POPULAR = {
    ('Beverly Hills', 'CA'), ('Santa Monica', 'CA'), ('Santa Barbara', 'CA'),
    ('Napa', 'CA'), ('Palm Springs', 'CA'), ('Monterey', 'CA'), ('Santa Cruz', 'CA'),
    ('Malibu', 'CA'), ('Miami Beach', 'FL'), ('Key West', 'FL'), ('Aspen', 'CO'),
    ('Vail', 'CO'), ('Sedona', 'AZ'), ('Flagstaff', 'AZ'), ('Newport', 'RI'),
    ('Atlantic City', 'NJ'), ('Jackson', 'WY'), ('Moab', 'UT'), ('Park City', 'UT'),
    ('South Lake Tahoe', 'CA'), ('Hilton Head Island', 'SC'), ('Cocoa Beach', 'FL'),
}
admins = {}
for line in ADMIN.read_text().splitlines():
    fields = line.split('\t')
    if len(fields) >= 4:
        admins[fields[0]] = fields[1]
with ZipFile(ARCHIVE) as archive:
    rows = [line.split('\t') for line in archive.read('cities5000.txt').decode('utf-8').splitlines()]
selected = []
found_popular = set()
for row in rows:
    if len(row) != 19:
        raise ValueError('Nieprawidłowy format wiersza GeoNames')
    feature, country, admin = row[7], row[8], row[10]
    population = int(row[14] or 0)
    regional = feature == 'PPLA'
    national = feature == 'PPLC'
    large_us = country == 'US' and population >= 100_000 and feature in {'PPL', 'PPLA', 'PPLA2', 'PPLC'}
    popular_us = country == 'US' and (row[1], admin) in POPULAR
    if not (regional or national or large_us or popular_us):
        continue
    region = admins.get(f'{country}.{admin}', '')
    if popular_us:
        found_popular.add((row[1], admin))
    selected.append(dict(id=int(row[0]), name=row[1], asciiName=row[2], countryCode=country,
                         region=region, regionCode=admin, featureCode=feature,
                         population=population, popularUS=popular_us))
missing = POPULAR - found_popular
if missing:
    raise ValueError(f'Brak potwierdzenia znanych miast: {sorted(missing)}')
if sum(row['featureCode'] == 'PPLA' for row in selected) < 3000:
    raise ValueError('Niekompletny zbiór stolic regionów')
result = dict(source=dict(name='GeoNames cities5000 + admin1CodesASCII',
    urls=['https://download.geonames.org/export/dump/cities5000.zip', 'https://download.geonames.org/export/dump/admin1CodesASCII.txt'],
    retrievedAt=args.source_date,
    license='CC BY 4.0 — https://www.geonames.org/export/',
    archiveSHA256=hashlib.sha256(ARCHIVE.read_bytes()).hexdigest(),
    selection='PPLA (stolice ADM1), PPLC (stolice państw), USA: populacja >=100000 lub jawna lista znanych miejsc. Populacja według zrzutu GeoNames, bez założenia wspólnego roku spisu.'),
    cities=sorted(selected, key=lambda row: row['id']))
output = ROOT / 'config/city-regions.json'
output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'Zapisano {len(selected)} miejsc; stolice regionów: {sum(r["featureCode"] == "PPLA" for r in selected)}, znane miasta USA poniżej progu: {sum(r["popularUS"] and r["population"] < 100000 for r in selected)}.')
