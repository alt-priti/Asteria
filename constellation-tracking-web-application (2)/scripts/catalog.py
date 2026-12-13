#!/usr/bin/env python3
"""Optional offline build step. See public/credits.txt for attribution and licences."""
import csv
import gzip
import json
from pathlib import Path
import re
import struct
import sys
import tempfile
from urllib.request import urlretrieve

ROOT = Path(__file__).resolve().parents[1]
SOURCES = {
    'hyg.csv': 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv',
    'bsc.gz': 'https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_bsc5p.tdat.gz',
    'iau.dat': 'https://raw.githubusercontent.com/dcf21/constellation-stick-figures/master/constellation_lines_iau.dat',
}
CODES = '''And Ant Aps Aqr Aql Ara Ari Aur Boo Cae Cam Cnc CVn CMa CMi Cap Car Cas Cen Cep Cet Cha Cir Col
Com CrA CrB Crv Crt Cru Cyg Del Dor Dra Equ Eri For Gem Gru Her Hor Hya Hyi Ind Lac Leo LMi Lep Lib Lup Lyn
Lyr Men Mic Mon Mus Nor Oct Oph Ori Pav Peg Per Phe Pic Psc PsA Pup Pyx Ret Sge Sgr Sco Scl Sct Ser Sex
Tau Tel Tri TrA Tuc UMa UMi Vel Vir Vol Vul'''.split()


def constellations(path):
    figures = {}
    for line in path.read_text().splitlines():
        if line.startswith('* '):
            name = line[2:].strip()
            if name.startswith('Serpens'):
                name = 'Serpens'
            name = re.sub('(?<=[a-z])(?=[A-Z])', ' ', name).replace('Bootes', 'Boötes')
            figures.setdefault(name, [])
        if line.startswith('['):
            # A trailing asterisk denotes a star in an adjacent constellation.
            ids = [int(i.rstrip('*')) for i in json.loads(line)]
            # Xi Ursae Majoris has no HIP field in HYG 4.1; use its primary.
            figures[name].append([1118742 if i == 55203 else i for i in ids])
    # Compact hourglass outline. The IAU file leaves Men and Mic empty;
    # connect their principal stars using our own simplified paths.
    figures['Orion'] = [[27989, 26207, 25336, 25930, 24436, 27366, 26727, 27989],
                        [26727, 26311, 25930]]
    figures['Mensa'] = [[23467, 22871, 25918, 29271]]
    figures['Microscopium'] = [[102693, 103127, 102831, 103738, 105140, 105382, 103127]]
    assert len(figures) == len(CODES) == 88
    return [dict(name=name, code=code, paths=paths) for code, (name, paths) in zip(CODES, figures.items())]


def heasarc(path):
    stars = {}
    with gzip.open(path, 'rt', encoding='latin-1') as stream:
        for line in stream:
            if line.startswith('line[1] = '):
                columns = line[10:].strip().split()
            if line.startswith('<DATA>'):
                break
        for line in stream:
            row = dict(zip(columns, line.split('|')))
            if 'hr' in row:
                stars[row['hr']] = row
    assert stars['1713']['name'].strip() == 'HR 1713'
    return stars


def build(cache):
    cache.mkdir(exist_ok=True, parents=True)
    for file, url in SOURCES.items():
        if not (cache / file).exists():
            urlretrieve(url, cache / file)
    figures = constellations(cache / 'iau.dat')
    bsc = heasarc(cache / 'bsc.gz')
    endpoints = {i for f in figures for path in f['paths'] for i in path}
    spectra, names, aliases, bright, ids, faint = {}, {}, {}, [], set(), bytearray()
    with (cache / 'hyg.csv').open(encoding='utf-8', newline='') as source:
        for s in csv.DictReader(source):
            if s['id'] == '0':  # Local Sun
                continue
            ident = int(s['hip'] or 1000000 + int(s['id']))
            assert ident not in ids
            ids.add(ident)
            nasa = bsc.get(s['hr'], {})
            hr = int(nasa.get('hr', 0))
            mag = round(float(nasa.get('vmag') or s['mag']) * 100)
            ra = round(float(s['ra']) * 15, 5)
            dec = round(float(s['dec']), 5)
            pc = float(s['dist'])
            ly = round(pc * 3.26156, 2) if 0 < pc < 100000 else 0
            spectral_id = spectra.setdefault(s['spect'], len(spectra))
            record = [ident, ra, dec, ly, mag, CODES.index(s['con']), spectral_id, hr]
            if s['proper']:
                names[ident] = s['proper']
            if s['proper'] or mag <= 450 or ident in endpoints:
                bright.append(record)
                if nasa.get('alt_name'):
                    aliases[ident] = nasa['alt_name'].strip()
            else:
                faint.extend(struct.pack('<IfffhBxHH', *record))
    assert endpoints.issubset(ids), endpoints - ids
    chart = dict(figures=figures, names=names, aliases=aliases, spectra=list(spectra),
                 bright=bright, count=len(ids))
    (ROOT / 'src/sky').mkdir(exist_ok=True, parents=True)
    (ROOT / 'src/sky/chart.json').write_text(json.dumps(chart, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (ROOT / 'public/catalog.bin').write_bytes(faint)
    print(f'{len(ids):,} objects, {len(names)} names, {len(figures)} figures, {len(bright)} initial stars, {len(faint)//24} streamed stars')
    print('Rigel:', names[24436], aliases[24436], next(s for s in bright if s[0] == 24436))


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as temp:
        build(Path(sys.argv[1] if len(sys.argv) > 1 else temp))
