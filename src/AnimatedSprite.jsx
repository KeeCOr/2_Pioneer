import React, { useEffect, useState } from 'react';
import shipsUrl from './assets/painted/animation-v1/ships.png';
import crewUrl from './assets/painted/animation-v1/crew.png';
import navigatorUrl from './assets/painted/navigator-v2/navigator-sprites.png';
import './animated-sprites.css';

export function SpriteVisibility() {
 useEffect(()=>{
  const update=()=>document.documentElement.classList.toggle('sprites-hidden',document.hidden);
  document.addEventListener('visibilitychange',update);update();
  return()=>{document.removeEventListener('visibilitychange',update);document.documentElement.classList.remove('sprites-hidden');};
 },[]);
 return null;
}

export const SHIP_SPRITE_ROWS = { rowboat:0, sloop:1, caravel:2, brigantine:3, galley:4, dhow:5, merchant:6, fluyt:7, junk:8, galleon:9, frigate:10 };

// CSS switches between actual painted frames; no interpolated image warping.
export function ShipSprite({ type, moving=false, paused=false, className='', label='' }) {
 const row=SHIP_SPRITE_ROWS[type]??0;
 return <span role="img" aria-label={label} data-sprite="ship" data-moving={moving} data-paused={paused}
  className={`painted-sprite sailing-sprite ${className}`} style={{backgroundImage:`url(${shipsUrl})`,backgroundPositionY:`${row*10}%`,animationPlayState:paused?'paused':undefined}} />;
}

export function CrewSprite({ row=0, line='', paused=false, className='', label='', atlas=crewUrl, rows=3 }) {
 const [speaking,setSpeaking]=useState(false);
 useEffect(()=>setSpeaking(Boolean(line)),[line]);
 useEffect(()=>{
  if(!speaking||paused)return;
  const timer=setTimeout(()=>setSpeaking(false),1800);
  return()=>clearTimeout(timer);
 },[line,speaking,paused]);
 return <span role="img" aria-label={label} data-sprite="crew" data-speaking={speaking} data-paused={paused}
  className={`painted-sprite crew-sprite ${className}`} style={{backgroundImage:`url(${atlas})`,backgroundSize:`400% ${rows*100}%`,...(rows===1?{aspectRatio:'3 / 4',height:'auto'}:{}),backgroundPositionY:`${rows>1?Math.max(0,Math.min(rows-1,row))*100/(rows-1):0}%`,animationPlayState:paused?'paused':undefined}} />;
}

export function GuideSprite(props) {
 return <CrewSprite {...props} atlas={navigatorUrl} rows={1} row={0} />;
}
