import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {browserHarness} from './v08-browser-harness.mjs';
import {chooseLab} from './browser-lab-navigation.mjs';

let h;
before(async()=>{h=await browserHarness()});
after(async()=>{await h?.close()});
const shot=(locator,id)=>locator.screenshot({path:join(h.output,'polish-c-'+id+'.png')});
const sn=p=>p.evaluate(()=>entrolabExplorer.inspect().neighborhood);
const labs=['gravity','blackhole','extreme','temperature','entropy','matter','explorer','science'];

test('all eight headings share their order, bilingual explanations and local input conventions',{timeout:120000},async()=>{
 for(const width of [1440,390,320]){
  const {p,context}=await h.lab({viewport:{width,height:980},hasTouch:width<760});
  try{
   assert.equal(await p.locator('.brand small').textContent(),'v0.9.5');
   await shot(p.locator('.site-header'),'release-version-'+width);
   for(const id of labs){
    await chooseLab(p,id,width<760?'tap':undefined);
    const lab=p.locator('#'+id),heading=lab.locator('.page-heading');
    assert.deepEqual(await heading.locator(':scope > div').evaluate(el=>[...el.children].map(x=>x.tagName).filter(x=>['H1','P','DETAILS'].includes(x))),['H1','P','DETAILS','P']);
    const help=lab.locator('.lab-help');
    assert.equal(await heading.evaluate(el=>el.nextElementSibling?.classList.contains('lab-help')),true);
    await shot(heading,'header-'+id+'-'+width);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await lab.locator('.input-convention').count(),['explorer','science'].includes(id)?0:1);
    assert.equal(await lab.locator('details.learning-question, details[data-lab-question]').count(),id==='entropy'?4:2);
    await p.locator('[data-language=en]').click();
    assert.match(await help.textContent(),id==='matter'?/What is an electric field\?/:/What does this mean/);
    assert.equal(await p.locator('.brand small').textContent(),'v0.9.5');
    if(width===1440&&['explorer','matter'].includes(id)){
     await help.locator(':scope > summary').press('Enter');
     await help.locator('.knowledge-simple summary').press('Enter');
     assert.match(await help.locator('.knowledge-simple').innerText(),id==='explorer'?/streetlights/:/tiny positive charge/);
     if(id==='matter'){
      await help.locator('.knowledge-advanced summary').press('Enter');
      assert.match(await help.locator('.knowledge-advanced').innerText(),/N\/C/);
     }
     await shot(help,id+'-help');
    }else if(width===1440){
     const term=(await help.getAttribute('href')).slice(1);
     await help.press('Enter');
     assert.equal(await p.evaluate(()=>document.activeElement.id),term);
     const definition=p.locator('#'+term+' + dd');
     assert.equal(await definition.locator('.knowledge-advanced').count(),1);
     await definition.locator('.knowledge-simple summary').press('Enter');
     if(id==='entropy')await shot(definition,'knowledge-help');
     await p.locator('#guideReturn').press('Enter');
     assert.equal(await help.evaluate(el=>el===document.activeElement),true);
    }
    await p.locator('[data-language=de]').click();
   }
   await chooseLab(p,'gravity');
   if(width===1440){
    const question=p.locator('#gravity .lab-followup-question');
    await question.locator('summary').press('Enter');
    await question.locator('input').first().press('Space');
    assert.notEqual(await question.getByRole('status').textContent(),'');
    await shot(question,'learning-question-feedback');
   }
   assert.match(await p.locator('#mass').getAttribute('aria-describedby'),/mass-format/);
   await p.locator('.edit-options > summary').press('Enter');
   await shot(p.locator('#mass-format'),'local-input-'+width);
   await chooseLab(p,'extreme');
   assert.equal(await p.locator('#extreme .lab-jump[href="#temperature"]').count(),0);
   if(width===1440)await shot(p.locator('#extreme .page-heading'),'no-extemp-link');
  }finally{await context.close()}
 }
 assert.deepEqual(h.errors,[]);
});

