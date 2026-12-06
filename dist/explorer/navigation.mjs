export const navigationCopy={
  navControls:['Kameranavigation','Camera navigation'],
  navOrbit:['Orbit','Orbit'],
  navFree:['Freiflug','Free flight'],
  navStop:['Stopp','Stop'],
  navBack:['Kamera zurück','Camera back'],
  navHome:['Übersicht','Home'],
  navGo:['Zum Objekt','Go to object'],
  navSlower:['Langsamer','Slower'],
  navFaster:['Schneller','Faster'],
  navDistance:['Kameraabstand','Camera distance'],
  realSecond:['pro realer Sekunde','per real second'],
};

export function navigationButton(prefix,localize,action,attributes=''){
  return `<button id="${prefix}${action}" type="button" ${localize}="nav${action}" ${attributes}></button>`;
}

// One camera checkpoint per scene. Selections, clocks and catalogue state belong to the host.
export function cameraHistory({button,capture,restore,cancel}){
  let previous=null;
  function clear(){
    previous=null;
    button.disabled=true;
  }
  clear();
  return {
    clear,
    remember(){
      cancel();
      previous=capture();
      button.disabled=false;
    },
    back(){
      if(!previous)return;
      cancel();
      const checkpoint=previous;
      clear();
      restore(checkpoint);
    },
  };
}

export const separation=(position,target)=>Math.hypot(...position.map((value,i)=>value-target[i]));

export function isCameraInput(event){
  return !event.defaultPrevented&&!event.isComposing&&!event.altKey&&!event.ctrlKey&&!event.metaKey;
}

// The viewport can move before IntersectionObserver delivers its next sample.
export function focusedMapInViewport(canvas){
  if(document.activeElement!==canvas)return false;
  const {left,right,top,bottom,width,height}=canvas.getBoundingClientRect();
  const viewport=window.visualViewport;
  const x=viewport?.offsetLeft??0,y=viewport?.offsetTop??0;
  return width>0&&height>0&&right>x&&bottom>y&&
    left<x+(viewport?.width??window.innerWidth)&&top<y+(viewport?.height??window.innerHeight);
}

// Keep the control in view without re-centering a canvas that's already usable.
export function focusNavigationTarget(target){
  target.focus({preventScroll:true});
  const rect=target.getBoundingClientRect();
  const top=window.visualViewport?.offsetTop??0;
  const height=window.visualViewport?.height??window.innerHeight;
  const minimum=Math.min(128,rect.height,height);
  const below=rect.top+minimum-(top+height);
  const above=rect.bottom-minimum-top;
  if(below>0)window.scrollBy({top:Math.ceil(below),behavior:'instant'});
  else if(above<0)window.scrollBy({top:Math.floor(above),behavior:'instant'});
}
