import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {browserHarness} from './v08-browser-harness.mjs';
import {chooseLab} from './browser-lab-navigation.mjs';
import {bodies} from '../dist/explorer/solar-model.mjs';

let harness;
before(async()=>{harness=await browserHarness();});
after(async()=>{await harness?.close();});
const get=p=>p.evaluate(()=>entrolabExplorer.inspect());
const mode=(p,name)=>p.waitForFunction(name=>entrolabExplorer.inspect().mode===name,name);
const ready=p=>p.waitForFunction(()=>entrolabExplorer.inspect().milkyWay?.status==='ready');
const drawn=p=>p.waitForFunction(()=>entrolabExplorer.inspect().milkyWay?.draws>0);
const manifest=/\/milky-way-2021\.1\/manifest\.json$/;

for(const [width,height] of [[1440,900],[390,640],[320,620],[640,390]])for(const lang of ['de','en']){
  test(`Milky Way catalogue, perspectives and legend at ${width} × ${height} (${lang})`,{timeout:45000},async()=>{
    const mobile=width<800;
    const {p,context}=await harness.lab({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    try{
      await p.locator(`[data-language=${lang}]`).click();
      await chooseLab(p,'explorer',mobile?'tap':undefined);
      await p.locator('#exMilkyWayMode').click();await ready(p);
      const canvas=p.locator('#mwCanvas');await canvas.scrollIntoViewIfNeeded();await drawn(p);
      assert.equal((await get(p)).milkyWay.total,144);
      assert.equal(await p.locator('#mwTarget option').count(),146);
      assert.equal(await p.locator('#mwLegend li').count(),4);
      assert.match(await p.locator('#mwLegend').textContent(),lang==='en'?/Observation-based.*Model.*Illustration/s:/Beobachtungsbasiert.*Modell.*Illustration/s);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const initial=(await get(p)).milkyWay.camera;
      await p.locator('#mwTarget').selectOption('NGC 104');
      assert.deepEqual((await get(p)).milkyWay.camera,initial);
      assert.match(await p.locator('#mwObjectTitle').textContent(),/47 Tuc/);
      await p.locator('#mwOptions > summary').click();
      for(const [id,pitch] of [['Top',Math.PI/2-.001],['Side',0],['Angle',.55]]){
        await p.locator('#mw'+id).click();
        assert.equal((await get(p)).milkyWay.camera.pitch,pitch);
        if(id!=='Angle'){
          if(mobile)await p.locator('#mwExpand').click();
          await canvas.scrollIntoViewIfNeeded();
          await p.waitForFunction(()=>{
            const view=entrolabExplorer.inspect().milkyWay;
            const map=document.getElementById('mwCanvas');
            const pixels=map.getContext('2d').getImageData(0,0,map.width,map.height).data;
            return !view.scheduled&&view.markers.length>0&&pixels.some((value,i)=>i%4===3&&value>100);
          });
          const stage=mobile?p.locator('.ex-immersive-dialog[open]'):p.locator('#mwPilot');
          await stage.screenshot({path:join(harness.output,`milky-way-${id.toLowerCase()}-${width}-${lang}.png`)});
          if(mobile){
            await p.locator('#mwExit').click();
            await p.waitForFunction(()=>!document.querySelector('.ex-immersive-dialog[open]'));
          }
        }
      }
      await p.locator('#mw_illustrative').uncheck();
      assert.equal((await get(p)).milkyWay.layers.illustrative,false);
      assert.equal(await p.locator('#mwTarget option').count(),146);
      await p.locator('#mwUnits').selectOption('ly');
      assert.match(await p.locator('#mwHeliocentric').textContent(),lang==='en'?/ly/:/Lj/);
      await p.locator('#mwGo').click();
      assert.notDeepEqual((await get(p)).milkyWay.camera.focus,initial.focus);
      await p.locator('#mwBack').click();
      assert.deepEqual((await get(p)).milkyWay.camera.focus,initial.focus);
      await p.locator('#mwFree').click();
      const before=(await get(p)).milkyWay.free;
      await canvas.press('ArrowRight');
      assert.notEqual((await get(p)).milkyWay.free.yaw,before.yaw);
      await canvas.scrollIntoViewIfNeeded();await canvas.focus();
      const cdp=await context.newCDPSession(p);
      const box=await canvas.boundingBox();
      const x=box.x+box.width/2,y=box.y+Math.min(box.height/2,120);
      if(mobile){
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:x-18,y},{id:2,x:x+18,y}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x-46,y},{id:2,x:x+46,y}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }else {
        await p.mouse.move(x,y);await p.mouse.wheel(0,-150);
      }
      await p.waitForFunction(pos=>entrolabExplorer.inspect().milkyWay.free.position.some((value,i)=>value!==pos[i]),before.position);
      await p.locator('#mwStop').click();
      assert.deepEqual(harness.errors,[]);
    }finally{await context.close();}
  });
}