test('Chromium accessibility tree gives short and exact chamber labels in both languages at both extremes',async()=>{
 const {p,context}=await h.lab({viewport:{width:390,height:950},hasTouch:true});
 try{
  await chooseLab(p,'entropy','tap');
  const cdp=await context.newCDPSession(p);
  for(const lang of ['de','en']){
   await p.locator('[data-language='+lang+']').click();
   await p.locator('button[data-marker-count="512"]').press('Enter');
   for(const [key,left,right] of [['End',512,0],['Home',0,512]]){
    await p.locator('#entropyK').press(key);
    const chamber=p.locator('#entropyChambers'),name=await chamber.getAttribute('aria-label');
    assert.equal(name,lang==='de'?`Links ${left}, rechts ${right}; 512 unterscheidbare Marker.`:
      `Left ${left}, right ${right}; 512 distinguishable markers.`);
    assert.equal(await p.getByRole('img',{name,exact:true}).count(),1);
    const readTree=async()=> (await cdp.send('Accessibility.getFullAXTree')).nodes;
    const closed=await readTree();
    const image=closed.find(x=>!x.ignored&&x.role.value==='image'&&x.name.value===name);
    assert(image);
    assert((image.description?.value??'').length<90);
    assert.equal(closed.some(x=>!x.ignored&&[x.name?.value,x.description?.value]
      .some(value=>/^([LR] ){511}[LR]$/.test(value??''))),false);
    const summary=p.locator('.entropy-micro > summary');
    await summary.press('Enter');
    assert(await p.locator('#entropyMicrostate').isVisible());
    const opened=await readTree();
    const text=Array.from({length:512},()=>left?'L':'R').join(' ');
    assert(opened.some(x=>!x.ignored&&x.name?.value===text));
    await summary.press('Enter');
   }
  }
  await shot(p.locator('#entropyChambers'),'accessible-extreme-390');
 }finally{await context.close()}
});

test('motion symbols show two distinct bars, one play triangle and a disabled mark',{timeout:90000},async()=>{
 for(const width of [1440,390,320]){
  const {p,context}=await h.lab({viewport:{width,height:920},hasTouch:width<760,reducedMotion:'no-preference'});
  try{
   for(const [lab,id,stage] of [['blackhole','bhViewPause','bhIllustration'],['extreme','extremePlay','extremeCanvas']]){
    await chooseLab(p,lab);
    await p.locator('#'+stage).scrollIntoViewIfNeeded();
    const button=p.locator('#'+id);
    const icon=()=>button.evaluate(el=>{const css=getComputedStyle(el,'::after');return {clip:css.clipPath,image:css.backgroundImage,height:css.height};});
    const checkStatic=async()=>{
     assert(await button.isDisabled());
     assert.equal((await icon()).height,'2px');
     assert.deepEqual(await button.evaluate(el=>[getComputedStyle(el).opacity,getComputedStyle(el,'::before').backgroundColor]),['1','rgb(16, 17, 29)']);
    };
    const size=await button.boundingBox();
    assert(size.width>=44&&size.height>=44);
    assert.equal(await button.getAttribute('data-paused'),'false');
    assert.equal((await icon()).clip,'none');
    assert.match((await icon()).image,/transparent|rgba\(0, 0, 0, 0\)/);
    {
     const old=await p.addStyleTag({content:'.motion-toggle[data-paused=false]::after { background:currentColor; clip-path:polygon(0 0,34% 0,34% 100%,0 100%,0 0,66% 0,100% 0,100% 100%,66% 100%) }'});
     await shot(button,'motion-before-'+lab+'-'+width);
     await old.evaluate(el=>el.remove());
    }
    await shot(button,'motion-running-'+lab+'-'+width);
    await button.press('Enter');
    assert.equal(await button.getAttribute('data-paused'),'true');
    assert.match((await icon()).clip,/polygon/);
    assert.equal((await icon()).image,'none');
    await shot(button,'motion-paused-'+lab+'-'+width);
    if(lab==='blackhole'){
     await p.locator('#bhView').selectOption('light');
     await checkStatic();
     await shot(button,'motion-static-blackhole-'+width);
     await p.locator('#bhView').selectOption('environment');
     assert.equal(await button.getAttribute('data-paused'),'true');
    }else{
     await p.locator('#geometryOn').check();
     await checkStatic();
     await shot(button,'motion-static-extreme-'+width);
     await p.locator('#geometryOn').uncheck();
     assert.equal(await button.getAttribute('data-paused'),'true');
    }
   }
  }finally{await context.close()}
 }
});

