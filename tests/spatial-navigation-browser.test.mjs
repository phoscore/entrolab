import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {browserHarness} from './v08-browser-harness.mjs';
import {chooseLab} from './browser-lab-navigation.mjs';

let harness;
before(async()=>{harness=await browserHarness();});
after(async()=>{await harness?.close();});

const state=page=>page.evaluate(()=>entrolabExplorer.inspect());
const waitForMode=(page,mode)=>page.waitForFunction(mode=>{
  const view=entrolabExplorer.inspect();
  return view.mode===mode&&view[mode]?.active;
},mode);
const solar=async(page,threeD=true)=>{
  await chooseLab(page,'explorer');
  await page.locator('#exSolarMode').click();
  if(threeD)await page.locator('#sol3d').click();
};
const modal=page=>page.locator('.ex-immersive-dialog[open]');
const manifest=/neighborhood-25pc-g14\.1\/manifest\.json$/;

async function sampleFrames(page,mode,canvasId){
  return page.evaluate(async({mode,canvasId})=>{
    const canvas=document.getElementById(canvasId);
    const current=()=>entrolabExplorer.inspect()[mode];
    const draw=[],response=[];
    for(let i=0;i<20;i++){
      const before=current().draws;
      const began=performance.now();
      const key=i%2?'ArrowRight':'ArrowLeft';
      canvas.dispatchEvent(new KeyboardEvent('keydown',{key,code:key,bubbles:true,cancelable:true}));
      for(let frame=0;frame<6&&current().draws===before;frame++)await new Promise(requestAnimationFrame);
      const view=current();
      if(view.draws<=before)throw Error('The active canvas did not draw after a look input');
      if(i>=4){draw.push(view.drawMs??view.duration);response.push(performance.now()-began);}
    }
    const p95=samples=>samples.sort((a,b)=>a-b)[Math.ceil(samples.length*.95)-1];
    return {samples:draw.length,drawP95:p95(draw),inputToObservedDrawP95:p95(response)};
  },{mode,canvasId});
}

