import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {browserHarness} from './v08-browser-harness.mjs';
import {chooseLab} from './browser-lab-navigation.mjs';

let harness;
before(async()=>{harness=await browserHarness();});
after(async()=>{await harness?.close();});

async function open(page,key){
  const solar=key==='solar';
  await page.locator(solar?'#exSolarMode':'#exNeighborhoodMode').click();
  if(solar)await page.locator('#sol3d').click();
  const canvas=page.locator(solar?'#solCanvas':'#snCanvas');
  await canvas.scrollIntoViewIfNeeded();
  await page.waitForFunction(key=>{
    const view=entrolabExplorer.inspect()[key];
    return view.active&&view.draws>0&&!view.scheduled&&(key==='solar'||view.status==='ready');
  },key);
  return canvas;
}

const state=(page,key)=>page.evaluate(key=>entrolabExplorer.inspect()[key],key);
const settle=(page,key)=>page.waitForFunction(key=>!entrolabExplorer.inspect()[key].scheduled,key);
const point=({x,y,width,height},dx=0,dy=0)=>({x:x+width/2+dx,y:y+height/2+dy});
const snapshot=(view,key)=>key==='solar'?view.space:view.camera;

async function selectTarget(page,key){
  if(key==='solar')await page.locator('#solTarget').selectOption('saturn');
  else{
    const search=page.locator('#snSearch');
    await search.fill('Lalande 21185');
    await search.press('Enter');
    await page.waitForFunction(()=>entrolabExplorer.inspect().neighborhood.detailState==='ready');
  }
}

