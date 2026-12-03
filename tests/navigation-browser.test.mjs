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
      const stop=p.locator('#'+prefix+'FreeControls [data-free-stop]');
      await direction.scrollIntoViewIfNeeded();
      const thumb={id:1,...point(await direction.boundingBox())};
      const eye={id:2,...point(await canvas.boundingBox())};
      assert(eye.y>0&&eye.y<900&&thumb.y<900);
      const initial=(await state(p,key)).free;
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
