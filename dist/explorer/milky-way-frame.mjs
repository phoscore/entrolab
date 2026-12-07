const radians = degrees => degrees * Math.PI / 180;

// Model origin at Sgr A*. Position is in kpc and the frame is static.
export const GALACTIC_CENTER_ICRS = Object.freeze([266.4168370833333, -29.0078105555556]);
export const SUN_DISTANCE_KPC = 8.178;
export const SUN_HEIGHT_KPC = .0208;
const heightSine = SUN_HEIGHT_KPC / SUN_DISTANCE_KPC;
const heightCosine = Math.sqrt(1 - heightSine ** 2);
export const GALACTIC_SUN = Object.freeze([-SUN_DISTANCE_KPC * heightCosine, 0, SUN_HEIGHT_KPC]);
export const GALACTIC_CENTER = Object.freeze([0, 0, 0]);
const [a, d] = GALACTIC_CENTER_ICRS.map(radians);
const eta = radians(58.5986320306);
const ca = Math.cos(a), sa = Math.sin(a), cd = Math.cos(d), sd = Math.sin(d);
const ce = Math.cos(eta), se = Math.sin(eta);
const axes = [
  [ca * cd, sa * cd, sd],
  [-ca * sd * se - sa * ce, -sa * sd * se + ca * ce, cd * se],
  [-ca * sd * ce + sa * se, -sa * sd * ce - ca * se, cd * ce],
];

export function galactocentric(ra, dec, distanceKpc) {
  if(![ra, dec, distanceKpc].every(Number.isFinite) || ra < 0 || ra >= 360 ||
    dec < -90 || dec > 90 || distanceKpc < 0) throw new RangeError('Invalid ICRS position');
  const [longitude, latitude] = [ra,dec].map(radians);
  const direction = [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];
  const [x,y,z] = axes.map(axis=>axis.reduce((sum,value,i)=>sum + value * direction[i],0) * distanceKpc);
  const fromCenter = x - SUN_DISTANCE_KPC;
  return [heightCosine * fromCenter + heightSine * z, y, -heightSine * fromCenter + heightCosine * z];
}
