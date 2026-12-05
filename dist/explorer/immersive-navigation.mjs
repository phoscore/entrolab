import {isCameraInput, navigationButton} from './navigation.mjs';

export const immersiveCopy={
  navExpand:['Vollbild','Fullscreen'],
  navExit:['Beenden','Exit'],
  navTools:['Navigation','Navigation'],
  navGestures:['Zwei Finger: Abstand zur Orbitmitte ändern. Im Freiflug: auseinander vorwärts, zusammen rückwärts.','Two fingers: change distance to the orbit centre. In free flight, spread to move forward or pinch to move back.'],
};

export function immersiveMarkup(prefix,localize){
  return `<details class="ex-immersive-tools" id="${prefix}Tools" hidden>
    <summary ${localize}="navTools"></summary>
    <div class="ex-immersive-drawer">
      <div id="${prefix}Drawer"></div>
      <p class="ex-small" ${localize}="navGestures"></p>
    </div>
  </details>
  ${navigationButton(prefix,localize,'Exit','hidden')}`;
}

// Targets and controls retain their original nodes, listeners, and values.
export function bindImmersive({stage,enter,exit,tools,drawer,controls,listen,allowed,cancel,label}){
  const dialog=document.createElement('dialog');
  dialog.className='ex-immersive-dialog';
  enter.setAttribute('aria-haspopup','dialog');
  stage.after(dialog);
  const slots=controls.map(element=>{
    const slot=document.createComment('immersive control');
    element.before(slot);
    return slot;
  });
  let active=false,native=false,pending=false,scroll;
  const settings=stage.querySelector('.ex-flight-settings');
  let settingsWereOpen;

  function close(restoreFocus=true){
    if(!active)return;
    active=false;native=false;
    cancel();
    if(document.fullscreenElement===stage)void document.exitFullscreen().catch(()=>{});
    tools.open=false;tools.hidden=true;exit.hidden=true;
    settings.open=settingsWereOpen;
    enter.hidden=!allowed();
    for(const [index,element] of controls.entries())slots[index].after(element);
    stage.removeAttribute('data-immersive');
    dialog.before(stage);
    dialog.close();
    if(restoreFocus&&!enter.hidden){
      window.scrollTo({left:scroll[0],top:scroll[1],behavior:'instant'});
      enter.focus({preventScroll:true});
    }
  }
  async function open(){
    if(active||pending||!allowed())return;
    cancel();
    active=true;
    scroll=[window.scrollX,window.scrollY];
    settingsWereOpen=settings.open;
    settings.open=true;
    stage.dataset.immersive='';
    enter.hidden=true;exit.hidden=false;tools.hidden=false;
    dialog.append(stage);
    drawer.append(...controls);
    dialog.setAttribute('aria-label',label());
    dialog.showModal();
    exit.focus({preventScroll:true});
    if(document.fullscreenEnabled&&typeof stage.requestFullscreen==='function'&&!document.fullscreenElement){
      pending=true;
      try{
        await stage.requestFullscreen();
        if(!active&&document.fullscreenElement===stage)await document.exitFullscreen();
      }catch{
        // A denied or unsupported request leaves the viewport modal active.
      }finally{pending=false;}
    }
  }
  listen(enter,'click',()=>void open());
  listen(exit,'click',()=>close());
  listen(tools,'toggle',()=>{if(active&&!tools.open)cancel();});
  listen(dialog,'cancel',event=>{event.preventDefault();close();});
  listen(stage,'keydown',event=>{
    if(active&&event.key==='Escape'&&isCameraInput(event)){
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  },{capture:true});
  listen(document,'fullscreenchange',()=>{
    if(!active)return;
    if(document.fullscreenElement===stage)native=true;
    else if(native)close();
  });
  return {close,update(){
    if(active&&!allowed())close(false);
    enter.hidden=active||!allowed();
  }};
}

// Keep A3's displacement-based gain, but apply only the change since
// the last sample so the pitch clamp never stores overshoot.
export function touchLook(gesture,dx,dy){
  const gain=.38+.38*Math.min(1,Math.hypot(dx,dy)/160);
  const x=dx*gain,y=dy*gain;
  const [previousX,previousY]=gesture.lookOffset??[0,0];
  gesture.lookOffset=[x,y];
  return [x-previousX,y-previousY];
}

export function wheelFlightSeconds(event,height){
  // Normalize pixel, line and page input, limiting one event's travel.
  const scale=event.deltaMode===1?16:event.deltaMode===2?height:1;
  return Math.max(-.25,Math.min(.25,-event.deltaY*scale*.002));
}

// Consume the newest span on draw or normal release. Two fingers sliding
// together do not spend the budget on each intermediate position in a touch packet.
export function flightPinch(span,time){
  let pending=null,credit=.055;
  return {
    update(next){pending=next;},
    take(now){
      if(pending===null)return 0;
      credit=Math.min(.09,credit+.0035*Math.max(0,now-time));
      const delta=Math.log(Math.max(24,pending)/Math.max(24,span));
      const step=Math.max(-credit,Math.min(credit,delta));
      credit-=Math.abs(step);
      span=pending;time=now;pending=null;
      return step*.55;
    },
  };
}
