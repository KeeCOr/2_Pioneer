import React, { useEffect, useRef } from 'react';
import { interpolateVessel } from './voyageMotion.js';
import { seaStyle, wakeStyle, wakeOpacity } from './seaPresentation.js';
import landUrl from './assets/map/world-landmasses.png';

// Visual effects only; all navigation and trade state stays in App.
export default function VoyageAtmosphere({ width, height, ships, shipTypes={}, view, selectedId, paused, weatherId, mapRef }) {
 const canvasRef=useRef(null), latest=useRef(null), motion=useRef(new Map());
 latest.current={ships,shipTypes,view,selectedId,paused,weatherId};
 useEffect(()=>{
  const now=performance.now(),ids=new Set(ships.map(s=>s.id));
  for(const id of motion.current.keys())if(!ids.has(id))motion.current.delete(id);
  for(const ship of ships){
   const old=motion.current.get(ship.id),pose=old?interpolateVessel(old.from,old.to,now-old.at):ship;
   const jump=!old||Math.hypot(pose.x-ship.x,pose.y-ship.y)>3;
   motion.current.set(ship.id,{from:jump?ship:pose,to:ship,at:now,trail:jump?[]:old.trail});
  }
 },[ships]);
 useEffect(()=>{
  const canvas=canvasRef.current,dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));
  const ctx=canvas.getContext('2d'),mask=document.createElement('canvas'),land=new Image();let ready=false;
  land.onload=()=>{mask.width=land.naturalWidth;mask.height=land.naturalHeight;
   const m=mask.getContext('2d',{willReadFrequently:true});m.drawImage(land,0,0);
   const pixels=m.getImageData(0,0,mask.width,mask.height);
   for(let i=3;i<pixels.data.length;i+=4)pixels.data[i]=pixels.data[i]>24?255:0;
   m.putImageData(pixels,0,0);ready=true;};land.src=landUrl;
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame,last=0,phase=0,alive=true;
  const draw=now=>{
   if(!alive)return;frame=requestAnimationFrame(draw);
   if(now-last<33||document.hidden)return;
   const elapsed=Math.min(100,now-(last||now));last=now;
   const state=latest.current,still=preference.matches||state.paused;
   if(!still)phase+=elapsed/1000;
   const {x:vx,y:vy,zoom}=state.view;
   const ws=p=>({x:vx+p.x/100*width*zoom,y:vy+p.y/100*height*zoom});
   const selected=state.ships.find(s=>s.id===state.selectedId),sea=seaStyle(state.weatherId,selected?.y);
   ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
   ctx.fillStyle='rgba('+sea.tint+',.14)';ctx.fillRect(0,0,width,height);
   // Broad wave groups, smaller broken crests, then sparse sun glints.
   // World anchoring prevents waves from sliding across land when the camera moves.
   for(let layer=0;layer<3;layer++)for(let i=0;i<(layer===0?28:layer===1?95:72);i++){
    const wx=(i*37.719+layer*11+phase*sea.drift*.025)%105-2.5;
    const wy=(i*23.317+layer*7)%103-1.5;
    const p=ws({x:wx,y:wy});
    if(p.x < -150||p.x>width+100||p.y < -50||p.y>height+50)continue;
    const shimmer=.5+.5*Math.sin(phase*(layer===2?1.1:.45)+i*2.17);
    const len=layer===0?100:layer===1?30+i%27:3+i%7;
    ctx.strokeStyle=layer===0?'rgba(9,48,73,.13)':'rgba(205,235,221,'+(layer===1?.035+shimmer*.065:.04+shimmer*.14)+')';
    ctx.lineWidth=layer===0?10:layer===1?1.1:.8;
    ctx.lineCap='round';ctx.beginPath();ctx.moveTo(p.x,p.y);
    ctx.bezierCurveTo(p.x+len*.3,p.y-3,p.x+len*.7,p.y+3,p.x+len,p.y);ctx.stroke();
   }
   let wakeCount=0;
   for(const ship of state.ships){
    const track=motion.current.get(ship.id);if(!track)continue;
    const pose=still?ship:interpolateVessel(track.from,track.to,now-track.at),p=ws(pose);
    const node=mapRef.current?.querySelector('[data-voyage-ship="'+ship.id+'"]');
    if(ship.isMoving&&node){node.style.left=p.x+'px';node.style.top=p.y+'px';}
    const type=state.shipTypes[ship.type]||{};
    const speed=Math.hypot(track.to.x-track.from.x,track.to.y-track.from.y)/.3;
    const wake=wakeStyle(type.baseCapacity,speed);
    if(!still&&ship.isMoving){const tail=track.trail.at(-1);
     if(!tail||Math.hypot(tail.x-pose.x,tail.y-pose.y)>.005)track.trail.push({...pose,time:phase});}
    track.trail=track.trail.filter(t=>phase-t.time<wake.lifetime).slice(-80);
    // Persist the historical path after stopping and fade it in simulation time.
    for(let i=1;i<track.trail.length;i++){
     const a=ws(track.trail[i-1]),b=ws(track.trail[i]);
     const fade=wakeOpacity(phase-track.trail[i].time,wake.lifetime);
     ctx.strokeStyle='rgba(199,232,218,'+fade*.17+')';ctx.lineWidth=(2+(1-fade)*wake.beam)*Math.min(1.5,zoom);
     ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();wakeCount++;
    }
    if(!ship.isMoving)continue;
    const angle=Math.atan2((ship.targetY-ship.y)*height,(ship.targetX-ship.x)*width);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
    const beam=wake.beam,alpha=(ship.id===state.selectedId?1:.7)*wake.strength;
    // Bow pressure wave, hull-side foam, and widening stern wash are distinct.
    for(const side of [-1,1]){
     ctx.strokeStyle='rgba(229,243,224,'+alpha+')';ctx.lineWidth=1.8;
     ctx.beginPath();ctx.moveTo(14,0);ctx.quadraticCurveTo(11,beam*side,0,(beam+3)*side);ctx.stroke();
     ctx.strokeStyle='rgba(214,239,222,'+alpha*.7+')';ctx.lineWidth=2.5;
     ctx.beginPath();ctx.moveTo(1,(beam+3)*side);ctx.quadraticCurveTo(-10,(beam+6)*side,-22,beam*side);ctx.stroke();
     for(let k=0;k<9;k++){
      const x=-20-k*wake.length/9,spread=beam+k*1.8;
      const flutter=still?0:Math.sin(phase*2-k*.7)*1.3;
      ctx.strokeStyle='rgba(214,239,222,'+alpha*(1-k/10)*sea.foam+')';ctx.lineWidth=1+k*.25;
      ctx.beginPath();ctx.moveTo(x,(spread+flutter)*side);ctx.lineTo(x-7,(spread+2+flutter)*side);ctx.stroke();
     }
    }
    ctx.restore();
   }
   if(ready){ctx.globalCompositeOperation='destination-out';ctx.drawImage(mask,vx,vy,width*zoom,height*zoom);ctx.globalCompositeOperation='source-over';}
   canvas.dataset.wakeSegments=String(wakeCount);canvas.dataset.seaState=sea.rough?'rough':'calm';
  };
  frame=requestAnimationFrame(draw);
  return()=>{alive=false;cancelAnimationFrame(frame);land.onload=null;};
 },[width,height,mapRef]);
 return <canvas ref={canvasRef} className="voyage-atmosphere" aria-hidden="true" />;
}
