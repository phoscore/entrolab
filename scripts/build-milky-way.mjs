import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {galactocentric} from '../dist/explorer/milky-way-frame.mjs';

const root = new URL('../',import.meta.url);
const release = 'milky-way-2021.1';
const capture = await readFile(new URL('cosmic-explorer/milky-way/capture.json',root));
const source = JSON.parse(capture);
const digest = value => createHash('sha256').update(value).digest('hex');
assert.equal(source.version,1);
assert.equal(source.rows.length+Object.keys(source.excluded).length,162);
const ids = new Set();
const rows = source.rows.map(([id,catalogue,ra,dec,members,distance,plus,minus])=>{
  assert.ok(id && !ids.has(id) && catalogue);
  ids.add(id);
  assert.ok(Number.isInteger(members) && members>=10);
  assert.ok(distance>0 && distance<=40 && plus>0 && minus>0 && Math.max(plus,minus)<=distance*.2);
  return {id,ra,dec,distance,plus,minus,xyz:galactocentric(ra,dec,distance).map(value=>Number(value.toFixed(7)))};
});
const out = new URL(`dist/explorer/data/${release}/`,root);
await mkdir(out,{recursive:true});
const payload = JSON.stringify(rows)+'\n';
const manifest = {
  release,schema:1,frame:'entrolab-sgr-a-galactocentric-1',unit:'kpc',
  positionsEpoch:'Gaia EDR3 J2016.0',count:rows.length,
  source:{captureSha256:digest(capture),...source.sourceHashes},
  catalogue:{bytes:Buffer.byteLength(payload),sha256:digest(payload)},
};
const manifestText = JSON.stringify(manifest,null,2)+'\n';
const pin = `export const MILKY_WAY_RELEASE = '${release}';\nexport const MILKY_WAY_MANIFEST = '${digest(manifestText)}';\n`;
for(const [url,contents] of [[new URL('objects.json',out),payload],[new URL('manifest.json',out),manifestText],
  [new URL('dist/explorer/milky-way-pin.mjs',root),pin]]){
  if(process.argv.includes('--check')) assert.equal(await readFile(url,'utf8'),contents,fileURLToPath(url));
  else await writeFile(url,contents);
}
console.log(`${release} · ${rows.length} verified cluster entries · ${manifest.catalogue.bytes} bytes`);