for(const native of [true,false]){
  test(`Three-scene history and state survive ${native?'native fullscreen':'the viewport fallback'}`,{timeout:60000},async()=>{
    const {p,context}=await harness.lab({viewport:native?{width:1440,height:900}:{width:390,height:640}});
    let requests=0;p.on('request',req=>{if(manifest.test(req.url()))requests++;});
    try{
      if(!native)await p.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
      await chooseLab(p,'explorer');await p.locator('#exSolarMode').click();await p.locator('#sol3d').click();
      await p.locator('#solTarget').selectOption('saturn');
      await p.locator('#solDate').fill('2026-03-05');await p.locator('#solDate').dispatchEvent('change');
      const solar=(await get(p)).solar;
      await p.locator('#solExpand').click();
      const fullscreen=(prefix)=>p.waitForFunction(({id,native})=>
        document.getElementById(id)?.closest('dialog')?.open&&
        Boolean(document.fullscreenElement?.contains(document.getElementById(id)))===native,{id:prefix+'Canvas',native});
      const dispatch=async(prefix,action)=>{
        await p.locator('#'+prefix+'Tools > summary').click();
        await p.locator('#'+prefix+'Scale'+action).click();
      };
      await fullscreen('sol');await dispatch('sol','Go');await mode(p,'neighborhood');await fullscreen('sn');
      const stellar=(await get(p)).neighborhood.camera;
      await dispatch('sn','Outer');await mode(p,'milkyWay');await fullscreen('mw');await ready(p);
      const galaxy=await get(p);
      assert.equal(galaxy.scale.previous,'neighborhood');
      assert.ok(Math.abs(galaxy.milkyWay.camera.focus[0]+8.178)<.001);
      assert.equal(galaxy.milkyWay.camera.focus[2],.0208);
      assert.equal(galaxy.neighborhood.scheduled,false);
      assert.match(await p.locator('.ex-immersive-arrival').textContent(),/Milchstraße/);
      await dispatch('mw','Back');await mode(p,'neighborhood');await fullscreen('sn');
      assert.deepEqual((await get(p)).neighborhood.camera,stellar);
      assert.equal((await get(p)).scale.previous,'solar');
      assert.equal((await get(p)).milkyWay.scheduled,false);
      assert.equal((await get(p)).milkyWay.canvasBytes,4);
      await dispatch('sn','Back');await mode(p,'solar');await fullscreen('sol');
      assert.equal((await get(p)).solar.day,solar.day);
      assert.equal((await get(p)).solar.selected,'saturn');
      await dispatch('sol','Go');await mode(p,'neighborhood');await fullscreen('sn');
      await dispatch('sn','Outer');await mode(p,'milkyWay');await fullscreen('mw');
      assert.equal(requests,1);
      await p.locator('#mwExit').click();await p.waitForFunction(()=>document.activeElement?.id==='mwExpand');
      const bounds=await p.locator('#mwExpand').boundingBox();
      assert.ok(bounds.y>=-1&&bounds.y+bounds.height<=await p.evaluate(()=>innerHeight)+1);
    }finally{await context.close();}
  });
}

test('Milky Way loading can be cancelled in fullscreen, and module and catalogue errors retry',{timeout:55000},async()=>{
  const {p,context}=await harness.lab();
  let resolveStarted,release;
  const started=new Promise(resolve=>{resolveStarted=resolve;});
  const hold=new Promise(resolve=>{release=resolve;});
  let modules=0,manifests=0;
  try{
    await p.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
    await p.route(/\/explorer\/milky-way-view\.mjs(?:\?.*)?$/,route=>
      ++modules===1?route.fulfill({status:503,body:'Unavailable'}):route.continue());
    await p.route(manifest,async route=>{
      manifests++;
      if(manifests===1){resolveStarted();await hold;await route.abort().catch(()=>{});}
      else if(manifests===2)await route.fulfill({status:200,body:'tampered'});
      else await route.continue();
    });
    await chooseLab(p,'explorer');await p.locator('#exNeighborhoodMode').click();
    await p.locator('#snScaleOuter').click();
    await p.waitForFunction(()=>document.querySelector('#snScaleStatus')?.textContent.includes('Seite neu'));
    await p.locator('#snExpand').click();await p.locator('#snTools > summary').click();
    await p.locator('#snScaleOuter').click();await started;
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!entrolabExplorer.inspect().scale.loading);
    release();
    assert.equal((await get(p)).mode,'neighborhood');
    await p.locator('#snScaleOuter').click();
    await p.waitForFunction(()=>document.querySelector('#snScaleStatus')?.textContent.includes('Versuche es erneut'));
    assert.equal((await get(p)).mode,'neighborhood');
    await p.locator('#snScaleOuter').click();await mode(p,'milkyWay');await ready(p);
    assert.equal(modules,2);assert.equal(manifests,3);
  }finally{release();await context.close();}
});

test('Narrow solar canvases reduce enlarged symbols while retaining the two-pixel minimum',{timeout:30000},async()=>{
  for(const viewport of [{width:1440,height:900},{width:390,height:640}]){
    const {p,context}=await harness.lab({viewport});
    try{
      await chooseLab(p,'explorer');await p.locator('#exSolarMode').click();await p.locator('#sol3d').click();
      await p.locator('#solCanvas').scrollIntoViewIfNeeded();
      await p.waitForFunction(()=>entrolabExplorer.inspect().solar.markers.some(marker=>marker.id==='sun'));
      const {markers}= (await get(p)).solar;
      const symbol=markers.find(marker=>marker.id==='sun').radius;
      if(viewport.width===1440)assert.equal(symbol,bodies[0].size);
      else assert.ok(symbol<bodies[0].size&&symbol>=.8*bodies[0].size);
      assert.ok(markers.every(marker=>marker.radius>=2));
      await p.locator('#solSymbols').uncheck();
      await p.locator('#solCanvas').scrollIntoViewIfNeeded();
      await p.waitForFunction(()=>entrolabExplorer.inspect().solar.markers.some(marker=>marker.id==='sun'&&marker.radius<1));
    }finally{await context.close();}
  }
});
