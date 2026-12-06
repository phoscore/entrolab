import {focusNavigationTarget} from './navigation.mjs';

const sun = Object.freeze({id:'sun', origin:Object.freeze([0,0,0])});
export const solarScale = Object.freeze({id:'solar', anchor:sun, unit:'AU', standOff:1.5});
export const stellarScale = Object.freeze({id:'neighborhood', anchor:sun, unit:'pc', standOff:10});

export const scaleCopy = {
  scaleSolar:['Zum Sonnensystem','To the Solar System'],
  scaleNeighborhood:['Zur Sonnenumgebung','To the Stellar Neighborhood'],
  scaleBack:['Zur vorherigen 3D-Ansicht','Back to the previous 3D view'],
  scaleLoading:['Ansicht wird geladen …','Loading view…'],
  scaleCancel:['Wechsel abbrechen','Cancel switch'],
  scaleError:['Ansicht konnte nicht geladen werden. Versuche es erneut.','Could not load the view. Try again.'],
  scaleModuleError:['Ansicht konnte nicht geladen werden. Versuche es erneut oder lade die Seite neu.','Could not load the view. Try again or reload the page.'],
  scaleSolarContext:['3D-Sonnensystem · J2000-Ekliptik · Modellzeit TDB','3D Solar System · J2000 ecliptic · TDB model time'],
  scaleNeighborhoodContext:['Stellare Sonnenumgebung · statische Karte · Gaia J2016.0','Stellar Neighborhood · static map · Gaia J2016.0'],
  scaleSolarArrival:['3D-Sonnensystem · Blick auf die Sonne','3D Solar System · View of the Sun'],
  scaleNeighborhoodArrival:['Stellare Sonnenumgebung · Blick zur Sonne','Stellar Neighborhood · View toward the Sun'],
  scaleRestored:['Vorherige Ansicht wiederhergestellt','Previous view restored'],
};

export function scaleMarkup(prefix, attribute, destination) {
  return `<div class="ex-scale-controls" id="${prefix}ScaleControls" hidden>
    <button id="${prefix}ScaleGo" type="button" ${attribute}="${destination}"></button>
    <button id="${prefix}ScaleBack" type="button" ${attribute}="scaleBack" hidden></button>
    <button id="${prefix}ScaleCancel" type="button" ${attribute}="scaleCancel" hidden></button>
    <p id="${prefix}ScaleStatus" class="ex-small" role="status" hidden></p>
  </div>`;
}

export function bindScaleControls({prefix, $, listen, normal, translate, onScale}) {
  const controls = $(prefix+'ScaleControls');
  const go = $(prefix+'ScaleGo'), back = $(prefix+'ScaleBack'), cancel = $(prefix+'ScaleCancel');
  const status = $(prefix+'ScaleStatus');
  let state = {};
  function update(next = state) {
    state = next;
    controls.hidden = !normal() && !state.canReturn;
    go.hidden = !normal();
    go.disabled = back.disabled = Boolean(state.pending);
    back.hidden = !state.canReturn;
    cancel.hidden = !state.pending;
    status.hidden = !state.message;
    const message = state.message ? translate(state.message) : '';
    if (status.textContent !== message) status.textContent = message;
  }
  listen(go,'click',()=>onScale('go'));
  listen(back,'click',()=>onScale('back'));
  listen(cancel,'click',()=>onScale('cancel'));
  return {controls, update, focus(action) {
    focusNavigationTarget(action==='back' ? back : action==='cancel' ? cancel : go);
  }};
}

// Keep DOM lookups and localization valid while the existing stage is in the shared dialog.
export function sceneElements(root, stage) {
  const elements = new Map(Array.from(root.querySelectorAll('[id]'),element=>[element.id,element]));
  return {
    byId:id=>elements.get(id),
    localized:selector=>root.contains(stage) ? root.querySelectorAll(selector) :
      [...root.querySelectorAll(selector),...stage.querySelectorAll(selector)],
  };
}