test('Stellar Neighborhood moves in parsecs, retains science state and cleans up inputs',{timeout:120000},async()=>{
 const reports=[];
 for(const width of [1440,390,320]){
  const {p,context}=await h.lab({viewport:{width,height:980},hasTouch:width<760});
  try{
   const cdp=await context.newCDPSession(p);
   if(width<760)await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
   await chooseLab(p,'explorer');
   await p.waitForFunction(()=>window.entrolabExplorer?.inspect().atlas.total===50635);
   if(width===1440)await shot(p.locator('#exCanvas'),'edges-all-sky');
   await p.locator('#exNeighborhoodMode').click();
   const canvas=p.locator('#snCanvas');
   await canvas.scrollIntoViewIfNeeded();
   await p.waitForFunction(()=>entrolabExplorer.inspect().neighborhood?.visible===2753);
   await shot(canvas,'stellar-orbit-'+width);
   const search=p.locator('#snSearch');
   await search.fill('35227046884571776');await search.press('Enter');
   await p.waitForFunction(()=>entrolabExplorer.inspect().neighborhood.detailState==='ready');
   const distance=await p.locator('#snDistance').textContent();
   await p.locator('#snHome').click();
   const resources=async()=>{await cdp.send('HeapProfiler.collectGarbage');return cdp.send('Memory.getDOMCounters');};
   const initial=await resources();
   const sample=async()=>p.evaluate(async()=>{
    const canvas=document.getElementById('snCanvas'),draws=[],input=[],candidates=[],markers=[];
    for(let i=0;i<12;i++){
     const start=performance.now();
     canvas.dispatchEvent(new KeyboardEvent('keydown',{key:i%2?'ArrowLeft':'ArrowRight',bubbles:true}));
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
     const state=entrolabExplorer.inspect().neighborhood;
     draws.push(state.duration);input.push(performance.now()-start);
     candidates.push(state.visible);markers.push(state.markers);
    }
    return {draws,input,candidates,markers};
   });
   await canvas.scrollIntoViewIfNeeded();
   const orbit=await sample();
   const toggle=p.locator('#snFree');
   assert.equal(await p.getByRole('button',{name:'Freiflug',pressed:false,exact:true}).count(),1);
   await toggle.click();
   assert.equal(await p.getByRole('button',{name:'Freiflug',pressed:true,exact:true}).count(),1);
   assert.match(await p.locator('#snFreeSpeedText').textContent(),/Lj.*Sekunde/);
   const enter=await sn(p);
   assert(enter.free.position.every(Number.isFinite));
   await canvas.scrollIntoViewIfNeeded();
   const freeOverview=await sample();
   const settings=p.locator('#snFreeControls > details');
   if(!await settings.evaluate(el=>el.open))await settings.locator('summary').click();
   await p.locator('#snFreeSpeed').fill('8');
   if(width===1440){
    await canvas.focus();
    await p.keyboard.down('w');
    try{
     await p.waitForFunction(()=>Math.hypot(...entrolabExplorer.inspect().neighborhood.free.position)<23);
    }finally{await p.keyboard.up('w');}
    for(const key of ['d','e']){
     const old=(await sn(p)).free.position;
     await p.keyboard.down(key);
     try{
      await p.waitForFunction(old=>entrolabExplorer.inspect().neighborhood.free.position.some((x,i)=>Math.abs(x-old[i])>.1),old);
     }finally{await p.keyboard.up(key);}
    }
   }else{
    const button=p.locator('#snFreeControls [data-free-direction=KeyW]');
    await button.scrollIntoViewIfNeeded();
    const box=await button.boundingBox(),touch={x:box.x+box.width/2,y:box.y+box.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch]});
    try{
     await p.waitForFunction(old=>entrolabExplorer.inspect().neighborhood.free.position.some((x,i)=>Math.abs(x-old[i])>.01),enter.free.position);
    }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    const rate=p.locator('#snFreeSpeedText');
    for(const lang of ['en','de']){
     await p.locator('[data-language='+lang+']').click();
     assert.equal(await rate.evaluate(output=>{
      const a=output.getBoundingClientRect(),b=output.parentElement.querySelector('label').getBoundingClientRect();
      return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
     }),false);
    }
    await canvas.scrollIntoViewIfNeeded();
    await shot(p.locator('#snFreeControls'),'stellar-touch-'+width);
   }
   await shot(canvas,'stellar-free-'+width);
   const beforeLook=(await sn(p)).free;
   const box=await canvas.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
   if(width<760){
    const touch=async(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    await touch('touchStart',[{x,y}]);
    await touch('touchMove',[{x:x+40,y:y+23}]);
    await touch('touchEnd',[]);
   }else{
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+40,y+23,{steps:4});await p.mouse.up();
   }
   const looked=(await sn(p)).free;
   assert.notEqual(looked.yaw,beforeLook.yaw);
   assert.deepEqual(looked.position,beforeLook.position);
   await canvas.press('ArrowRight');await canvas.press('ArrowUp');
   const keyed=(await sn(p)).free;
   assert(Math.sin(keyed.yaw-looked.yaw)<0);
   assert(keyed.pitch<looked.pitch);
   assert.deepEqual(keyed.position,looked.position);
   await shot(canvas,'stellar-look-'+width);
   const free=await sample();
   assert.equal(await p.locator('#snDistance').textContent(),distance);
   assert.equal((await sn(p)).total,2753);
   assert((await sn(p)).markers<=(width<760?1050:2200));
   await canvas.focus();await p.keyboard.down('w');
   await p.locator('#snSearch').focus();
   const stopped=(await sn(p)).free.position;await p.waitForTimeout(120);
   assert.deepEqual((await sn(p)).free.position,stopped);
   await p.keyboard.up('w');
   await p.locator('#snSun').click();
   await toggle.click();
   assert.equal(await p.getByRole('button',{name:'Freiflug',pressed:false,exact:true}).count(),1);
   await p.locator('#snHome').click();
   await canvas.scrollIntoViewIfNeeded();
   await p.waitForFunction(()=>entrolabExplorer.inspect().neighborhood.sunVisible);
   await shot(canvas,'stellar-sun-return-'+width);
   await toggle.evaluate(button=>{for(let i=0;i<100;i++)button.click()});
   await p.waitForFunction(()=>!entrolabExplorer.inspect().neighborhood.scheduled);
   const idle=await sn(p);
   await p.waitForTimeout(150);
   assert.equal((await sn(p)).draws,idle.draws);
   const final=await resources();
   assert(final.nodes<initial.nodes+250);
   assert(final.jsEventListeners<=initial.jsEventListeners+5);
   reports.push({width,throttle:width<760?4:1,orbit,freeOverview,free,initial,final,
    markerCandidates:idle.visible,drawn:idle.markers,catalogueBytes:idle.positionBytes,canvasBytes:idle.canvasBytes,cycles:100});
  }finally{await context.close()}
 }
 await writeFile(join(h.output,'polish-c-performance.json'),JSON.stringify(reports,null,2));
 assert.deepEqual(h.errors,[]);
});

