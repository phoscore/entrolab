import {spaceProjector} from './solar-space.mjs';
import {freeNear} from './free-camera.mjs';
import {niceStep} from './camera.mjs';
import {placeLabels,drawLabels} from './labels.mjs';
import {GALACTIC_CENTER} from './milky-way-frame.mjs';

const radians = degrees => degrees * Math.PI / 180;

// Reid's beta is zero toward the Sun and grows in the rotation direction (+Y).
const inPlane = (radius,beta)=>[-radius * Math.cos(beta),radius * Math.sin(beta),0];
const segment = ([lo,hi,kink,radius,before,after])=>{
  const azimuths = [...new Set([lo,hi,kink,...Array.from({length:Math.ceil((hi-lo)/2)},(_,i)=>lo+i*2)])].sort((a,b)=>a-b);
  return azimuths.map(beta=>{
    const pitch = radians(beta <= kink ? before : after);
    return inPlane(radius * Math.exp(-radians(beta-kink)*Math.tan(pitch)),radians(beta));
  });
};

// Reid et al. 2019, table 2. Only the listed azimuth intervals are drawn.
export const GALACTIC_ARMS = [
  {name:['Norma','Norma'],points:segment([5,54,18,4.46,-1,19.5])},
  {name:['Schild–Zentaur','Scutum–Centaurus'],points:segment([0,104,23,4.91,14.1,12.1])},
  {name:['Schütze–Kiel','Sagittarius–Carina'],points:segment([2,97,24,6.04,17.1,1])},
  {name:['Lokaler Arm','Local Arm'],points:segment([-8,34,9,8.26,11.4,11.4])},
  {name:['Perseus','Perseus'],points:segment([-23,115,40,8.87,10.3,8.7])},
  {name:['Äußerer Arm','Outer Arm'],points:segment([-16,71,18,12.24,3,9.4])},
];

const barPoint = inPlane(5,radians(29));
export const BAR_AXIS = [barPoint.map(value=>-value), barPoint];
const circle=(radius,z)=>Array.from({length:49},(_,i)=>[
  radius*Math.cos(i*Math.PI/24),radius*Math.sin(i*Math.PI/24),z,
]);
// Iso-density guides of a local exponential thin-disc model. The outer
// drawn contour is a display limit, not a physical edge.
export const DISC_GUIDES=[2.6,5.2,7.8,10.4,13].map(radius=>circle(radius,0));
export const DISC_HEIGHT_GUIDES=[circle(2.6,.3),circle(2.6,-.3)];

export const GALACTIC_FLIGHT = Object.freeze({position:128,nearMin:.001,nearMax:.15,speedMin:.001,speedMax:32});

function stripe(ctx,project,points){
  ctx.beginPath();
  let end;
  for(let i=1;i<points.length;i++){
    const clipped=project.segment(points[i-1],points[i]);
    if(!clipped){end=null;continue;}
    const [a,b]=clipped;
    if(!end||Math.abs(end.x-a.x)+Math.abs(end.y-a.y)>.01)ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    end=b;
  }
  ctx.stroke();
}

export function paintMilkyWay(ctx,{width,height,camera,free,baseDistance,objects,selected,language,layers,format}){
  const project=spaceProjector(free?{...free,nearPlane:freeNear(free,GALACTIC_FLIGHT)}:camera,width,height,baseDistance);
  ctx.clearRect(0,0,width,height);
  if(layers.illustrative){
    const center=project(GALACTIC_CENTER);
    if(center&&center.x>-width&&center.x<width*2&&center.y>-height&&center.y<height*2){
      const size=Math.max(16,Math.min(Math.max(width,height),center.pixelsPerAU*9));
      const wash=ctx.createRadialGradient(center.x,center.y,0,center.x,center.y,size);
      wash.addColorStop(0,'#8a6c5540');wash.addColorStop(.4,'#586e9534');wash.addColorStop(1,'#586e9500');
      ctx.fillStyle=wash;ctx.fillRect(0,0,width,height);
    }
  }

  const modelLabels=[];
  if(layers.modeled){
    ctx.lineWidth=1;
    ctx.strokeStyle='#749cac7a';
    ctx.setLineDash([2,4]);
    for(const ring of DISC_GUIDES)stripe(ctx,project,ring);
    ctx.strokeStyle='#749cac45';
    for(const ring of DISC_HEIGHT_GUIDES)stripe(ctx,project,ring);
    ctx.setLineDash([]);
    for(const {points,name} of GALACTIC_ARMS){
      ctx.strokeStyle='#508bc64d';ctx.lineWidth=5;stripe(ctx,project,points);
      ctx.strokeStyle='#83b9e8';ctx.lineWidth=1.35;stripe(ctx,project,points);
      const position=project(points[Math.floor(points.length*.7)]);
      if(position&&width>=400)modelLabels.push({...position,radius:1,priority:1,label:name[language]});
    }
    ctx.strokeStyle='#ccb082';ctx.lineWidth=2;ctx.setLineDash([5,4]);
    stripe(ctx,project,BAR_AXIS);ctx.setLineDash([]);
  }

  const marks=[];
  for(const object of objects){
    if(!layers.observed&&!object.anchor)continue;
    const point=project(object.xyz);
    if(!point||point.x<0||point.x>width||point.y<0||point.y>height)continue;
    const selectedMark=object.id===selected;
    const radius=object.anchor?5:selectedMark?4:2.4;
    marks.push({...point,radius,id:object.id,object,selected:selectedMark,priority:selectedMark?20:object.anchor?10:4,
      label:object.anchor||selectedMark?object.title:width>=420?object.alias:''});
  }
  marks.sort((a,b)=>b.depth-a.depth);
  for(const {x,y,radius,object,selected:isSelected} of marks){
    ctx.fillStyle=object.id==='sun'?'#ffcd79':object.anchor?'#ecf6ff':'#83e3d2c9';
    ctx.beginPath();
    if(object.anchor){
      ctx.moveTo(x,y-radius-2);ctx.lineTo(x+radius+2,y);ctx.lineTo(x,y+radius+2);ctx.lineTo(x-radius-2,y);ctx.closePath();
    }else ctx.arc(x,y,radius,0,2*Math.PI);
    ctx.fill();
    if(isSelected){ctx.strokeStyle='#e7fff5';ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,radius+4,0,2*Math.PI);ctx.stroke();}
  }
  ctx.font='12px system-ui, sans-serif';
  const labels=placeLabels([...marks.filter(m=>m.label),...modelLabels],s=>ctx.measureText(s).width,width,height,
    {bottom:height-28,limit:width<440?4:10});
  drawLabels(ctx,labels);

  const distance=free?.depth??baseDistance/10**camera.zoom;
  const pixelsPerKpc=.9*height/distance;
  const step=niceStep(Math.min(100,width*.23)/pixelsPerKpc);
  const x=14,y=height-15,length=step*pixelsPerKpc;
  ctx.strokeStyle='#a5d6d4';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x,y);ctx.lineTo(x+length,y);ctx.lineTo(x+length,y-4);ctx.stroke();
  ctx.fillStyle='#c9e6e5';ctx.fillText(format(step),x,y-8);
  return {marks,labels:labels.length};
}
