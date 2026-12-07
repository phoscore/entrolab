import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {GALACTIC_CENTER_ICRS,GALACTIC_SUN,galactocentric} from '../dist/explorer/milky-way-frame.mjs';
import {BAR_AXIS,DISC_GUIDES,GALACTIC_ARMS} from '../dist/explorer/milky-way-paint.mjs';
import {galacticScale,solarScale,stellarScale} from '../dist/explorer/spatial-navigation.mjs';
import {loadMilkyWay} from '../dist/explorer/milky-way-data.mjs';

const root=new URL('../',import.meta.url);
const fixture=async name=>JSON.parse(await readFile(new URL('cosmic-explorer/milky-way/'+name,root)));
const norm=(a,b)=>Math.hypot(...a.map((value,i)=>value-b[i]));

test('Galactocentric coordinates match independent Astropy checks and retain a right-handed frame',async()=>{
  const {references}=await fixture('astropy-reference.json');
  for(const row of references)assert.ok(norm(galactocentric(row.ra,row.dec,row.distance),row.xyz)<1e-10,row.id);
  assert.ok(norm(galactocentric(...GALACTIC_CENTER_ICRS,8.178),[0,0,0])<1e-12);
  assert.equal(GALACTIC_SUN[2],.0208);
  assert.ok(Math.abs(Math.hypot(...GALACTIC_SUN)-8.178)<1e-12);
  const [a,b,c]=[[0,0],[90,0],[0,90]].map(coords=>galactocentric(...coords,1).map((v,i)=>v-GALACTIC_SUN[i]));
  const determinant=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]);
  assert.ok(Math.abs(determinant-1)<1e-12);
  for(const invalid of [[-1,0,1],[0,91,1],[0,0,-1]])assert.throws(()=>galactocentric(...invalid),RangeError);
});

test('Scale routes are reciprocal and the shared Sun has a frame-specific position',()=>{
  const scales=[solarScale,stellarScale,galacticScale];
  for(const scale of scales){
    assert.equal(scale.anchor.id,'sun');
    for(const id of scale.neighbors)assert.ok(scales.find(item=>item.id===id).neighbors.includes(scale.id));
  }
  assert.deepEqual(solarScale.anchor.origin,[0,0,0]);
  assert.deepEqual(stellarScale.anchor.origin,[0,0,0]);
  assert.deepEqual(galacticScale.anchor.origin,GALACTIC_SUN);
  assert.equal(Math.hypot(...BAR_AXIS[0]),5);
  assert.ok(BAR_AXIS[1][0]<0&&BAR_AXIS[1][1]>0);
  assert.ok(GALACTIC_ARMS.every(({points})=>points.every(p=>p[2]===0)));
  const local=GALACTIC_ARMS.find(({name})=>name[1]==='Local Arm').points;
  assert.ok(local.some(p=>Math.abs(Math.hypot(...p)-8.26)<1e-12));
  assert.equal(DISC_GUIDES.length,5);
});

test('Milky Way release reproduces offline and rejects a corrupted catalogue and cancellation',async()=>{
  execFileSync(process.execPath,['scripts/build-milky-way.mjs','--check'],{cwd:root});
  const read=async url=>new Response(await readFile(url));
  const rows=await loadMilkyWay(new AbortController().signal,read);
  const capture=await fixture('capture.json');
  assert.equal(rows.length,144);
  assert.equal(rows.length+Object.keys(capture.excluded).length,162);
  assert.equal(rows.find(row=>row.id==='NGC 104').distance,4.521);
  assert.ok(rows.every(row=>norm(row.xyz,galactocentric(row.ra,row.dec,row.distance))<1e-7));
  await assert.rejects(loadMilkyWay(new AbortController().signal,async url=>{
    const bytes=await readFile(url);
    if(url.pathname.endsWith('objects.json'))bytes[13]^=1;
    return new Response(bytes);
  }),/integrity/);
  const controller=new AbortController();controller.abort();
  await assert.rejects(loadMilkyWay(controller.signal,read),{name:'AbortError'});
});
