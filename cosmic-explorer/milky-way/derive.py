"""Produce a coordinate and distance capture from two versioned CC BY sources.

Usage: python cosmic-explorer/milky-way/derive.py members.zip paper.tar.gz > capture.json
"""
import hashlib
import json
import math
import re
import sys
import tarfile
import zipfile


def digest(path):
    with open(path, 'rb') as data:
        return hashlib.file_digest(data, 'sha256').hexdigest()


def key(name):
    return re.sub(r'[^a-z0-9]', '', name.lower())


# These alternate designations identify the same clusters in the authors'
# catalogue filenames and distance table. Other unmatched names are excluded.
ALIASES = {
    'djor1': 'Djorg_1', 'djor2': 'Djorg_2_ESO456-',
    'eso280': 'ESO280-06', 'eso452': 'ESO452-11',
    'rlgc1': 'Ryu_059_RLGC1', 'rlgc2': 'Ryu_879_RLGC2',
}


def distances(archive):
    with tarfile.open(archive, 'r:gz') as source:
        table = source.extractfile('findis_tab.tex').read().decode()
    previous = {}
    for line in table.splitlines():
        terms = line.split('&')
        if len(terms) != 9:
            continue
        match = re.search(r'(\d+\.\d+)\^\{\+(\d+\.\d+)\}_\{-(\d+\.\d+)\}', terms[-2])
        if match:
            name = terms[0].strip().replace('~', ' ')
            values = list(map(float, match.groups()))
            if name in previous:
                if previous[name] != values:
                    raise ValueError(f'Conflicting distances for {name}')
                continue
            previous[name] = values
            yield name, values


def center(source, member):
    samples = []
    with source.open(member) as catalog:
        for line in catalog:
            fields = line.split()
            if not fields or not fields[0].isdigit():
                continue
            ra, dec, x, y = map(float, fields[1:5])
            # Use the central six arcminutes and astrometrically accepted members.
            if int(fields[-2]) & 2 and float(fields[-1]) >= .9 and math.hypot(x, y) <= .1:
                a, d = math.radians(ra), math.radians(dec)
                samples.append((math.cos(d)*math.cos(a), math.cos(d)*math.sin(a), math.sin(d)))
    if len(samples) < 10:
        return None
    x, y, z = [math.fsum(axis) for axis in zip(*samples)]
    return [round(math.degrees(math.atan2(y,x)) % 360, 6),
            round(math.degrees(math.atan2(z, math.hypot(x,y))), 6), len(samples)]


def derive(members, paper):
    rows, excluded = [], {}
    with zipfile.ZipFile(members) as source:
        files = {path.split('/')[-1][:-4]: path for path in source.namelist()
                 if path.startswith('catalogues/') and path.endswith('.txt')}
        for name, (distance, plus, minus) in distances(paper):
            identity = key(name)
            if re.fullmatch(r'ter[0-9]+',identity):
                identity = identity.replace('ter','terzan',1)
            matches = [file for file in files if key(file) == identity or
                       any(key('_'.join(file.split('_')[:i])) == identity
                           for i in range(1,len(file.split('_'))))]
            if identity in ALIASES and ALIASES[identity] in files:
                matches = [ALIASES[identity]]
            if identity in ('sagittariusii','sgrii'):
                excluded[name] = 'classification debated'
            elif distance > 40 or max(plus, minus) > distance*.2:
                excluded[name] = 'distance or fractional uncertainty outside pilot bounds'
            elif len(matches) != 1:
                excluded[name] = 'no unique membership catalogue match'
            else:
                file = matches[0]
                position = center(source, files[file])
                if position is None:
                    excluded[name] = 'fewer than ten qualified central members'
                else:
                    rows.append([name,file,*position,distance,plus,minus])
    return {'version': 1, 'sourceHashes':{'membersZip':digest(members),'paperSource':digest(paper)},
            'columns':['name','catalogue','raICRSDeg','decICRSDeg','members','distanceKpc','plusKpc','minusKpc'],
            'excluded':excluded,'rows':rows}


if __name__ == '__main__':
    print(json.dumps(derive(*sys.argv[1:]), ensure_ascii=False, indent=2))
