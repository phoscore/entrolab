import {GALACTIC_SUN} from './milky-way-frame.mjs';
import {focusNavigationTarget} from './navigation.mjs';

const sun = Object.freeze({id:'sun', origin:Object.freeze([0,0,0])});
export const solarScale = Object.freeze({id:'solar', anchor:sun, unit:'AU', standOff:1.5,
  neighbors:Object.freeze(['neighborhood']), link:'scaleSolar', arrival:'scaleSolarArrival', context:'scaleSolarContext'});
export const stellarScale = Object.freeze({id:'neighborhood', anchor:sun, unit:'pc', standOff:10,
  neighbors:Object.freeze(['solar','milkyWay']), link:'scaleNeighborhood', arrival:'scaleNeighborhoodArrival', context:'scaleNeighborhoodContext'});
export const galacticScale = Object.freeze({id:'milkyWay', anchor:Object.freeze({id:sun.id,origin:GALACTIC_SUN}),
  unit:'kpc', standOff:19, neighbors:Object.freeze(['neighborhood']),
  link:'scaleMilkyWay', arrival:'scaleMilkyWayArrival', context:'scaleMilkyWayContext'});
const spatialScales = {solar:solarScale,neighborhood:stellarScale,milkyWay:galacticScale};

export const scaleCopy = {
  scaleSolar:['Zum Sonnensystem','To the Solar System'],
  scaleNeighborhood:['Zur Sonnenumgebung','To the Stellar Neighborhood'],
  scaleMilkyWay:['Zur Milchstraße','To the Milky Way'],
  scaleMilkyWayArrival:['Milchstraße · Blick auf die Sonne','Milky Way · View of the Sun'],
  scaleMilkyWayContext:['Milchstraße · galaktozentrisch · statische Karte','Milky Way · Galactocentric · static map'],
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

export function scaleMarkup(prefix, attribute, scene) {
  const links=spatialScales[scene].neighbors.map((target,i)=>
    `<button id="${prefix}Scale${i===0?'Go':'Outer'}" type="button" data-scale-target="${target}" ${attribute}="${spatialScales[target].link}"></button>`).join('');
  return `<div class="ex-scale-controls" id="${prefix}ScaleControls" hidden>
    ${links}
    <button id="${prefix}ScaleBack" type="button" ${attribute}="scaleBack" hidden></button>
    <button id="${prefix}ScaleCancel" type="button" ${attribute}="scaleCancel" hidden></button>
    <p id="${prefix}ScaleStatus" class="ex-small" role="status" hidden></p>
  </div>`;
}

export function bindScaleControls({prefix, $, listen, normal, translate, onScale}) {
  const controls = $(prefix+'ScaleControls');
  const links = Array.from(controls.querySelectorAll('[data-scale-target]'));
  const back = $(prefix+'ScaleBack'), cancel = $(prefix+'ScaleCancel');
  const status = $(prefix+'ScaleStatus');
  let state = {};
  function update(next = state) {
    state = next;
    controls.hidden = !normal() && !state.canReturn;
    for(const link of links){link.hidden=!normal();link.disabled=Boolean(state.pending);}
    back.disabled = Boolean(state.pending);
    back.hidden = !state.canReturn;
    cancel.hidden = !state.pending;
    status.hidden = !state.message;
    const message = state.message ? translate(state.message) : '';
    if (status.textContent !== message) status.textContent = message;
  }
  for(const link of links)listen(link,'click',()=>onScale('go',link.dataset.scaleTarget));
  listen(back,'click',()=>onScale('back'));
  listen(cancel,'click',()=>onScale('cancel'));
  return {controls, update, focus(action,target) {
    const link=links.find(item=>item.dataset.scaleTarget===target)??links[0];
    focusNavigationTarget(action==='back' ? back : action==='cancel' ? cancel : link);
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
