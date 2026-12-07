import {checkedBytes} from './catalog.mjs';
import {MILKY_WAY_RELEASE,MILKY_WAY_MANIFEST} from './milky-way-pin.mjs';

const base = new URL(`./data/${MILKY_WAY_RELEASE}/`,import.meta.url);
const decode = bytes => JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));

export async function loadMilkyWay(signal,fetcher=fetch){
  const read=(path,metadata)=>checkedBytes(new URL(path,base),metadata,signal,fetcher);
  const manifest=decode(await read('manifest.json',{bytes:4096,exact:false,sha256:MILKY_WAY_MANIFEST}));
  if(manifest.release!==MILKY_WAY_RELEASE||manifest.schema!==1||manifest.unit!=='kpc'||
    manifest.frame!=='entrolab-sgr-a-galactocentric-1'||!Number.isInteger(manifest.count)||
    manifest.count<1||manifest.count>162||!Number.isInteger(manifest.catalogue?.bytes)||
    manifest.catalogue.bytes<1||manifest.catalogue.bytes>65536)throw Error('Invalid Milky Way manifest');
  const catalogue=decode(await read('objects.json',manifest.catalogue));
  if(!Array.isArray(catalogue)||catalogue.length!==manifest.count||
    new Set(catalogue.map(row=>row.id)).size!==catalogue.length||catalogue.some(row=>
      typeof row.id!=='string'||row.id.length<1||row.id.length>64||
      ![row.ra,row.dec,row.distance,row.plus,row.minus].every(Number.isFinite)||
      row.ra<0||row.ra>=360||Math.abs(row.dec)>90||
      row.distance<=0||row.distance>40||row.plus<=0||row.minus<=0||
      Math.max(row.plus,row.minus)>row.distance*.2||
      !Array.isArray(row.xyz)||row.xyz.length!==3||!row.xyz.every(Number.isFinite)))
    throw Error('Invalid Milky Way catalogue');
  return catalogue;
}