for(const width of [1440,390,320])test(`A2 navigation commands, pose continuity and layout at ${width}px in DE and EN`,{timeout:90000},async()=>{
  const mobile=width<500;
  const {p,context}=await harness.lab({viewport:{width,height:mobile?860:1050},isMobile:mobile,hasTouch:mobile});
  const evidence=[];
  try{
    await chooseLab(p,'explorer',mobile?'tap':undefined);
    for(const [key,prefix,goId,homeId] of [['solar','sol','solJump','solFit'],['neighborhood','sn','snCenter','snHome']]){
      const canvas=await open(p,key);
      const nav=p.locator('#'+prefix+'Navigation');
      const control=name=>p.locator('#'+prefix+name);
      for(const lang of ['de','en']){
        await p.locator('[data-language='+lang+']').click();
        await p.locator('#'+homeId).click();
        await canvas.scrollIntoViewIfNeeded();
        await settle(p,key);
        const home=await state(p,key);
        if(key==='solar'){
          await p.locator('#solTarget').selectOption('jupiter');
          await p.locator('#solFollow').click();
          await canvas.scrollIntoViewIfNeeded();
          await settle(p,key);
          const following=await state(p,key);
          await selectTarget(p,key);
          await settle(p,key);
          const selectedWhileFollowing=await state(p,key);
          assert.deepEqual(selectedWhileFollowing.space,following.space);
          assert.equal(selectedWhileFollowing.follow,false);
          await p.locator('#'+homeId).click();
        }
        await selectTarget(p,key);
        const selected=await state(p,key);
        if(key==='solar')assert.equal(selected.selected,'saturn');
        else assert.match(await p.locator('#snInspector .ex-selected').textContent(),/Lalande 21185/);
        assert.deepEqual(snapshot(selected,key),snapshot(home,key));
        assert.equal(await control('Orbit').getAttribute('aria-pressed'),'true');
        assert.equal(await control('Free').textContent(),lang==='de'?'Freiflug':'Free flight');
        assert.equal(await p.locator('#'+goId).textContent(),lang==='de'?'Zum Objekt':'Go to object');
        await p.locator('#'+goId).click();
        await canvas.scrollIntoViewIfNeeded();
        await settle(p,key);
        const atTarget=await state(p,key);
        assert.notDeepEqual(snapshot(atTarget,key),snapshot(home,key));
        const marker=view=>key==='solar'?view.markers.find(m=>m.id===selected.selected):
          view.selectedMarker;
        const before=marker(atTarget);
        assert.ok(before);
        await control('Free').click();
        await canvas.scrollIntoViewIfNeeded();
        await settle(p,key);
        const flying=await state(p,key);
        const after=marker(flying);
        assert.ok(after&&Math.hypot(before.x-after.x,before.y-after.y)<=.5);
        assert.equal(await control('Free').getAttribute('aria-pressed'),'true');
        assert.equal(await control('Orbit').getAttribute('aria-pressed'),'false');
        const settings=control('FreeControls').locator('details');
        if(!await settings.evaluate(el=>el.open))await settings.locator('summary').click();
        const speed=control('FreeSpeed');
        const level=+(await speed.inputValue());
        await control('Faster').click();
        assert.equal(+(await speed.inputValue()),Math.min(8,level+.25));
        await control('Slower').click();
        assert.equal(+(await speed.inputValue()),level);
        assert.match(await control('FreeSpeedText').textContent(),lang==='de'?/pro realer Sekunde/:/per real second/);
        assert.match(await control('CameraDistance').textContent(),lang==='de'?/^Kameraabstand · ≈/:/^Camera distance · ≈/);
        const {scrollWidth,clientWidth}=await nav.evaluate(el=>({scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}));
        assert.ok(scrollWidth<=clientWidth+1);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        await nav.screenshot({path:join(harness.output,`navigation-${key}-${lang}-${width}.png`)});
        await control('FreeControls').screenshot({path:join(harness.output,`navigation-flight-${key}-${lang}-${width}.png`)});

        if(!mobile){
          await canvas.focus();
          await p.keyboard.down('w');
          try{
            await p.waitForFunction(({key,start})=>entrolabExplorer.inspect()[key].free.position.some((value,i)=>value!==start[i]),{key,start:flying.free.position});
            await p.keyboard.press('Escape');
            const stopped=(await state(p,key)).free.position;
            await p.evaluate(()=>document.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',repeat:true,bubbles:true})));
            await settle(p,key);
            assert.deepEqual((await state(p,key)).free.position,stopped);
          }finally{await p.keyboard.up('w');}
        }
        const preOrbit=await state(p,key);
        await control('Orbit').click();
        await canvas.scrollIntoViewIfNeeded();
        await settle(p,key);
        const orbit=await state(p,key);
        assert.equal(orbit.free,null);
        assert.equal(snapshot(orbit,key).yaw,preOrbit.free.yaw);
        await control('Back').click();
        assert.deepEqual((await state(p,key)).free.position,preOrbit.free.position);
        assert.equal(await control('Back').isDisabled(),true);
        assert.equal((await state(p,key)).selected,selected.selected);
        if(key==='solar')assert.equal((await state(p,key)).day,home.day);
        await control('Orbit').click();

        const result=await nav.evaluate((el,prefix)=>{
          const map=document.getElementById(prefix+'Canvas');
          const actions=el.querySelector('.ex-camera-actions').getBoundingClientRect();
          return {actionsHeight:actions.height,offsetToCanvas:map.getBoundingClientRect().top-actions.bottom};
        },prefix);
        evidence.push({key,lang,width,...result});
      }
    }
    await writeFile(join(harness.output,`navigation-layout-${width}.json`),JSON.stringify(evidence,null,2));
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

test('native touch holds, aims and cancels in both scenes, plus focus and view loss', {timeout:90000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:390,height:900},isMobile:true,hasTouch:true});
  try{
    const cdp=await context.newCDPSession(p);
    const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await chooseLab(p,'explorer','tap');
    for(const [key,prefix] of [['solar','sol'],['neighborhood','sn']]){
      const canvas=await open(p,key);
      await p.locator('#'+prefix+'Free').tap();
      const direction=p.locator('#'+prefix+'FreeControls [data-free-direction=KeyW]');
      const stop=p.locator('#'+prefix+'Stop');
      await p.locator('#'+prefix+'FreeControls summary').tap();
      await direction.scrollIntoViewIfNeeded();
      const thumb={id:1,...point(await direction.boundingBox())};
      const eye={id:2,...point(await canvas.boundingBox())};
      assert(eye.y>0&&eye.y<900&&thumb.y<900);
      const initial=(await state(p,key)).free;
      assert.ok(initial, key+' Free mode activated');
      const movedFrom=start=>p.waitForFunction(({key,start})=>entrolabExplorer.inspect()[key].free.position.some((value,i)=>value!==start[i]),{key,start});
      await touch('touchStart',[thumb]);
      await movedFrom(initial.position);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,eye]});
      await touch('touchMove',[thumb,{...eye,x:eye.x+29,y:eye.y-14}]);
      const looked=(await state(p,key)).free;
      assert.notEqual(looked.yaw,initial.yaw);
      await movedFrom(looked.position);
      await touch('touchCancel');
      await settle(p,key);
      let frozen=(await state(p,key)).free.position;
      await p.waitForTimeout(100);
      assert.deepEqual((await state(p,key)).free.position,frozen);
      await touch('touchStart',[thumb]);
      await movedFrom(frozen);
      await stop.evaluate(button=>button.click());
      frozen=(await state(p,key)).free.position;
      await touch('touchEnd');
      await settle(p,key);
      assert.deepEqual((await state(p,key)).free.position,frozen);
      await touch('touchStart',[thumb]);
      await movedFrom(frozen);
      await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
      frozen=(await state(p,key)).free.position;
      await touch('touchEnd');
      await settle(p,key);
      assert.deepEqual((await state(p,key)).free.position,frozen);
      await touch('touchStart',[thumb]);
      await movedFrom(frozen);
      await p.locator('#exSkyMode').evaluate(button=>button.click());
      await touch('touchEnd');
      await p.waitForFunction(key=>!entrolabExplorer.inspect()[key].active,key);
      frozen=(await state(p,key)).free.position;
      await open(p,key);
      assert.deepEqual((await state(p,key)).free.position,frozen);
    }
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

test('solar camera commands keep live model time, selection, comparison and browser history separate', {timeout:30000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:1440,height:1050},reducedMotion:'no-preference'});
  try{
    await chooseLab(p,'explorer');
    const canvas=await open(p,'solar');
    await p.locator('#solReference').selectOption('earth');
    await selectTarget(p,'solar');
    await p.locator('#solPlay').click();
    await canvas.scrollIntoViewIfNeeded();
    const model=await state(p,'solar');
    assert.equal(model.playing,true);
    const history=await p.evaluate(()=>({length:window.history.length,path:location.href}));
    for(const id of ['solJump','solFree','solStop','solFit','solBack','solOrbit']){
      await p.locator('#'+id).click();
      const current=await state(p,'solar');
      assert.equal(current.playing,true,id);
      assert.equal(current.selected,'saturn',id);
      assert.equal(current.reference,'earth',id);
      assert(current.day>=model.day,id);
    }
    await p.waitForFunction(day=>entrolabExplorer.inspect().solar.day>day,model.day);
    assert.deepEqual(await p.evaluate(()=>({length:window.history.length,path:location.href})),history);
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

test('free flight reveals an offscreen keyboard target with bounded scroll at 390 × 640', {timeout:60000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:390,height:640},isMobile:true,hasTouch:true});
  try{
    await chooseLab(p,'explorer','tap');
    for(const [scene,prefix] of [['solar','sol'],['neighborhood','sn']]){
      await open(p,scene);
      const canvas=p.locator('#'+prefix+'Canvas');
      const free=p.locator('#'+prefix+'Free');
      const home=p.locator(scene==='solar'?'#solFit':'#snHome');
      for(const lang of ['de','en']){
        await p.locator('[data-language='+lang+']').click();
        await free.evaluate(button=>{
          button.focus({preventScroll:true});
          window.scrollBy(0,button.getBoundingClientRect().bottom-(innerHeight-4));
        });
        const before=await canvas.evaluate(el=>({top:el.getBoundingClientRect().top,y:scrollY,height:innerHeight}));
        assert(before.top>=before.height,'begin with the canvas below the viewport');
        await p.keyboard.press('Enter');
        assert.equal(await canvas.evaluate(el=>document.activeElement===el),true);
        const after=await canvas.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          return {visible:Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top),y:scrollY};
        });
        assert(after.visible>=120,'expose enough map to start using it');
        assert(after.y-before.y<=before.top-before.height+140,'reveal only the needed part of the map');
        const freePose=(await state(p,scene)).free;
        await p.keyboard.down('w');
        try{
          await p.waitForFunction(({scene,start})=>{
            return entrolabExplorer.inspect()[scene].free.position.some((value,i)=>value!==start[i]);
          },{scene,start:freePose.position},{timeout:2000});
          await p.keyboard.press('Escape');
          assert.equal(await home.evaluate(el=>document.activeElement===el),true);
          const frozen=(await state(p,scene)).free.position;
          // Restore canvas focus while the W key is still held. Its repeat must not resume flight.
          await canvas.focus();
          await p.keyboard.down('w');
          await p.waitForTimeout(100);
          assert.deepEqual((await state(p,scene)).free.position,frozen);
        }finally{await p.keyboard.up('w');}

        // Check a separate case with the map already entirely visible.
        await canvas.scrollIntoViewIfNeeded();
        await free.evaluate(button=>button.focus({preventScroll:true}));
        const mapTop=()=>canvas.evaluate(el=>el.getBoundingClientRect().top);
        const top=await mapTop();
        await p.keyboard.press('Space');
        assert.equal((await state(p,scene)).free,null);
        assert(Math.abs(await mapTop()-top)<=1,'a visible camera stays in place through native scroll anchoring');
      }
    }
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

