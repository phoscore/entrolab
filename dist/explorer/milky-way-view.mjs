import {language,onLanguageChange} from '../i18n.mjs';
import {PC_TO_LY} from './foundation/neighborhood-format.mjs';
import {spaceCamera,spaceBasis,rotateSpace,zoomSpace} from './solar-space.mjs';
import {aimFree,aimTouchFree,freeSpeed,freeToOrbit,moveFree,orbitToFree} from './free-camera.mjs';
import {bindFreeControls,freeControlsMarkup,freeCopy} from './free-camera-controls.mjs';
import {cameraHistory,focusedMapInViewport,focusNavigationTarget,isCameraInput,navigationButton,navigationCopy,separation} from './navigation.mjs';
import {bindImmersive,flightPinch,immersiveCopy,immersiveMarkup,wheelFlightSeconds} from './immersive-navigation.mjs';
import {bindScaleControls,galacticScale,scaleCopy,scaleMarkup,sceneElements} from './spatial-navigation.mjs';
import {GALACTIC_CENTER,SUN_DISTANCE_KPC} from './milky-way-frame.mjs';
import {loadMilkyWay} from './milky-way-data.mjs';
import {GALACTIC_FLIGHT,paintMilkyWay} from './milky-way-paint.mjs';

const copy={
  ...freeCopy,...navigationCopy,...immersiveCopy,...scaleCopy,
  title:['Milchstraße','Milky Way'],
  scope:['Galaktozentrische Karte · Sonne, Sagittarius A* und Kugelsternhaufen','Galactocentric map · Sun, Sagittarius A* and globular clusters'],
  sun:['Sonne','Sun'],sunJump:['Zur Sonne','To the Sun'],
  top:['Draufsicht','Top view'],side:['Seitenansicht','Side view'],angle:['Schrägansicht','Oblique view'],
  settings:['Karte und Perspektive','Map and perspective'],
  observed:['Beobachtungsbasiert · Haufen und Anker','Observation-based · clusters and anchors'],
  modeled:['Modell · Scheibe, Armsegmente, Balkenachse','Model · disc, arm segments, bar axis'],
  illustrative:['Illustration · diffuse Beleuchtung','Illustration · diffuse glow'],
  size:['Markergrößen sind symbolisch.','Marker sizes are symbolic.'],
  measure:['Abstand zur Sonne','Distance from the Sun'],
  radius:['Abstand zum Zentrum','Distance from the centre'],
  cluster:['Kugelsternhaufen','Globular cluster'],
  uncertainty:['Publizierte Distanzunsicherheit','Published distance uncertainty'],
  source:['Quellen und Grenzen','Sources and limits'],
  science:['Haufenpositionen aus Gaia EDR3 (J2016.0) und publizierten Entfernungen. Die Haufen markieren weder Spiralarme noch Sterndichte. Die Karte zeigt eine Stichprobe ohne gemeinsame Beobachtungszeit.', 'Cluster directions use Gaia EDR3 (J2016.0) and published distances. The clusters trace neither the spiral arms nor stellar density. The map is a sample with no shared observation time.'],
  modelInfo:['Scheibenlinien sind Modellschnitte, keine Ränder. Die Armsegmente enden an den Grenzen des ausgewerteten Azimutbereichs. Die Balkenlinie zeigt nur Achse und Halblänge.','Disc contours show model sections. Arm segments end at the fitted azimuth limits. The bar line shows its axis and half-length.'],
  sunInfo:['Heimatanker · im Modell 20,8 pc über der galaktischen Mittelebene.','Home anchor · 20.8 pc above the Galactic midplane in this model.'],
  centerInfo:['Das zentrale Schwarze Loch markiert den gewählten Ursprung.','The central black hole marks the adopted origin.'],
  axis:['Richtung','Direction'],
  observer:['Kamera zum Zentrum','Camera from centre'],
  clustersToggle:['Kugelsternhaufen anzeigen','Show globular clusters'],
  observation:['Beobachtungsbasiert','Observation-based'],
  loading:['Kugelsternhaufen werden geladen …','Loading globular clusters…'],
  error:['Kugelsternhaufen konnten nicht verifiziert oder geladen werden.','Globular clusters could not be loaded or verified.'],
  retry:['Erneut laden','Retry'],
  object:['Objekt','Object'],
  units:['Einheit','Units'],
  orbitHelp:['Ziehen oder Pfeiltasten zum Drehen, Rad oder Pinch für den Abstand.','Drag or use arrows to orbit. Scroll or pinch to change distance.'],
};
const aliases={'NGC 104':'47 Tuc','NGC 5139':'Omega Centauri','NGC 6121':'M4','NGC 6205':'M13','NGC 7078':'M15','NGC 6656':'M22','NGC 5272':'M3'};
const attr='data-mw';
const button=(id,key)=>`<button id="mw${id}" type="button" data-mw="${key}"></button>`;
const nav=(key,attributes='')=>navigationButton('mw',attr,key,attributes);
const between=(value,a,b)=>Math.max(a,Math.min(b,value));
const span=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

