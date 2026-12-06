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

async function openImmersive(page,prefix,native){
  if(!native)await page.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
  await page.locator('#'+prefix+'Expand').click();
  await modal(page).waitFor();
  if(native)await page.waitForFunction(()=>Boolean(document.fullscreenElement));
}

for(const [native,exit] of [[true,'Escape'],[false,'Escape'],[false,'button']]){
  test(`B1 audit: ${native?'native':'fallback'} ${exit} cancels an outstanding scene switch`,{timeout:30000},async()=>{
    const {p,context}=await harness.lab();
    const started=Promise.withResolvers(), release=Promise.withResolvers(), settled=Promise.withResolvers();
    try{
      await solar(p);
      let requests=0;
      await p.route(manifest,async route=>{
        if(++requests!==1){await route.continue();return;}
        started.resolve();
        await release.promise;
        try{await route.continue();}catch{/* The browser may already have cancelled the request. */}
        finally{settled.resolve();}
      });
      await openImmersive(p,'sol',native);
      await p.locator('#solTools > summary').click();
      await p.locator('#solScaleGo').click();
      await started.promise;
      assert.equal((await state(p)).scale.loading,true);
      if(exit==='Escape')await p.keyboard.press('Escape');
      else await p.locator('#solExit').click();
      await modal(p).waitFor({state:'hidden'});
      await p.waitForFunction(()=>!document.fullscreenElement&&document.activeElement?.id==='solExpand');
      assert.equal((await state(p)).scale.loading,false);
      release.resolve();
      await settled.promise;
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal((await state(p)).mode,'solar');
      assert.equal((await state(p)).scale.previous,null);
      await p.locator('#solScaleGo').click();
      await waitForMode(p,'neighborhood');
      assert.equal(requests,2);
    }finally{release.resolve();await context.close();}
  });
}

test('B1 audit: a failed module request is retried in the same page',{timeout:30000},async()=>{
  const {p,context}=await harness.lab();
  try{
    await solar(p);
    const requests=[];
    await p.route(url=>url.pathname.endsWith('/explorer/neighborhood-view.mjs'),async route=>{
      requests.push(route.request().url());
      if(requests.length===1)await route.fulfill({status:503,body:'Temporary module failure'});
      else await route.continue();
    });
    const go=p.locator('#solScaleGo');
    await go.click();
    await p.waitForFunction(()=>!entrolabExplorer.inspect().scale.loading);
    assert.equal((await state(p)).mode,'solar');
    assert.match(await p.locator('#solScaleStatus').textContent(),/Versuche es erneut/);
    await go.click();
    await p.waitForFunction(()=>!entrolabExplorer.inspect().scale.loading);
    assert.equal(requests.length,2,'retry must fetch the module again');
    assert.notEqual(requests[0],requests[1]);
    await waitForMode(p,'neighborhood');
    assert.equal((await state(p)).neighborhood.status,'ready');
  }finally{await context.close();}
});

test('B1 audit: portrait exit exposes the active scene’s focused fullscreen control',{timeout:30000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:390,height:640},isMobile:true,hasTouch:true});
  try{
    await p.locator('[data-language=en]').tap();
    await solar(p);
    await p.locator('#solTarget').selectOption('saturn');
    const before=(await state(p)).solar;
    await p.locator('#solExpand').evaluate(button=>button.scrollIntoView({block:'start',behavior:'instant'}));
    await openImmersive(p,'sol',false);
    await p.locator('#solTools > summary').tap();
    await p.locator('#solScaleGo').tap();
    await waitForMode(p,'neighborhood');
    await p.locator('#snCanvas').press('ArrowRight');
    const pose=(await state(p)).neighborhood.camera;
    await p.locator('#snExit').tap();
    await modal(p).waitFor({state:'hidden'});
    const focus=await p.locator('#snExpand').evaluate(button=>{
      const rect=button.getBoundingClientRect();
      const visual=window.visualViewport;
      const top=visual?.offsetTop??0;
      return {focused:document.activeElement===button,visible:rect.top>=top-1&&rect.bottom<=top+(visual?.height??innerHeight)+1};
    });
    assert.deepEqual(focus,{focused:true,visible:true});
    const after=await state(p);
    assert.deepEqual(after.neighborhood.camera,pose);
    assert.equal(after.solar.day,before.day);
    assert.equal(after.solar.selected,before.selected);
    assert.equal(after.scale.previous,'solar');
  }finally{await context.close();}
});

for(const [language,native] of [['de',true],['en',false]]){
  test(`B1 audit: fullscreen arrival shows localized epoch context inside the modal (${language})`,{timeout:30000},async()=>{
    const desktop={width:1440,height:900},mobile={width:640,height:390};
    const {p,context}=await harness.lab({viewport:native?desktop:mobile,isMobile:!native,hasTouch:!native});
    try{
      const select=target=>native?target.click():target.tap();
      await select(p.locator('[data-language='+language+']'));
      await solar(p);
      await openImmersive(p,'sol',native);
      const dialog=modal(p);
      const notice=dialog.getByRole('status').filter({hasText:/J2000|J2016\.0/});
      assert.equal(await notice.count(),0,'opening fullscreen alone shows no arrival notice');
      await select(p.locator('#solTools > summary'));
      await select(p.locator('#solScaleGo'));
      await waitForMode(p,'neighborhood');
      await notice.waitFor({timeout:3000});
      assert.match(await notice.textContent(),language==='de'?/statische Karte · Gaia J2016\.0/:/static map · Gaia J2016\.0/);
      assert.match(await dialog.ariaSnapshot(),/status: .*Gaia J2016\.0/);
      await select(p.locator('#snTools > summary'));
      await select(p.locator('#snScaleBack'));
      await waitForMode(p,'solar');
      assert.match(await notice.textContent(),language==='de'?/J2000-Ekliptik · Modellzeit TDB/:/J2000 ecliptic · TDB model time/);
      await notice.waitFor({state:'hidden',timeout:8000});
      assert.equal(await dialog.count(),1);
      assert.equal(await p.evaluate(()=>document.activeElement?.id),'solCanvas');
    }finally{await context.close();}
  });
}