test('modified browser keys and wheel stay outside the 3D camera controls in both modes', {timeout:60000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:1440,height:1050}});
  try{
    await chooseLab(p,'explorer');
    for(const [scene,prefix] of [['solar','sol'],['neighborhood','sn']]){
      const canvas=await open(p,scene);
      for(const mode of ['orbit','free']){
        if(mode==='free')await p.locator('#'+prefix+'Free').click();
        await canvas.focus();
        if(mode==='free'){
          const start=(await state(p,scene)).free.position;
          await p.keyboard.down('w');
          try{
            await p.waitForFunction(({scene,start})=>{
              return entrolabExplorer.inspect()[scene].free.position.some((value,i)=>value!==start[i]);
            },{scene,start});
          }finally{await p.keyboard.up('w');}
        }else await p.keyboard.press('ArrowRight');
        await settle(p,scene);
        const before=await state(p,scene);
        await p.evaluate(id=>{
          window.cameraKeyEvents=[];
          document.addEventListener('keydown',event=>{
            if(event.target.id!==id||(!event.altKey&&!event.ctrlKey&&!event.metaKey))return;
            if(['Alt','Control','Meta'].includes(event.key))return;
            window.cameraKeyEvents.push({key:event.key,handled:event.defaultPrevented});
            // Keep the harness on the page after observing whether the camera handled the browser shortcut.
            event.preventDefault();
          },{signal:(window.cameraKeyAudit=new AbortController()).signal});
        },prefix+'Canvas');
        try{
          for(const shortcut of ['Alt+ArrowLeft','Control+Home','Meta+ArrowUp','Control+Equal']){
            await p.keyboard.press(shortcut);
          }
          assert.deepEqual(await p.evaluate(()=>window.cameraKeyEvents),[
            {key:'ArrowLeft',handled:false},{key:'Home',handled:false},
            {key:'ArrowUp',handled:false},{key:'=',handled:false},
          ]);
        }finally{await p.evaluate(()=>window.cameraKeyAudit.abort());}
        assert.equal(await canvas.evaluate(el=>el.dispatchEvent(new WheelEvent('wheel',{
          deltaY:-120,ctrlKey:true,bubbles:true,cancelable:true,
        }))),true);
        await settle(p,scene);
        const after=await state(p,scene);
        assert.deepEqual(after.free,before.free);
        assert.deepEqual(snapshot(after,scene),snapshot(before,scene));
      }
    }
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

test('centering in Galactic motion preserves zoom while pilot Go to object approaches its target',async()=>{
  const {p,context}=await harness.lab({viewport:{width:1440,height:1050}});
  try{
    await chooseLab(p,'explorer');
    const canvas=await open(p,'solar');
    await p.locator('#solGalactic').click();
    await selectTarget(p,'solar');
    await p.locator('#solZoom').fill('0.4');
    const before=await state(p,'solar');
    await p.locator('#solCenter').click();
    const centered=await state(p,'solar');
    assert.equal(centered.space.zoom,before.space.zoom);
    assert.notDeepEqual(centered.space.focus,before.space.focus);
    assert.equal(centered.day,before.day);

    await p.locator('#solHelio').click();
    await selectTarget(p,'solar');
    await canvas.scrollIntoViewIfNeeded();
    const pilot=await state(p,'solar');
    await p.locator('#solJump').click();
    const approached=await state(p,'solar');
    assert(approached.space.zoom>pilot.space.zoom);
    assert.equal(approached.day,pilot.day);
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

const pilotScenes=[['solar','sol','solFit'],['neighborhood','sn','snHome']];
const cameraState=(view,key)=>({orbit:snapshot(view,key),free:view.free&&{
  position:view.free.position,depth:view.free.depth,yaw:view.free.yaw,pitch:view.free.pitch},
  distance:view.orbitDistance,selected:view.selected,day:view.day,playing:view.playing,follow:view.follow});

for(const [width,height] of [[320,700],[390,640],[1440,900]])test(
  `A3 immersive fallback preserves both cameras at ${width} × ${height} in DE and EN`,{timeout:90000},async()=>{
    const mobile=width<500;
    const {p,context}=await harness.lab({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    try{
      await p.evaluate(()=>Object.defineProperty(HTMLElement.prototype,'requestFullscreen',{configurable:true,value:()=>Promise.reject(new DOMException('Denied','NotAllowedError'))}));
      await chooseLab(p,'explorer',mobile?'tap':undefined);
      for(const [key,prefix,home] of pilotScenes){
        const canvas=await open(p,key);
        const control=name=>p.locator('#'+prefix+name);
        const stage=control('Pilot');
        for(const lang of ['de','en']){
          await p.locator('[data-language='+lang+']').click();
          await selectTarget(p,key);
          await settle(p,key);
          if(lang==='en')await control('Free').press('Enter');
          const original=cameraState(await state(p,key),key);
          await control('Expand').press('Enter');
          await control('Exit').waitFor();
          await p.waitForFunction(()=>document.querySelector('.ex-immersive-dialog[open]')&&document.fullscreenElement===null);
          assert.equal(await control('Exit').getAttribute('id'),await p.evaluate(()=>document.activeElement.id));
          assert.equal(await control('Exit').textContent(),lang==='de'?'Beenden':'Exit');
          assert.equal(await control('Back').isVisible(),false);
          assert.deepEqual(cameraState(await state(p,key),key),original);
          const box=await canvas.boundingBox();
          assert.ok(box.width>=width-2&&box.height>=height*.75);
          const distance=await control('CameraDistance').boundingBox();
          assert(distance.y>=box.y+box.height*.75,'distance belongs at the bottom of the map');
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
          await stage.screenshot({path:join(harness.output,`a3-immersive-${key}-${lang}-${width}.png`)});
          await control('Tools').locator(':scope > summary').press('Enter');
          await p.locator('#'+home).waitFor();
          assert.equal(await control('Drawer').locator(key==='solar'?'#solTarget':'#snSearch').isVisible(),true);
          if(lang==='en'){
            await control('FreeControls').locator('summary').waitFor();
            if(!await control('FreeControls').locator('details').evaluate(el=>el.open))
              await control('FreeControls').locator('summary').press('Enter');
            const left=control('FreeControls').locator('[data-free-direction=KeyA]');
            const {height:tapHeight,width:tapWidth}=await left.boundingBox();
            assert.ok(tapHeight>=44&&tapWidth<width/2);
            const exit=await control('Exit').boundingBox();
            const drawer=await control('Drawer').boundingBox();
            assert(drawer.y>=exit.y+exit.height,'the tools never cover the exit');
            await stage.screenshot({path:join(harness.output,`a3-controls-${key}-${width}.png`)});
          }
          if(mobile){
            await p.setViewportSize({width:height,height:width});
            await p.waitForFunction(w=>document.querySelector('.ex-pilot[data-immersive]').clientWidth>=w-2,height);
            const landscape=await canvas.boundingBox();
            assert.ok(landscape.width>=height-2&&landscape.height>=width*.70);
            assert.deepEqual(cameraState(await state(p,key),key),original);
            await stage.screenshot({path:join(harness.output,`a3-landscape-${key}-${lang}-${width}.png`)});
            await p.setViewportSize({width,height});
          }
          if(lang==='de')await canvas.press('Escape');
          else await control('Exit').press('Enter');
          assert.equal(await stage.getAttribute('data-immersive'),null);
          assert.equal(await p.evaluate(()=>document.querySelector('.ex-immersive-dialog[open]')),null);
          assert.equal(await control('Expand').evaluate(button=>document.activeElement===button),true);
          assert.deepEqual(cameraState(await state(p,key),key),original);
          if(lang==='en')await control('Orbit').press('Enter');
        }
      }
      assert.deepEqual(harness.errors,[]);
    }finally{await context.close();}
  });

test('A3 native Chromium fullscreen exit and Solar playback retain their state',{timeout:45000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  try{
    await chooseLab(p,'explorer');
    for(const [key,prefix] of pilotScenes){
      const canvas=await open(p,key);
      const before=await state(p,key);
      await p.locator('#'+prefix+'Expand').click();
      await p.waitForFunction(id=>document.fullscreenElement?.contains(document.getElementById(id)),prefix+'Pilot');
      assert.deepEqual(cameraState(await state(p,key),key),cameraState(before,key));
      await p.evaluate(()=>document.exitFullscreen());
      await p.waitForFunction(()=>!document.querySelector('.ex-immersive-dialog[open]'));
      assert.deepEqual(cameraState(await state(p,key),key),cameraState(before,key));
      if(key==='solar'){
        await p.locator('#solFollow').click();
        await p.locator('#solPlay').click();
        await canvas.scrollIntoViewIfNeeded();
        await p.locator('#solExpand').click();
        const entered=await state(p,key);
        assert.equal(entered.playing,true);
        assert.equal(entered.follow,true);
        await p.locator('#solExit').click();
        const exited=await state(p,key);
        assert.equal(exited.playing,true);
        assert.equal(exited.follow,true);
        assert(exited.day>=entered.day);
        await p.locator('#solExpand').click();
        await p.locator('#solTools > summary').press('Enter');
        await p.locator('#solStop').press('Enter');
        const stopped=await state(p,key);
        assert.equal(stopped.follow,false);
        assert.equal(stopped.playing,true);
        await p.locator('#solExit').click();
        await p.locator('#solPlay').click();
      }
    }
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

test('A3 emulated mobile pinch is an orbit zoom or bounded flight, with clean transitions',{timeout:60000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:390,height:640},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  try{
    const cdp=await context.newCDPSession(p);
    const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await p.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
    await chooseLab(p,'explorer','tap');
    for(const [key,prefix] of pilotScenes){
      const canvas=await open(p,key);
      await selectTarget(p,key);
      await p.locator('#'+prefix+'Expand').tap();
      const bounds=await canvas.boundingBox();
      const a={id:1,...point(bounds,-30,-24)},b={id:2,...point(bounds,30,-24)};
      const wide={...b,x:b.x+42},narrow={...b,x:b.x-22};
      const pressed=mode=>p.locator('#'+prefix+mode).press('Enter');
      const orbit=await state(p,key);
      await touch('touchStart',[a,b]);
      assert.deepEqual(snapshot(await state(p,key),key),snapshot(orbit,key),'two fingers down');
      await touch('touchMove',[a,wide]);
      assert(snapshot(await state(p,key),key).zoom>snapshot(orbit,key).zoom);
      await touch('touchEnd');
      assert.equal((await state(p,key)).selected,orbit.selected);
      await pressed('Free');
      const initial=(await state(p,key)).free;
      assert.ok(initial, key+' Free mode activated');
      await touch('touchStart',[a]);
      await touch('touchStart',[a,b]);
      assert.deepEqual((await state(p,key)).free.position,initial.position);
      await touch('touchMove',[{...a,y:a.y+12},{...b,y:b.y+12}]);
      await settle(p,key);
      assert.deepEqual((await state(p,key)).free.position,initial.position,'moving both fingers together is not a pinch');
      await touch('touchMove',[a,wide]);
      await p.waitForFunction(({key,pos})=>entrolabExplorer.inspect()[key].free.position.some((value,i)=>value!==pos[i]),{key,pos:initial.position},{timeout:2000});
      const forward=(await state(p,key)).free;
      const displacement=forward.position.map((v,i)=>v-initial.position[i]);
      const toward=[-Math.cos(initial.yaw)*Math.cos(initial.pitch),-Math.sin(initial.yaw)*Math.cos(initial.pitch),-Math.sin(initial.pitch)];
      assert(displacement.reduce((sum,v,i)=>sum+v*toward[i],0)>0,'moves along view direction');
      assert(Math.hypot(...displacement)<initial.depth*.10,'one event is bounded');
      assert.deepEqual([forward.yaw,forward.pitch,forward.depth],[initial.yaw,initial.pitch,initial.depth]);
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
      await touch('touchMove',[a,narrow]);
      await p.waitForFunction(({key,pos})=>entrolabExplorer.inspect()[key].free.position.some((value,i)=>value!==pos[i]),{key,pos:forward.position},{timeout:2000});
      const back=(await state(p,key)).free;
      assert(back.position.reduce((sum,v,i)=>sum+(v-forward.position[i])*toward[i],0)<0,'pinching in moves backwards');
      await touch('touchEnd',[narrow]);
      assert.deepEqual((await state(p,key)).free.position,back.position);
      await touch('touchMove',[{...a,x:a.x-24}]);
      await p.waitForFunction(({key,yaw})=>entrolabExplorer.inspect()[key].free.yaw!==yaw,{key,yaw:back.yaw},{timeout:2000});
      const turned=(await state(p,key)).free;
      assert.notEqual(turned.yaw,back.yaw);
      assert(Math.abs(turned.yaw-back.yaw)<24*.007,'fine touch gain');
      assert.deepEqual(turned.position,back.position);
      await touch('touchCancel');
      await settle(p,key);
      assert.deepEqual((await state(p,key)).free.position,turned.position);
      await touch('touchStart',[a,b]);
      await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
      await touch('touchMove',[a,wide]);
      await touch('touchEnd');
      const stopped=await state(p,key);
      assert.deepEqual(stopped.free.position,turned.position);
      assert.equal(stopped.selected,orbit.selected);
      await p.locator('#'+prefix+'Exit').press('Enter');
      await pressed('Orbit');
    }
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

// Hold callbacks, but keep dispatching Chromium's real pointer events.
async function holdDraws(page){
  await page.evaluate(()=>{
    const request=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
    const pending=new Map();
    let next=0;
    window.requestAnimationFrame=callback=>{pending.set(--next,callback);return next;};
    window.cancelAnimationFrame=id=>{
      if(id<0)pending.delete(id);
      else cancel.call(window,id);
    };
    window.releasePinchTestDraws=()=>{
      window.requestAnimationFrame=request;
      window.cancelAnimationFrame=cancel;
      delete window.releasePinchTestDraws;
      for(const callback of pending.values())request.call(window,callback);
    };
  });
  return ()=>page.evaluate(()=>window.releasePinchTestDraws());
}

for(const presentation of ['inline','immersive fallback','native fullscreen']){
  for(const [key,prefix] of pilotScenes)test(
    `A3 pending pinch in ${key}: ${presentation} applies on release and discards on abort`,{timeout:45000},async()=>{
      const {p,context}=await harness.lab({viewport:{width:390,height:640},deviceScaleFactor:2,isMobile:true,hasTouch:true});
      try{
        const cdp=await context.newCDPSession(p);
        const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
        await chooseLab(p,'explorer','tap');
        const canvas=await open(p,key);
        const control=name=>p.locator('#'+prefix+name);
        const immersive=presentation!=='inline';
        if(immersive){
          if(presentation==='immersive fallback')
            await p.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
          await control('Expand').tap();
        await p.waitForFunction(({id,native})=>document.fullscreenElement?.contains(document.getElementById(id))||(!native&&
            !document.fullscreenElement&&document.getElementById(id).hasAttribute('data-immersive')),
          {id:prefix+'Pilot',native:presentation==='native fullscreen'});
          await control('Tools').locator(':scope > summary').press('Enter');
        }
        await control('Free').press('Enter');
        await canvas.scrollIntoViewIfNeeded();
        await settle(p,key);

        const box=await canvas.boundingBox();
        const a={id:1,...point(box,-120,box.height/2-80)},b={id:2,...point(box,120,box.height/2-80)};
        const wide={...b,x:b.x+12},narrow={...b,x:b.x-12};
        const pose=async()=>(await state(p,key)).free;
        const selected=(await state(p,key)).selected;
        const still=()=>canvas.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const pinch=async end=>{
          await touch('touchStart',[a]);
          await touch('touchStart',[a,b]);
          await touch('touchMove',[a,end]);
        };

        for(const [end,releaseBeforeDraw] of [[wide,true],[narrow,true],[wide,false],[narrow,false]]){
          const start=await pose(),draws=(await state(p,key)).draws;
          const resume=await holdDraws(p);
          const keepOneFinger=releaseBeforeDraw&&end===wide;
          let atRelease;
          try{
            await pinch(end);
            const pending=await state(p,key);
            assert.equal(pending.draws,draws,'pointermove arrived before paint');
            assert.equal(pending.scheduled,true,'the pinch scheduled a paint');
            assert.deepEqual(pending.free,start,'the step is still pending');
            if(releaseBeforeDraw){
              await touch('touchEnd',keepOneFinger?[end]:[]);
              atRelease=await pose();
              assert.equal((await state(p,key)).draws,draws,'pointerup arrived before paint');
            }
          }finally{await resume();}
          await settle(p,key);
          const moved=await pose();
          // These spans keep the step below even the initial credit, regardless of frame time.
          const step=start.depth*.55*Math.log((end.x-a.x)/(b.x-a.x));
          const toward=[-Math.cos(start.yaw)*Math.cos(start.pitch),-Math.sin(start.yaw)*Math.cos(start.pitch),-Math.sin(start.pitch)];
          const expected=start.position.map((value,i)=>value+toward[i]*step);
          assert(moved.position.every((value,i)=>Math.abs(value-expected[i])<1e-10),
            `one ${end===wide?'forward':'backward'} step, release ${releaseBeforeDraw?'before':'after'} draw`);
          assert.deepEqual([moved.yaw,moved.pitch,moved.depth],[start.yaw,start.pitch,start.depth]);
          if(releaseBeforeDraw)assert.deepEqual(atRelease,moved,'the draw does not reapply the step');
          if(keepOneFinger){
            await touch('touchMove',[{...a,x:a.x-24}]);
            await p.waitForFunction(({key,yaw})=>entrolabExplorer.inspect()[key].free.yaw!==yaw,{key,yaw:moved.yaw},{timeout:2000});
            const turned=await pose();
            assert.deepEqual(turned.position,moved.position);
          }
          if(!releaseBeforeDraw||keepOneFinger)await touch('touchEnd');
          await settle(p,key);
          const stopped=await pose(),stoppedDraws=(await state(p,key)).draws;
          await still();
          assert.deepEqual(stopped.position,moved.position);
          assert.deepEqual(await pose(),stopped,'no motion continues after release');
          assert.equal((await state(p,key)).draws,stoppedDraws,'no draw loop remains');
          assert.equal((await state(p,key)).selected,selected);
        }

        for(const abort of ['pointercancel','blur','stop','orbit']){
          const start=await pose(),draws=(await state(p,key)).draws;
          const resume=await holdDraws(p);
          try{
            await pinch(wide);
            assert.equal((await state(p,key)).scheduled,true);
            if(abort==='pointercancel')await touch('touchCancel');
            else if(abort==='blur')await canvas.evaluate(el=>el.blur());
            else await control(abort==='stop'?'Stop':'Orbit').evaluate(el=>el.click());
            if(abort!=='pointercancel')await touch('touchEnd');
            assert.equal((await state(p,key)).draws,draws);
            if(abort==='orbit'){
              assert.equal(await pose(),null);
              await control('Back').evaluate(el=>el.click());
            }
            assert.deepEqual(await pose(),start,`${abort} discards the unapplied step`);
          }finally{await resume();}
          await settle(p,key);
          assert.deepEqual(await pose(),start,`${abort} left no motion for the next draw`);
          assert.equal((await state(p,key)).selected,selected);
        }

        await control('Orbit').press('Enter');
        const orbit=await state(p,key);
        await touch('touchStart',[a,b]);
        await touch('touchMove',[a,wide]);
        await touch('touchEnd');
        await settle(p,key);
        const zoomed=await state(p,key);
        assert(snapshot(zoomed,key).zoom>snapshot(orbit,key).zoom,'Orbit still zooms');
        assert.equal(zoomed.free,null);
        assert.equal(zoomed.selected,selected);
        assert.deepEqual(harness.errors,[]);
      }finally{await context.close();}
    });
}

for(const immersive of [false,true])for(const [key,prefix] of pilotScenes)test(`A3.1 touch reversal and wheel flight in ${key} ${immersive?'immersive':'inline'} in DE and EN`,{timeout:90000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:390,height:700},isMobile:true,hasTouch:true});
  try{
    await chooseLab(p,'explorer','tap');
    await p.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
    const cdp=await context.newCDPSession(p);
    for(const lang of ['de','en']){
      await p.locator('[data-language='+lang+']').click();
      const canvas=await open(p,key);
      const control=name=>p.locator('#'+prefix+name);
      if(immersive)await control('Expand').tap();
      if(!(await state(p,key)).free)await control('Free').press('Enter');
      await canvas.scrollIntoViewIfNeeded();
      await settle(p,key);
      const pose=async()=>(await state(p,key)).free;
      const box=await canvas.boundingBox();
      for(const down of [true,false]){
        const sign=down?1:-1;
        for(let i=0;i<40;i++)await canvas.press(down?'ArrowUp':'ArrowDown');
        const start={id:1,x:box.x+box.width/2,y:box.y+box.height/2-sign*65};
        const end={...start,y:start.y+sign*125};
        const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
        await touch('touchStart',[start]);
        const draws=(await state(p,key)).draws;
        await touch('touchMove',[end]);
        await p.waitForFunction(({key,draws})=>entrolabExplorer.inspect()[key].draws>draws,{key,draws});
        const pole=await pose();
        assert(pole.pitch*-sign>1.55,'reaches the pitch limit');
        await touch('touchMove',[{...end,y:end.y-sign*18}]);
        await p.waitForFunction(({key,pitch})=>entrolabExplorer.inspect()[key].free.pitch!==pitch,{key,pitch:pole.pitch},{timeout:2000});
        const turned=await pose();
        assert((turned.pitch-pole.pitch)*sign>.025&&Math.abs(turned.pitch-pole.pitch)<.15,
          'a small reversal immediately leaves the pitch limit');
        assert.deepEqual(turned.position,pole.position);
        assert.equal(turned.yaw,pole.yaw);
        await touch('touchEnd');
      }
      await canvas.focus();
      const wheel=(deltaY,deltaMode=0,modifiers={})=>canvas.evaluate((el,options)=>
        !el.dispatchEvent(new WheelEvent('wheel',{...options,cancelable:true,bubbles:true})),{deltaY,deltaMode,...modifiers});
      const setTempo=value=>control('FreeSpeed').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));},value);
      await setTempo('0');
      const start=await pose();
      for(const key of ['ctrlKey','metaKey','altKey','shiftKey'])
        assert.equal(await wheel(-1,0,{[key]:true}),false);
      assert(await p.locator('#'+prefix+'Free').evaluate(el=>
        el.dispatchEvent(new WheelEvent('wheel',{deltaY:-48,bubbles:true,cancelable:true}))));
      await canvas.evaluate(el=>el.blur());
      assert.equal(await wheel(-48),false,'unfocused map leaves scrolling alone');
      await canvas.focus();
      assert.deepEqual(await pose(),start);
      await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
      await p.mouse.wheel(0,-48);
      await p.waitForFunction(({key,pos})=>entrolabExplorer.inspect()[key].free.position.some((v,i)=>v!==pos[i]),{key,pos:start.position});
      const forward=await pose();
      const axis=[-Math.cos(start.yaw)*Math.cos(start.pitch),-Math.sin(start.yaw)*Math.cos(start.pitch),-Math.sin(start.pitch)];
      const along=pos=>pos.reduce((sum,v,i)=>sum+(v-start.position[i])*axis[i],0);
      assert(along(forward.position)>0);
      assert.deepEqual([forward.depth,forward.yaw,forward.pitch],[start.depth,start.yaw,start.pitch]);
      assert.equal(await wheel(3,1),true);
      assert(Math.abs(along((await pose()).position))<1e-10,'48 pixels and three lines cancel');
      assert.equal(await wheel(-.25),true);
      const fine=await pose();
      assert(along(fine.position)>0&&along(fine.position)<along(forward.position)/10);
      await setTempo('2');
      assert.equal(await wheel(-.25),true);
      const faster=await pose();
      assert(along(faster.position)>along(fine.position)*2);
      await settle(p,key);
      await canvas.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      assert.deepEqual(await pose(),faster);
      await control('Orbit').press('Enter');
      await canvas.focus();
      const orbit=await state(p,key);
      assert.equal(await wheel(-100),true);
      assert(snapshot(await state(p,key),key).zoom>snapshot(orbit,key).zoom);
      if(immersive)await control('Exit').press('Enter');
    }
    assert.deepEqual(harness.errors,[]);
  }finally{await context.close();}
});

for(const presentation of ['inline','immersive fallback','native fullscreen']){
  for(const [key,prefix] of pilotScenes)test(
    `A3.1 independent touch axes at both pitch limits in ${key}: ${presentation}`,{timeout:45000},async()=>{
      const {p,context}=await harness.lab({viewport:{width:414,height:760},deviceScaleFactor:2,isMobile:true,hasTouch:true});
      try{
        const cdp=await context.newCDPSession(p);
        const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
        await chooseLab(p,'explorer','tap');
        const canvas=await open(p,key);
        const control=name=>p.locator('#'+prefix+name);
        if(presentation!=='inline'){
          const native=presentation==='native fullscreen';
          if(!native)await p.evaluate(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
          await control('Expand').tap();
          await p.waitForFunction(({id,native})=>document.getElementById(id).hasAttribute('data-immersive')&&
          (native?document.fullscreenElement?.contains(document.getElementById(id)):!document.fullscreenElement),{id:prefix+'Pilot',native});
        }
        await control('Free').press('Enter');
        await canvas.scrollIntoViewIfNeeded();
        await settle(p,key);
        const box=await canvas.boundingBox();
        const pose=async()=>(await state(p,key)).free;
        const near=(a,b,message)=>assert.ok(Math.abs(a-b)<1e-10,`${message}: ${a} vs ${b}`);

        for(const sign of [-1,1]){
          const limit=sign*(Math.PI/2-.001);
          const origin=point(box,0,sign*85);
          const touchPoint=(x,y)=>({id:1,x:Math.round(origin.x)+x,y:Math.round(origin.y)-sign*y});
          const startNearLimit=async()=>{
            await canvas.focus();
            await canvas.evaluate((el,sign)=>{
              const step=key=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
              for(let i=0;i<20;i++)step(sign>0?'ArrowDown':'ArrowUp');
              step(sign>0?'ArrowUp':'ArrowDown');
            },sign);
            await settle(p,key);
            near((await pose()).pitch,limit-sign*.175,'starting one keyboard step inside the limit');
            await touch('touchStart',[touchPoint(0,0)]);
          };
          const move=async(x,y)=>{
            const draws=(await state(p,key)).draws;
            await touch('touchMove',[touchPoint(x,y)]);
            await p.waitForFunction(({key,draws})=>entrolabExplorer.inspect()[key].draws>draws,{key,draws});
            return pose();
          };

          await startNearLimit();
          const pole=await move(0,105);
          near(pole.pitch,limit,'vertical drag reaches the pitch limit');
          const aside=await move(110,105);
          assert.notEqual(aside.yaw,pole.yaw,'horizontal drag still turns');
          near(aside.pitch,limit,'outbound horizontal segment leaves pitch at the limit');
          const returned=await move(0,105);
          near(returned.yaw,pole.yaw,'horizontal return restores yaw');
          near(returned.pitch,limit,'horizontal return leaves pitch at the limit');

          const diagonal=await move(-110,97);
          assert((limit-diagonal.pitch)*sign>.01,'diagonal reversal immediately leaves the pitch limit');
          assert.notEqual(diagonal.yaw,returned.yaw,'diagonal move still turns horizontally');
          const vertical=await move(-110,89);
          assert((diagonal.pitch-vertical.pitch)*sign>0,'vertical continuation leaves the limit further');
          near(vertical.yaw,diagonal.yaw,'vertical continuation at a lateral offset leaves yaw alone');
          await touch('touchEnd');

          // Repeat the same eight-pixel reversal after different amounts of discarded input.
          for(const outward of [65,150]){
            await startNearLimit();
            let reversed;
            if(outward===65){
              near((await move(0,outward)).pitch,limit,'short drag reaches the pitch limit');
              reversed=await move(0,outward-8);
            }else{
              const draws=(await state(p,key)).draws;
              const resume=await holdDraws(p);
              try{
                for(const y of [45,90,outward])await touch('touchMove',[touchPoint(0,y)]);
                await p.waitForFunction(({key,limit})=>entrolabExplorer.inspect()[key].free.pitch===limit,
                  {key,limit},{polling:10,timeout:2000});
                await touch('touchMove',[touchPoint(0,outward-8)]);
                await p.waitForFunction(({key,limit})=>entrolabExplorer.inspect()[key].free.pitch!==limit,
                  {key,limit},{polling:10,timeout:2000});
                reversed=await pose();
                assert.equal((await state(p,key)).draws,draws,'burst and reversal apply before a draw');
              }finally{await resume();}
            }
            near(reversed.pitch,diagonal.pitch,'pure and diagonal reversals have the same pitch step');
            near(reversed.yaw,vertical.yaw,'vertical-only gesture leaves yaw alone');
            assert.deepEqual(reversed.position,pole.position);
            assert.equal(reversed.depth,pole.depth);
            await touch('touchEnd');
            await settle(p,key);
            const draws=(await state(p,key)).draws;
            await canvas.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
            assert.deepEqual(await pose(),reversed,'release and later frames leave the pose untouched');
            assert.equal((await state(p,key)).draws,draws,'no draw loop remains after release');
          }
        }
        assert.deepEqual(harness.errors,[]);
      }finally{await context.close();}
    });
}

test('B1 audit: a visible keyboard entry accepts the first flight key before the intersection notification',{timeout:30000},async()=>{
  const {p,context}=await harness.lab({viewport:{width:390,height:640},isMobile:true,hasTouch:true});
  try{
    await p.evaluate(()=>{
      const NativeObserver=window.IntersectionObserver;
      const probe=window.auditMapVisibility={shown:{},hold:false,resume:null};
      window.IntersectionObserver=class extends NativeObserver {
        constructor(callback,options){
          super((entries,observer)=>{
            const entry=entries.at(-1),id=entry.target.id;
            if(id!=='solCanvas'&&id!=='snCanvas'){callback(entries,observer);return;}
            if(probe.hold&&entry.isIntersecting){
              probe.resume=()=>callback(entries,observer);
              return;
            }
            probe.shown[id]=entry.isIntersecting;
            callback(entries,observer);
          },options);
        }
      };
    });
    await chooseLab(p,'explorer','tap');
    for(const [scene,prefix] of [['solar','sol'],['neighborhood','sn']]){
      await open(p,scene);
      const canvas=p.locator('#'+prefix+'Canvas');
      await p.locator('#'+prefix+'Free').evaluate(button=>{
        button.focus({preventScroll:true});
        window.scrollBy(0,button.getBoundingClientRect().bottom-(innerHeight-4));
      });
      const id=prefix+'Canvas';
      await p.waitForFunction(id=>window.auditMapVisibility.shown[id]===false,id);
      await p.evaluate(()=>{window.auditMapVisibility.hold=true;});
      await p.keyboard.press('Enter');
      assert.equal(await canvas.evaluate(el=>document.activeElement===el),true);
      await p.waitForFunction(()=>Boolean(window.auditMapVisibility.resume));
      const from=(await state(p,scene)).free.position;
      await p.keyboard.down('w');
      try{
        await p.evaluate(()=>{
          const probe=window.auditMapVisibility;
          probe.hold=false;
          probe.resume();
          probe.resume=null;
        });
        await p.waitForFunction(({scene,from})=>entrolabExplorer.inspect()[scene].free.position.some((value,i)=>value!==from[i]),
          {scene,from},{timeout:2000});
      }finally{await p.keyboard.up('w');}
    }
  }finally{await context.close();}
});
