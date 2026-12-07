import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {browserHarness as candidateHarness} from '../tests/v08-browser-harness.mjs';
import {chooseLab} from '../tests/browser-lab-navigation.mjs';

const [mainDirectory,output='browser-results/milky-way-performance.json',focus]=process.argv.slice(2);
if(focus&&focus!=='neighborhood-flight')throw Error('Optional profile: neighborhood-flight');
if(!mainDirectory)throw Error('Usage: node scripts/measure-milky-way.mjs <B1 main checkout> [output.json]');
const base=execFileSync('git',['-C',mainDirectory,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(base,'7ebee37cd46653edb5d9f0e74c727a61fbadc760');
const {browserHarness:mainHarness}=await import(pathToFileURL(resolve(mainDirectory,'tests/v08-browser-harness.mjs')));
const profiles=[
  {id:'desktop',viewport:{width:1440,height:900},deviceScaleFactor:1,cpu:1},
  {id:'mobile',viewport:{width:390,height:640},deviceScaleFactor:2,cpu:4,isMobile:true,hasTouch:true},
];
const scenes=[
  {scene:'solar',tab:'#exSolarMode',canvas:'#solCanvas',fly:'#solFree'},
  {scene:'neighborhood',tab:'#exNeighborhoodMode',canvas:'#snCanvas',fly:'#snFree'},
  {scene:'milkyWay',tab:'#exMilkyWayMode',canvas:'#mwCanvas',fly:'#mwFree'},
];
const warmup=16,samples=48;
const percentile=(numbers,p)=>[...numbers].sort((a,b)=>a-b)[Math.ceil(numbers.length*p)-1];
const main=await mainHarness(),candidate=await candidateHarness();
const evidence={base,chromium:candidate.browser.version(),node:process.version,warmup,samples,profiles,pairs:[],galactic:[]};
try{
  for(const profile of profiles){
    for(const entry of scenes){
      for(const flight of [false,true]){
        if(focus&&(entry.scene!=='neighborhood'||!flight))continue;
        for(let round=0;round<4;round++){
          if(entry.scene==='milkyWay'){
            evidence.galactic.push({profile:profile.id,flight,round,head:await probe(candidate,profile,entry,flight)});
            continue;
          }
          const order=round%2?['head','main']:['main','head'];
          const pair={profile:profile.id,scene:entry.scene,flight,round,order};
          for(const version of order)pair[version]=await probe(version==='main'?main:candidate,profile,entry,flight);
          assert.deepEqual(pair.head.geometry,pair.main.geometry);
          evidence.pairs.push(pair);
        }
      }
    }
  }
  await writeFile(output,JSON.stringify(evidence,null,2)+'\n');
  for(const profile of profiles){
    const entries=evidence.pairs.filter(row=>row.profile===profile.id);
    for(const {scene} of scenes.slice(0,2))for(const flight of [false,true]){
      const group=entries.filter(row=>row.scene===scene&&row.flight===flight);
      if(!group.length)continue;
      console.log(profile.id,scene,flight?'flight':'orbit',
        group.map(row=>[row.main.drawP95,row.head.drawP95].map(v=>v.toFixed(2)).join(' → ')).join(' | '));
    }
    const rows=evidence.galactic.filter(row=>row.profile===profile.id);
    if(rows.length)console.log(profile.id,'milkyWay max round p95',Math.max(...rows.map(row=>row.head.drawP95)),
      'input-to-observed',Math.max(...rows.map(row=>row.head.responseP95)));
  }
}finally{await main.close();await candidate.close();}

async function probe(harness,profile,{scene,tab,canvas,fly},flight){
  const {id,cpu,...viewport}=profile;
  const {p,context}=await harness.lab(viewport);
  try{
    await chooseLab(p,'explorer',viewport.hasTouch?'tap':undefined);
    await p.locator(tab).click();
    if(scene==='solar')await p.locator('#sol3d').click();
    await p.locator(canvas).scrollIntoViewIfNeeded();
    await p.waitForFunction(scene=>{
      const view=entrolabExplorer.inspect()[scene];
      return view.active&&view.draws>0&&!view.scheduled&&(scene==='solar'||view.status==='ready');
    },scene);
    if(flight)await p.locator(fly).click();
    const cdp=await context.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
    await p.locator(canvas).evaluate(element=>{
      window.scrollBy(0,element.getBoundingClientRect().top-135);
      element.focus({preventScroll:true});
    });
    const result=await p.evaluate(async({scene,canvas,warmup,samples})=>{
      const el=document.querySelector(canvas);
      const view=()=>entrolabExplorer.inspect()[scene];
      const first=view();
      const bounds=el.getBoundingClientRect();
      const geometry={width:bounds.width,height:bounds.height,dpr:devicePixelRatio,canvas:[el.width,el.height],
        pose:first.free??first.space??first.camera,total:first.total??null};
      const draw=[],response=[];
      for(let i=0;i<warmup+samples;i++){
        const key=i%2?'ArrowRight':'ArrowLeft';
        const before=view().draws,now=performance.now();
        el.dispatchEvent(new KeyboardEvent('keydown',{key,code:key,bubbles:true,cancelable:true}));
        for(let frame=0;frame<12&&view().draws===before;frame++)await new Promise(requestAnimationFrame);
        const state=view();
        if(state.draws!==before+1)throw Error('Expected exactly one draw per input');
        if(i>=warmup){draw.push(state.drawMs??state.duration);response.push(performance.now()-now);}
      }
      const idle=view().draws;
      for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);
      const last=view();
      if(last.draws!==idle||last.scheduled)throw Error('Unexpected idle drawing');
      return {geometry,draw,response,draws:last.draws,canvasBytes:el.width*el.height*4};
    },{scene,canvas,warmup,samples});
    return {...result,drawP50:percentile(result.draw,.5),drawP95:percentile(result.draw,.95),responseP95:percentile(result.response,.95)};
  }finally{await context.close();}
}