export function mountMilkyWay(root,{immersiveHost,onScale}){
  root.innerHTML=`
    <header class="mw-heading"><h2 data-mw="title"></h2><p data-mw="scope"></p></header>
    <div class="ex-layout mw-layout"><div class="ex-left">
      <div class="ex-pilot" id="mwPilot">
        <div class="ex-camera-nav" role="group" id="mwNavigation">
          <div class="ex-camera-actions">
            ${nav('Orbit','aria-pressed="true"')}${nav('Free','aria-pressed="false"')}${nav('Expand')}
            ${immersiveMarkup('mw',attr)}
            <div class="ex-camera-secondary" id="mwSecondary">${nav('Stop')}${nav('Back')}${nav('Home')}</div>
          </div>
          <p id="mwDistance" class="ex-camera-distance"></p>
          ${scaleMarkup('mw',attr,'milkyWay')}
        </div>
        <div class="ex-map mw-map"><canvas id="mwCanvas" tabindex="0" aria-describedby="mwHelp mwLegend"></canvas></div>
        <ul class="mw-legend" id="mwLegend">
          <li class="mw-legend-title" data-mw="title"></li>
          <li data-kind="observed" data-mw="observed"></li><li data-kind="modeled" data-mw="modeled"></li>
          <li data-kind="illustrative" data-mw="illustrative"></li>
        </ul>
        <section id="mwLoad" class="mw-load" hidden><span id="mwStatus" role="status"></span>${button('Retry','retry')}</section>
        ${freeControlsMarkup('mw',attr)}
      </div>
      <div id="mwTargets" class="mw-targets">
        <label><span data-mw="object"></span><select id="mwTarget"></select></label>${nav('Go')}
      </div>
      <details class="mw-options" id="mwOptions">
        <summary data-mw="settings"></summary>
        <div class="mw-options-body">
          <div class="ex-controls">${button('Top','top')}${button('Side','side')}${button('Angle','angle')}${button('Sun','sunJump')}</div>
          <label><span data-mw="units"></span> <select id="mwUnits"><option>kpc</option><option>pc</option><option>ly</option></select></label>
          <div class="mw-layers">${['observed','modeled','illustrative'].map(layer=>
            `<label><input id="mw_${layer}" type="checkbox" checked><span data-mw="${layer==='observed'?'clustersToggle':layer}"></span></label>`).join('')}</div>
        </div>
      </details>
      <p class="ex-small mw-help" id="mwHelp"></p>
    </div><aside class="ex-aside">
      <section class="ex-inspector">
        <h2 id="mwObjectTitle"></h2><p id="mwKind"></p><p id="mwObjectNote"></p>
        <dl><dt data-mw="measure"></dt><dd id="mwHeliocentric"></dd>
        <dt data-mw="radius"></dt><dd id="mwGalactocentric"></dd>
        <dt id="mwErrorLabel" data-mw="uncertainty"></dt><dd id="mwDistanceError"></dd></dl>
        <p data-mw="size" class="ex-small"></p>
        <details><summary data-mw="source"></summary><p data-mw="science"></p><p data-mw="modelInfo"></p>
          <a href="./explorer/data/milky-way-2021.1/CREDITS.md" target="_blank" rel="noopener" data-mw="source"></a>
        </details>
      </section>
    </aside></div>`;
  const stage=root.querySelector('#mwPilot');
  const {byId:$,localized}=sceneElements(root,stage);
  const canvas=$('mwCanvas'),ctx=canvas.getContext('2d');
  const listeners=new AbortController();
  const listen=(target,type,fn,opts={})=>target.addEventListener(type,fn,{...opts,signal:listeners.signal});
  const lang=()=>language()==='en'?1:0;
  const t=key=>copy[key][lang()];
  const word=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
  const formats=['de-DE','en-GB'].map(locale=>new Intl.NumberFormat(locale,{maximumSignificantDigits:3}));
  const home=()=>({...spaceCamera(),yaw:-1.17,pitch:.68});
  const layers={observed:true,modeled:true,illustrative:true};
  let width=1,height=1,distance=36,firstResize=true;
  let camera=home(),free=null,level=0,active=false,seen=false,disposed=false,frame=null;
  let unit='kpc',selected='sun',catalogue=null,objects=[],marks=[],labels=0,job=null,status='loading';
  let draws=0,drawMs=0;
  const pointers=new Map();
  let gesture=null,moved=false;
  const currentOrbit=()=>free?freeToOrbit(free,distance):camera;
  const eye=()=>free??orbitToFree(camera,distance);
  const speed=()=>freeSpeed(free,level,GALACTIC_FLIGHT);
  const describe=value=>{
    const factor=unit==='pc'?1000:unit==='ly'?1000*PC_TO_LY:1;
    return formats[lang()].format(value*factor)+' '+(unit==='ly'&&lang()===0?'Lj':unit);
  };
  function objectsForLanguage(){
    objects=[
      {id:'sun',title:t('sun'),xyz:galacticScale.anchor.origin,distance:0,anchor:true},
      {id:'sgr-a',title:'Sagittarius A*',xyz:GALACTIC_CENTER,distance:SUN_DISTANCE_KPC,anchor:true},
      ...(catalogue??[]).map(row=>({...row,alias:aliases[row.id],title:aliases[row.id]?`${aliases[row.id]} · ${row.id}`:row.id})),
    ];
  }
  const picked=()=>objects.find(object=>object.id===selected)??objects[0];
  function inspector(){
    const object=picked();
    word($('mwObjectTitle'),object.title);
    word($('mwKind'),object.anchor?t('observation'):t('cluster')+' · '+t('observation'));
    word($('mwObjectNote'),object.id==='sun'?t('sunInfo'):object.anchor?t('centerInfo'):'');
    word($('mwHeliocentric'),describe(object.distance));
    word($('mwGalactocentric'),describe(Math.hypot(...object.xyz)));
    $('mwErrorLabel').hidden=$('mwDistanceError').hidden=!object.plus;
    word($('mwDistanceError'),object.plus?`+${describe(object.plus)} / −${describe(object.minus)}`:'');
  }
  function updateTargets(){
    objectsForLanguage();
    const options=objects.filter(object=>object.anchor||layers.observed||object.id===selected).map(object=>{
      const option=document.createElement('option');option.value=object.id;option.textContent=object.title;
      return option;
    });
    $('mwTarget').replaceChildren(...options);
    $('mwTarget').value=selected;inspector();invalidate();
  }
  function updateStatus(){
    $('mwLoad').hidden=status==='ready';
    $('mwRetry').hidden=status!=='error';
    word($('mwStatus'),status==='ready'?'':t(status));
  }
  function localize(){
    for(const element of localized('[data-mw]'))word(element,t(element.dataset.mw));
    canvas.setAttribute('aria-label',t('scope'));
    $('mwNavigation').setAttribute('aria-label',t('navControls'));
    scale.update();immersive.update();cameraControls();updateTargets();updateStatus();
  }
  function cameraControls(){
    $('mwOrbit').setAttribute('aria-pressed',String(!free));
    $('mwFree').setAttribute('aria-pressed',String(Boolean(free)));
    $('mwFreeControls').hidden=!free;
    word($('mwHelp'),t(free?'freePilotHelp':'orbitHelp'));
    if(free){
      const rate=`${describe(speed())} ${t('realSecond')}`;
      word($('mwFreeSpeedText'),rate);
      $('mwFreeSpeed').setAttribute('aria-valuetext',rate);
    }
    invalidate();
  }
  function invalidate(){
    if(active&&seen&&!document.hidden&&frame===null)frame=requestAnimationFrame(draw);
  }
  function draw(time){
    frame=null;
    if(!active||!seen||document.hidden||!ctx)return;
    const began=performance.now();
    freeInput.tick(time);applyPinch(time);
    ({marks,labels}=paintMilkyWay(ctx,{width,height,camera,free,baseDistance:distance,objects,selected,language:lang(),layers,format:describe}));
    const target=picked();
    const [x,y,z]=spaceBasis(free??camera)[2].map(value=>-value);
    const azimuth=(Math.round(Math.atan2(y,-x)*180/Math.PI)+360)%360;
    const elevation=Math.round(Math.asin(z)*180/Math.PI)||0;
    const observer=eye().position;
    word($('mwDistance'),`${t('navDistance')} · ${describe(separation(observer,target.xyz))} · ${target.title} | ${t('axis')} ${azimuth}° / ${elevation}° | ${t('observer')} · ${describe(Math.hypot(...observer))}`);
    draws++;drawMs=performance.now()-began;
    if(freeInput.moving())invalidate();
  }
  function resize(){
    if(!active)return;
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    if(pointers.size&&(rect.width!==width||rect.height!==height))stop();
    width=rect.width;height=rect.height;
    if(firstResize){distance=Math.max(35,34*height/width);firstResize=false;}
    const pixelRatio=Math.min(devicePixelRatio||1,1.65);
    const w=Math.round(width*pixelRatio),h=Math.round(height*pixelRatio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx?.setTransform(w/width,0,0,h/height,0,0);invalidate();
  }
  async function prepareArrival(signal){
    if(catalogue)return;
    const rows=await loadMilkyWay(signal);
    signal.throwIfAborted();
    if(!disposed){catalogue=rows;status='ready';updateStatus();updateTargets();}
  }
  async function start(){
    if(!active||job||catalogue)return;
    const request=new AbortController();
    job=request;status='loading';updateStatus();
    try{await prepareArrival(request.signal);}
    catch{if(!request.signal.aborted&&!disposed){status='error';updateStatus();}}
    finally{if(job===request)job=null;}
  }
  function setActive(next){
    if(disposed||active===next)return;
    active=next;
    if(active){resize();void start();}
    else{
      immersive.close(false);suspend();job?.abort();job=null;
      canvas.width=canvas.height=1;marks=[];labels=0;
    }
  }
  function focusMap(){focusNavigationTarget(canvas);}
  function choose(id){
    if(!objects.some(object=>object.id===id))return;
    selected=id;$('mwTarget').value=id;inspector();invalidate();
  }
  function reposition(next){
    camera=next;
    if(free)free=orbitToFree(camera,distance,GALACTIC_FLIGHT);
    cameraControls();
  }
  function approach(origin,offset){
    const zoom=between(Math.log10(distance/offset),0,5);
    reposition({...currentOrbit(),focus:[...origin],zoom});
  }
  const history=cameraHistory({button:$('mwBack'),capture:()=>({camera,free,distance}),
    restore:snapshot=>{({camera,free,distance}=snapshot);cameraControls();},cancel:stop});
  function arriveAtSun(){
    history.remember();
    // Ensure an offscreen first arrival uses a stable authored distance.
    firstResize=false;
    approach(galacticScale.anchor.origin,galacticScale.standOff);
    return true;
  }
  function center(object){
    history.remember();approach(object.xyz,object.anchor?3:1.75);focusMap();
  }
  function fit(){
    history.remember();distance=Math.max(35,34*height/width);
    reposition(home());focusMap();
  }
  function toggleFlight(enable){
    if(Boolean(free)===enable)return;
    history.remember();
    if(enable)free=orbitToFree(camera,distance,GALACTIC_FLIGHT);
    else{camera=currentOrbit();free=null;}
    cameraControls();focusMap();
  }
  function resetGesture(time,touch=false){
    const [a,b]=pointers.values();
    gesture=a?{camera,point:a,separation:b?span(a,b):0,touch,pinch:b&&free?flightPinch(span(a,b),time):null}:null;
  }
  function stop(){
    freeInput.release();
    const captured=[...pointers.keys()];
    pointers.clear();gesture=null;canvas.dataset.interacting='false';
    for(const id of captured)if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  }
  function suspend(){
    if(frame!==null)cancelAnimationFrame(frame);
    frame=null;stop();
  }
  function applyPinch(time){
    const delta=gesture?.pinch?.take(time);
    if(free&&delta)free=moveFree(free,[0,0,Math.sign(delta)],free.depth,Math.abs(delta),GALACTIC_FLIGHT);
  }
  function look(dx,dy){free=aimFree(free,dx,dy);invalidate();}
  function zoomBy(delta){camera=zoomSpace(camera,delta);invalidate();}
  const canStartKeys=()=>Boolean(active&&free&&!document.hidden&&focusedMapInViewport(canvas));
  const freeInput=bindFreeControls({canvas,controls:$('mwFreeControls'),listen,
    enabled:()=>Boolean(active&&seen&&free&&!document.hidden),canStartKeys,look,
    move:(axis,seconds)=>{free=moveFree(free,axis,speed(),seconds,GALACTIC_FLIGHT);},
    wake:invalidate,stop,
  });
  const scale=bindScaleControls({prefix:'mw',$,listen,normal:()=>true,translate:t,onScale});
  const immersive=bindImmersive({host:immersiveHost,stage,enter:$('mwExpand'),exit:$('mwExit'),
    tools:$('mwTools'),drawer:$('mwDrawer'),controls:[scale.controls,$('mwTargets'),$('mwSecondary'),$('mwOptions'),$('mwFreeControls')],
    listen,allowed:()=>true,cancel:stop,label:()=>t('title'),onClose:()=>onScale('leave')});

  listen(canvas,'pointerdown',event=>{
    if(event.button!==0||pointers.size>=(free&&event.pointerType!=='touch'?1:2))return;
    if(event.pointerType!=='touch'||!freeInput.moving())canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,[event.clientX,event.clientY]);moved=pointers.size>1;
    if(free&&moved)freeInput.release();
    resetGesture(event.timeStamp,event.pointerType==='touch');canvas.dataset.interacting='true';
  });
  listen(canvas,'pointermove',event=>{
    if(!gesture||!pointers.has(event.pointerId))return;
    const prior=pointers.get(event.pointerId);
    pointers.set(event.pointerId,[event.clientX,event.clientY]);
    const [a,b]=pointers.values();
    const dx=a[0]-gesture.point[0],dy=gesture.point[1]-a[1];
    moved ||= Math.hypot(dx,dy)>4;
    if(gesture.pinch)gesture.pinch.update(span(a,b));
    else if(free){
      if(moved&&gesture.touch)free=aimTouchFree(free,gesture,dx,dy);
      else if(moved)look(a[0]-prior[0],prior[1]-a[1]);
    }else if(b)camera=zoomSpace(gesture.camera,Math.log10(Math.max(1,span(a,b))/Math.max(1,gesture.separation)));
    else if(moved)camera=rotateSpace(gesture.camera,dx,dy);
    invalidate();
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,event=>{
    if(!pointers.has(event.pointerId))return;
    if(type!=='pointerup'){stop();return;}
    applyPinch(event.timeStamp);
    if(!moved&&pointers.size===1){
      const {left,top}=canvas.getBoundingClientRect();
      let nearest=null,best=Infinity;
      for(const mark of marks){
        const delta=Math.hypot(event.clientX-left-mark.x,event.clientY-top-mark.y);
        if(delta<=Math.max(12,mark.radius+4)&&delta<best){nearest=mark;best=delta;}
      }
      if(nearest)choose(nearest.id);
    }
    pointers.delete(event.pointerId);resetGesture(event.timeStamp,event.pointerType==='touch');
    if(!pointers.size)canvas.dataset.interacting='false';
    invalidate();
  });
  listen(canvas,'wheel',event=>{
    if(!focusedMapInViewport(canvas)||!isCameraInput(event)||event.shiftKey||!event.cancelable)return;
    event.preventDefault();
    if(free){
      const seconds=wheelFlightSeconds(event,height);
      free=moveFree(free,[0,0,Math.sign(seconds)],speed(),Math.abs(seconds),GALACTIC_FLIGHT);
      invalidate();
    }else{
      const unit=event.deltaMode===1?16:event.deltaMode===2?height:1;
      zoomBy(-between(event.deltaY*unit*.001,-.4,.4));
    }
  },{passive:false});
  const arrows={ArrowLeft:[-32,0],ArrowRight:[32,0],ArrowUp:[0,32],ArrowDown:[0,-32]};
  listen(canvas,'keydown',event=>{
    if(!isCameraInput(event)||freeInput.onMapKey(event))return;
    if(event.key==='Escape'){event.preventDefault();stop();focusNavigationTarget($('mwStop'));}
    else if(event.key==='Home'){event.preventDefault();fit();}
    else if(!free&&Object.hasOwn(arrows,event.key)){
      event.preventDefault();camera=rotateSpace(camera,...arrows[event.key]);invalidate();
    }else if(!free&&['+','=','-'].includes(event.key)){event.preventDefault();zoomBy(event.key==='-'?-.25:.25);}
  });

  listen($('mwOrbit'),'click',()=>toggleFlight(false));listen($('mwFree'),'click',()=>toggleFlight(true));
  listen($('mwStop'),'click',stop);
  listen($('mwBack'),'click',()=>{history.back();focusMap();});
  listen($('mwHome'),'click',fit);
  listen($('mwSun'),'click',()=>{choose('sun');center(picked());});
  listen($('mwGo'),'click',()=>center(picked()));
  listen($('mwTarget'),'change',()=>choose($('mwTarget').value));
  listen($('mwRetry'),'click',()=>void start());
  listen($('mwUnits'),'change',()=>{unit=$('mwUnits').value;inspector();cameraControls();});
  listen($('mwFreeSpeed'),'input',()=>{level=Number($('mwFreeSpeed').value);cameraControls();});
  for(const [id,pose] of [['Top','top'],['Side','side'],['Angle','angle']])listen($('mw'+id),'click',()=>{
    history.remember();reposition({...spaceCamera(pose),focus:[...currentOrbit().focus],zoom:currentOrbit().zoom});focusMap();
  });
  for(const layer of Object.keys(layers))listen($('mw_'+layer),'change',()=>{
    layers[layer]=$('mw_'+layer).checked;
    $('mwLegend').querySelector(`[data-kind="${layer}"]`).classList.toggle('is-muted',!layers[layer]);
    if(layer==='observed'&&!layers[layer]&&!picked().anchor)selected='sun';
    updateTargets();
  });
  listen(canvas,'blur',stop);listen(window,'blur',stop);
  listen(document,'visibilitychange',()=>{if(document.hidden)suspend();else invalidate();});
  const sizeObserver=new ResizeObserver(resize);sizeObserver.observe(canvas);
  const visibility=new IntersectionObserver(([entry])=>{seen=entry.isIntersecting;if(seen)invalidate();else suspend();});
  visibility.observe(canvas);
  const unsubscribe=onLanguageChange(localize);
  localize();
  return {scale,immersive,arriveAtSun,prepareArrival,setActive,cancelInput:stop,focusView:focusMap,
    inspect:()=>({active,status,selected,total:catalogue?.length??0,draws,drawMs,scheduled:frame!==null,requests:Number(Boolean(job)),
      layers:{...layers},distance,camera:{...camera},free:free?{...free}:null,unit,labels,
      registered:objects.length,canvasBytes:canvas.width*canvas.height*4,
      markers:marks.map(({id,x,y})=>({id,x,y}))}),
    dispose(){setActive(false);disposed=true;listeners.abort();sizeObserver.disconnect();visibility.disconnect();unsubscribe();root.replaceChildren();},
  };
}
