import {test} from 'node:test';
import assert from 'node:assert/strict';
import {solarScale,stellarScale} from '../dist/explorer/spatial-navigation.mjs';
import {AU_KM,solarState,J2000} from '../dist/explorer/solar-model.mjs';
import {PC_TO_LY} from '../dist/explorer/foundation/neighborhood-format.mjs';
import {spaceCamera,spaceProjector} from '../dist/explorer/solar-space.mjs';

test('spatial scales share the Sun identity and use independent physical units',()=>{
  assert.equal(solarScale.anchor,stellarScale.anchor);
  const solarModelSun=solarState(J2000).find(({body})=>body.id===solarScale.anchor.id);
  assert.deepEqual(solarModelSun.vector,solarScale.anchor.origin);
  assert.equal(solarScale.unit,'AU');
  assert.ok(Math.abs(solarScale.standOff*AU_KM-224396806.05)<1e-6);
  assert.equal(stellarScale.unit,'pc');
  assert.ok(Math.abs(stellarScale.standOff*PC_TO_LY-32.61563777167433)<1e-10);
  // The local focus is computed in each frame, with no inter-frame camera conversion.
  for(const {anchor,standOff} of [solarScale,stellarScale]){
    const project=spaceProjector({...spaceCamera(),focus:anchor.origin},640,400,standOff);
    const {x,y,depth}=project(anchor.origin);
    assert.deepEqual([x,y,depth],[320,200,standOff]);
  }
});
