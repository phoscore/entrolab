"""Regenerate independent coordinate fixtures with Astropy 8.0.3."""
from pathlib import Path
import astropy
import astropy.units as u
from astropy.coordinates import Galactocentric, SkyCoord
import json

root = Path(__file__).resolve().parent
capture = json.loads((root / 'capture.json').read_text())
center = [266.4168370833333, -29.0078105555556]
frame = Galactocentric(galcen_coord=SkyCoord(*center, unit='deg'), galcen_distance=8.178*u.kpc,
                       z_sun=20.8*u.pc, roll=0*u.deg)
targets = [('Sun', 0, 0, 0), ('Sgr A*', *center, 8.178),
           ('ICRS X', 0, 0, 1), ('ICRS Y', 90, 0, 1), ('ICRS Z', 0, 90, 1)]
targets += [(r[0],r[2],r[3],r[5]) for r in capture['rows']
            if r[0] in ('NGC 104','NGC 5139','NGC 6205','Arp 2')]
references = []
for name, ra, dec, distance in targets:
    vector = SkyCoord(ra=ra*u.deg, dec=dec*u.deg, distance=distance*u.kpc).transform_to(frame)
    references.append(dict(id=name, ra=ra, dec=dec, distance=distance, xyz=vector.cartesian.xyz.to_value(u.kpc).tolist()))
print(json.dumps(dict(astropy=astropy.__version__,frame='entrolab-sgr-a-galactocentric-1',references=references), indent=2))
