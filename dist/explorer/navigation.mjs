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