const profiles=[
  {width:1440,height:900,mobile:false,native:true},
  {width:390,height:640,mobile:true,native:false},
  {width:640,height:390,mobile:true,native:false},
].flatMap(profile=>['de','en'].map(language=>({...profile,language})));
for(const profile of profiles){
  const {width,height,language,mobile,native}=profile;
  test(`B1 scale changes, focus and camera return at ${width} × ${height} (${language})`,{timeout:65000},async()=>{
    const {p,context}=await harness.lab({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    let catalogueLoads=0;
    p.on('request',request=>{if(manifest.test(request.url()))catalogueLoads++;});
    try {
      if(!native)await p.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
      await p.locator('[data-language='+language+']').click();
      await solar(p);
      await p.locator('#solDate').fill('2026-03-05');
      await p.locator('#solDate').dispatchEvent('change');
      await p.locator('#solTarget').selectOption('saturn');
      await p.locator('#solFree').click();
      if(!(await p.locator('#solExpand').isVisible()))throw Error('Fullscreen control is missing');
      await p.locator('#solExpand').click();
      await modal(p).waitFor();
      if(native)await p.waitForFunction(()=>document.fullscreenElement?.contains(document.getElementById('solCanvas')));
      const before=(await state(p)).solar;
      const tap=target=>mobile?target.tap():target.click();
      const dispatch=async(prefix,action)=>{
        await tap(p.locator('#'+prefix+'Tools > summary'));
        await tap(p.locator('#'+prefix+'Scale'+action));
      };
      await dispatch('sol','Go');
      await waitForMode(p,'neighborhood');
      assert.equal(await modal(p).count(),1);
      assert.equal(await p.evaluate(()=>document.activeElement?.id),'snCanvas');
      assert.equal(await p.evaluate(()=>Boolean(document.fullscreenElement?.contains(document.getElementById('snCanvas')))),native);
      const arrived=await state(p);
      assert.equal(arrived.scale.previous,'solar');
      assert.equal(arrived.neighborhood.status,'ready');
      assert.deepEqual(arrived.neighborhood.camera.focus,[0,0,0]);
      assert.ok(Math.abs(arrived.neighborhood.orbitDistance/10**arrived.neighborhood.camera.zoom-10)<1e-10);
      assert.equal(arrived.solar.day,before.day);
      assert.equal(arrived.solar.scheduled,false);
      await p.waitForFunction(()=>entrolabExplorer.inspect().neighborhood.draws>0);
      await modal(p).screenshot({path:join(harness.output,`spatial-stellar-${language}-${width}x${height}.png`)});
      const stellarFrames=await sampleFrames(p,'neighborhood','snCanvas');
      await dispatch('sn','Back');
      await waitForMode(p,'solar');
      const restored=await state(p);
      assert.equal(await p.evaluate(()=>document.activeElement?.id),'solCanvas');
      assert.equal(await p.evaluate(()=>Boolean(document.fullscreenElement?.contains(document.getElementById('solCanvas')))),native);
      assert.equal(restored.scale.previous,null);
      assert.deepEqual(restored.solar.free,before.free);
      assert.equal(restored.solar.selected,before.selected);
      assert.equal(restored.solar.day,before.day);
      assert.equal(restored.neighborhood.scheduled,false);
      assert.equal(restored.neighborhood.requests,0);
      await dispatch('sol','Go');
      await waitForMode(p,'neighborhood');
      await dispatch('sn','Go');
      await waitForMode(p,'solar');
      const local=await state(p);
      assert.deepEqual(local.solar.space.focus,[0,0,0]);
      assert.ok(Math.abs(Math.hypot(...local.solar.free.position)-1.5)<1e-10);
      assert.equal(local.solar.day,before.day);
      assert.equal(catalogueLoads,1);
      assert.equal(await p.evaluate(()=>document.querySelectorAll('.ex-immersive-surface').length),1);
      assert.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
      await modal(p).screenshot({path:join(harness.output,`spatial-solar-${language}-${width}x${height}.png`)});
      const solarFrames=await sampleFrames(p,'solar','solCanvas');
      await tap(p.locator('#solExit'));
      await modal(p).waitFor({state:'hidden'});
      await p.waitForFunction(()=>!document.fullscreenElement&&document.activeElement?.id==='solExpand');
      const evidence={profile,catalogueLoads,solarFrames,stellarFrames,
        stellarPositionBytes:local.neighborhood.positionBytes,stellarCanvasBytes:local.neighborhood.canvasBytes};
      console.log('B1_MEASUREMENTS '+JSON.stringify(evidence));
      await writeFile(join(harness.output,`spatial-${language}-${width}x${height}.json`),JSON.stringify(evidence,null,2));
    } finally {await context.close();}
  });
}

test('B1 catalogue failure and cancellation keep the originating scene usable and retryable',{timeout:45000},async()=>{
  const {p,context}=await harness.lab();
  try{
    await solar(p);
    let attempts=0,release,started;
    const pending=new Promise(resolve=>{started=resolve;});
    const gate=new Promise(resolve=>{release=resolve;});
    await p.route(manifest,async route=>{
      attempts++;
      if(attempts===1){started();await gate;await route.abort().catch(()=>{});}
      else if(attempts===2)await route.fulfill({status:503,body:'Unavailable'});
      else await route.continue();
    });
    const go=p.locator('#solScaleGo');
    await go.click();
    await pending;
    assert.equal((await state(p)).mode,'solar');
    assert.equal(await p.evaluate(()=>document.activeElement?.id),'solScaleCancel');
    await p.locator('#solScaleCancel').click();
    release();
    assert.equal((await state(p)).scale.loading,false);
    assert.equal(await p.evaluate(()=>document.activeElement?.id),'solScaleGo');
    await go.click();
    await p.waitForFunction(()=>!entrolabExplorer.inspect().scale.loading);
    assert.equal((await state(p)).mode,'solar');
    assert.match(await p.locator('#solScaleStatus').textContent(),/geladen werden/);
    await go.click();
    await waitForMode(p,'neighborhood');
    assert.equal(attempts,3);
    assert.equal((await state(p)).neighborhood.status,'ready');
  }finally{await context.close();}
});

test('B1 stellar entry opens local 3D while preserving an already open Solar mission',{timeout:45000},async()=>{
  const {p,context}=await harness.lab();
  try{
    await solar(p,false);
    assert.equal(await p.locator('#solScaleGo').isVisible(),false);
    await p.locator('#exNeighborhoodMode').click();
    await p.locator('#snScaleGo').click();
    await waitForMode(p,'solar');
    assert.equal((await state(p)).solar.view,'3d');
    await p.locator('#solVoyager').click();
    await p.locator('#exNeighborhoodMode').click();
    const voyager=(await state(p)).solar;
    await p.locator('#snScaleGo').click();
    await waitForMode(p,'solar');
    const resumed=(await state(p)).solar;
    assert.ok(resumed.voyager);
    assert.equal(resumed.day,voyager.day);
    assert.equal(resumed.selected,voyager.selected);
    await p.locator('#solScaleBack').click();
    await waitForMode(p,'neighborhood');
  }finally{await context.close();}
});
