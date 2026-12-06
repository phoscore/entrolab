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

// One modal and one native fullscreen element survive spatial scene changes.
export function createImmersiveHost(root,listen){
  const dialog=document.createElement('dialog');
  dialog.className='ex-immersive-dialog';
  const surface=document.createElement('div');
  surface.className='ex-immersive-surface';
  dialog.append(surface);root.append(dialog);
  let current=null,native=false,pending=false,scroll;

  function show(panel){
    current?.detach();
    current=panel;
    panel.attach(surface);
    dialog.setAttribute('aria-label',panel.label());
  }
  function close(restoreFocus=true){
    if(!current)return;
    const panel=current,position=scroll;
    current=null;native=false;
    panel.detach();
    const leavingFullscreen=document.fullscreenElement===surface?document.exitFullscreen().catch(()=>{}):null;
    dialog.close();
    if(!restoreFocus)return;
    const restore=()=>{
      if(current||!panel.allowed()||!panel.enter.getClientRects().length)return;
      window.scrollTo({left:position[0],top:position[1],behavior:'instant'});
      panel.enter.focus({preventScroll:true});
    };
    // Outside elements are still unfocusable until the browser has left fullscreen.
    if(leavingFullscreen)void leavingFullscreen.then(restore);
    else restore();
  }
  async function open(panel){
    if(current||pending||!panel.allowed())return;
    scroll=[window.scrollX,window.scrollY];
    show(panel);
    dialog.showModal();
    panel.exit.focus({preventScroll:true});
    if(document.fullscreenEnabled&&typeof surface.requestFullscreen==='function'&&!document.fullscreenElement){
      pending=true;
      try{
        await surface.requestFullscreen();
        if(!current&&document.fullscreenElement===surface)await document.exitFullscreen();
      }catch{
        // A denied or unsupported request leaves the viewport modal active.
      }finally{pending=false;}
    }
  }
  listen(dialog,'cancel',event=>{event.preventDefault();close();});
  listen(dialog,'keydown',event=>{
    if(current&&event.key==='Escape'&&isCameraInput(event)){
      event.preventDefault();event.stopPropagation();close();
    }
  },{capture:true});
  listen(document,'fullscreenchange',()=>{
    if(!current)return;
    if(document.fullscreenElement===surface)native=true;
    else if(native)close();
  });
  return {
    open,
    owns:panel=>current===panel,
    close(panel,restoreFocus){if(current===panel)close(restoreFocus);},
    transfer(from,to){if(current===from&&to.allowed())show(to);},
    relabel(panel){if(current===panel)dialog.setAttribute('aria-label',panel.label());},
  };
}

// Targets and controls retain their original nodes, listeners, and values.
export function bindImmersive({host,stage,enter,exit,tools,drawer,controls,listen,allowed,cancel,label}){
  enter.setAttribute('aria-haspopup','dialog');
  const home=document.createComment('immersive stage');
  stage.before(home);
  const slots=controls.map(element=>{
    const slot=document.createComment('immersive control');
    element.before(slot);
    return slot;
  });
  const settings=stage.querySelector('.ex-flight-settings');
  let settingsWereOpen;

  const panel={allowed,label,enter,exit,
    attach(surface){
      cancel();settingsWereOpen=settings.open;settings.open=true;
      stage.dataset.immersive='';
      enter.hidden=true;exit.hidden=false;tools.hidden=false;
      surface.append(stage);drawer.append(...controls);
    },
    detach(){
      cancel();tools.open=false;tools.hidden=true;exit.hidden=true;
      settings.open=settingsWereOpen;enter.hidden=!allowed();
      for(const [index,element] of controls.entries())slots[index].after(element);
      stage.removeAttribute('data-immersive');home.after(stage);
    },
    close(restoreFocus){host.close(panel,restoreFocus);},
    update(){
      if(host.owns(panel)&&!allowed())panel.close(false);
      enter.hidden=host.owns(panel)||!allowed();
      host.relabel(panel);
    },
  };
  listen(enter,'click',()=>void host.open(panel));
  listen(exit,'click',()=>panel.close());
  listen(tools,'toggle',()=>{if(host.owns(panel)&&!tools.open)cancel();});
  return panel;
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