test('stellar Free camera applies the parsec boundary before the first movement after Orbit',{timeout:90000},async()=>{
 const {p,context}=await h.lab({viewport:{width:1440,height:980}});
 try{
  await chooseLab(p,'explorer');
  await p.locator('#exNeighborhoodMode').click();
  const canvas=p.locator('#snCanvas'),toggle=p.locator('#snFree');
  await canvas.scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>entrolabExplorer.inspect().neighborhood?.visible===2753);
  const home=(await sn(p)).camera;
  await toggle.click();
  await p.locator('#snFreeSpeed').fill('8');
  await canvas.scrollIntoViewIfNeeded();
  for(let i=0;i<5;i++)await canvas.press('ArrowLeft');
  for(let i=0;i<3;i++)await canvas.press('ArrowUp');
  await p.keyboard.down('w');
  try{
   await p.waitForFunction(()=>entrolabExplorer.inspect().neighborhood.free.position[0]===-1000,null,{timeout:45000});
  }finally{await p.keyboard.up('w');}
  const atBoundary=(await sn(p)).free;
  await toggle.click();
  await canvas.press('ArrowRight');
  await canvas.press('ArrowRight');
  const orbit=(await sn(p)).camera;
  const rawX=orbit.focus[0]+Math.cos(orbit.yaw)*Math.cos(orbit.pitch)*atBoundary.depth;
  assert(rawX < -1001,'Orbit rotation must put the unbounded eye outside the cube');
  await toggle.click();
  const entered=(await sn(p)).free;
  assert.equal(entered.position[0],-1000);
  assert(entered.position.every(value=>Math.abs(value)<=1000));
  assert.deepEqual([entered.yaw,entered.pitch],[orbit.yaw,orbit.pitch]);
  assert(Math.abs(entered.depth-atBoundary.depth)<1e-9);

  await p.locator('#snFreeControls [data-free-direction=KeyW]').press('Space');
  const first=(await sn(p)).free;
  assert.equal(first.position[0],-1000);
  const delta=first.position.map((value,i)=>value-entered.position[i]);
  assert(Math.abs(delta[1]+10*Math.cos(entered.pitch)*Math.sin(entered.yaw))<1e-9);
  assert(Math.abs(delta[2]+10*Math.sin(entered.pitch))<1e-9);
  await p.locator('#snFreeControls [data-free-direction=KeyS]').press('Space');
  const beforeSelection=(await sn(p)).free;
  assert(beforeSelection.position[0]>-1000);

  const search=p.locator('#snSearch');
  await search.fill('35227046884571776');
  await search.press('Enter');
  await p.waitForFunction(()=>entrolabExplorer.inspect().neighborhood.detailState==='ready');
  const selection=await sn(p);
  assert.equal(selection.selected,'35227046884571776');
  const assertCentered=({free,camera})=>{
   assert(free.position.every(value=>Math.abs(value)<=1000));
   assert(Math.abs(Math.hypot(...free.position.map((value,i)=>value-camera.focus[i]))-free.depth)<1e-9);
  };
  assert.deepEqual(selection.free,beforeSelection);
  await p.locator('#snCenter').click();
  assertCentered(await sn(p));
  await p.locator('#snSun').click();
  const sun=await sn(p);
  assert.deepEqual(sun.camera.focus,[0,0,0]);
  assertCentered(sun);
  await p.locator('#snHome').click();
  const overview=await sn(p);
  assertCentered(overview);
  assert.deepEqual(overview.camera,home);
  assert.equal(overview.selected,selection.selected);
 }finally{await context.close()}
 assert.deepEqual(h.errors,[]);
});

