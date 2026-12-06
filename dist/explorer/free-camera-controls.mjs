import {isCameraInput,navigationButton} from './navigation.mjs';

const motionKeys={KeyA:[-1,0,0],KeyD:[1,0,0],KeyQ:[0,-1,0],KeyE:[0,1,0],KeyW:[0,0,1],KeyS:[0,0,-1]};
// The camera looks opposite its outward basis vector. Keyboard aim follows the screen axes.
const lookKeys={ArrowLeft:[25,0],ArrowRight:[-25,0],ArrowUp:[0,-25],ArrowDown:[0,25]};

export const freeCopy={
  freeMode:['Freie Kamera','Free camera'],
  freeSpeed:['Bewegungstempo','Movement speed'],
  freeLeft:['Links','Left'],freeRight:['Rechts','Right'],
  freeUp:['Aufwärts','Up'],freeDown:['Abwärts','Down'],
  freeForward:['Vorwärts','Forward'],freeBack:['Rückwärts','Back'],
  freeHelp:['Zum Umsehen die Karte ziehen. Eine Richtung gedrückt halten, um zu fliegen. Bei Kartenfokus: Pfeiltasten zum Umsehen (mit Umschalt feiner), WASD und Q/E zum Fliegen, Esc zum Stoppen.','Drag the map to look around. Hold a direction to fly. With the map focused, use arrows to look (hold Shift for finer steps), WASD and Q/E to fly, and Esc to stop.'],
  freeControls:['Flugsteuerung','Flight controls'],
  freePilotHelp:['Mit einem Finger umsehen. Zwei Finger auseinanderziehen zum Vorwärtsfliegen, zusammenziehen zum Rückwärtsfliegen. Richtungstasten unter „Flugsteuerung“ gedrückt halten. Bei Kartenfokus: Mausrad vor/zurück zum Fliegen, Pfeiltasten zum Umsehen (mit Umschalt feiner), WASD und Q/E zum Fliegen, Esc zum Stoppen.','Drag with one finger to look around. Spread two fingers to move forward or pinch to move back. Hold a direction under “Flight controls”. With the map focused, scroll up or down to fly forward or back, use arrows to look (hold Shift for finer steps), WASD and Q/E to fly, and Esc to stop.'],
};

export function freeControlsMarkup(prefix,localize){
  return `<section class="ex-free" id="${prefix}FreeControls" hidden>
    <details class="ex-flight-settings"${matchMedia('(max-width:760px), (pointer:coarse)').matches?'':' open'}>
    <summary ${localize}="freeControls"></summary>
    <div class="ex-free-speed">
      <label for="${prefix}FreeSpeed" ${localize}="freeSpeed"></label>
      <input id="${prefix}FreeSpeed" type="range" min="-8" max="8" step=".25" value="0">
      <output id="${prefix}FreeSpeedText" for="${prefix}FreeSpeed"></output>
      <div class="ex-free-fine">
        ${navigationButton(prefix,localize,'Slower','data-free-step="-0.25"')}
        ${navigationButton(prefix,localize,'Faster','data-free-step="0.25"')}
      </div>
    </div>
    <div class="ex-free-axis">
      ${[['KeyA','freeLeft'],['KeyW','freeForward'],['KeyD','freeRight'],['KeyQ','freeDown'],['KeyS','freeBack'],['KeyE','freeUp']]
        .map(([code,key])=>`<button type="button" data-free-direction="${code}" ${localize}="${key}"></button>`).join('')}
    </div>
    </details>
  </section>`;
}

export function bindFreeControls({canvas,controls,listen,enabled,canStartKeys,look,move,wake,stop}){
  const keys=new Set(), pointers=new Map();
  let last=null;
  const release=()=>{
    keys.clear();
    const captured=[...pointers];
    pointers.clear();
    for(const [id,{button}] of captured)if(button.hasPointerCapture(id))button.releasePointerCapture(id);
    last=null;
  };
  function onMapKey(event){
    const motion=motionKeys[event.code], angles=lookKeys[event.key];
    if((!motion&&!angles)||(!enabled()&&!canStartKeys()))return false;
    if(motion){
      event.preventDefault();
      if(!event.repeat||keys.has(event.code)){keys.add(event.code);wake();}
      return true;
    }
    event.preventDefault();
    const scale=event.shiftKey ? .25 : 1;
    look(angles[0]*scale,angles[1]*scale);return true;
  }
  listen(canvas,'keyup',event=>{
    if(keys.delete(event.code)&&isCameraInput(event))event.preventDefault();
  });
  listen(canvas,'blur',()=>{
    keys.clear();
    if(!pointers.size)last=null;
  });
  listen(controls,'focusout',event=>{if(!controls.contains(event.relatedTarget))release();});
  listen(controls,'keydown',event=>{
    if(event.key==='Escape'&&isCameraInput(event)){event.preventDefault();stop();}
  });
  const settings=controls.querySelector('details');
  listen(settings,'toggle',()=>{if(!settings.open)release();});
  const speed=controls.querySelector('input[type=range]');
  for(const button of controls.querySelectorAll('[data-free-step]'))listen(button,'click',()=>{
    const before=speed.value;
    const step=Number(button.dataset.freeStep);
    if(step>0)speed.stepUp();else speed.stepDown();
    if(before!==speed.value)speed.dispatchEvent(new Event('input'));
  });
  for(const button of controls.querySelectorAll('[data-free-direction]')){
    const axis=motionKeys[button.dataset.freeDirection];
    listen(button,'pointerdown',event=>{
      if(!enabled()||event.button!==0)return;
      event.preventDefault();
      if(event.pointerType!=='touch')button.focus({preventScroll:true});
      pointers.set(event.pointerId,{axis,button});
      button.setPointerCapture(event.pointerId);
      wake();
    });
    listen(button,'pointercancel',stop);
    listen(button,'lostpointercapture',event=>{if(pointers.has(event.pointerId))stop();});
    listen(button,'pointerup',event=>{
      pointers.delete(event.pointerId);
      if(!keys.size&&!pointers.size)last=null;
    });
    listen(button,'click',event=>{
      if(enabled()&&event.detail===0){move(axis,.2);wake();}
    });
  }
  const moving=()=>keys.size>0||pointers.size>0;
  return {release,onMapKey,moving,tick(time){
    if(!enabled()||!moving()){last=null;return;}
    const seconds=last===null?0:Math.min(.08,Math.max(0,time-last)/1000);
    last=time;
    const combined=[0,0,0];
    const add=axis=>axis.forEach((value,i)=>{combined[i]+=value;});
    for(const key of keys)add(motionKeys[key]);
    for(const {axis} of pointers.values())add(axis);
    if(seconds&&combined.some(Boolean))move(combined,seconds);
  }};
}