test('localized lab shortcuts reach the gas and field inputs with the keyboard',{timeout:60000},async()=>{
 for(const width of [1440,390,320]){
  for(const lang of ['de','en']){
   const {p,context}=await h.lab({viewport:{width,height:900},hasTouch:width<760});
   try{
    await p.locator('[data-language='+lang+']').press('Enter');
    await chooseLab(p,'gravity','Enter');
    assert.equal(await p.getByRole('button',{name:lang==='de'?'Szenario zurücksetzen':'Reset scenario',exact:true}).count(),1);
    await chooseLab(p,'temperature','Enter');
    const gas=p.locator('#gasA');
    const gasLink=p.locator('a[href="#gasA"]');
    assert.equal(await gasLink.textContent(),lang==='de'?'Zu den Gas-Eingaben':'Go to the gas inputs');
    await gasLink.press('Enter');
    assert(await gas.evaluate(e=>e===document.activeElement));
    await chooseLab(p,'matter','Enter');
    const field=p.locator('#fieldCharge');
    const fieldLink=p.locator('a[href="#fieldCharge"]');
    assert.equal(await fieldLink.textContent(),lang==='de'?'Zum elektrischen Feld':'Go to the electric field');
    assert.equal(await field.isVisible(),false);
    await fieldLink.press('Enter');
    assert(await field.evaluate(e=>e===document.activeElement&&e.closest('details').open));
    const result=p.locator('#matter details').filter({has:field}).locator('[aria-live]');
    await p.locator('#fieldX').fill('0.1');
    await p.locator('#fieldY').fill('0');
    assert.match(await result.innerText(),lang==='de'?/unter 0,2 m/:/below 0.2 m/);
    await p.locator('#fieldX').fill('0.2');
    assert.match(await result.innerText(),/N\/C/);
    await p.locator('#photonParallel').press('Enter');
    assert.match(await p.locator('#photonMass').innerText(),/^0\s+MeV/);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   }finally{await context.close()}
  }
 }
});
