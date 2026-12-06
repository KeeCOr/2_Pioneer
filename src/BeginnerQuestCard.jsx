import './marco-coach.css';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BEGINNER_QUESTS } from './beginnerQuest.js';
import { MARCO_TOPICS } from './marcoDialogue.js';
import { getMarcoBeats, getMarcoCue } from './marcoBeats.js';
import navigatorPortraitUrl from './assets/painted/navigator-v2/navigator.png';
import { GuideSprite } from './AnimatedSprite.jsx';

export function BeginnerQuestHint({ progress, steps, context }) {
 if(!steps.includes(progress?.step))return null;
 const text=progress.step===3?'이 창 아래쪽 판매 금액을 확인하고 판매 또는 전체 판매를 눌러보세요.':progress.step===5?(progress.reasonSaved?'거래소 아래쪽 매입으로 다음 화물을 사보세요.':'정보 시장 안 투자 이유를 적고 현재 예측과 투자 이유 저장을 눌러보세요.'):progress.step===4?(context==='market'?'첫 자금이 마련됐어요. 거래소 오른쪽 위 닫기로 돌아가서 화면 위쪽 정보 시장을 열어보세요.':'정보 구매 카드에서 출처와 신뢰도를 확인하고 소문 하나를 구해보세요.'):'예상 판매 수령액을 비교한 뒤 이 창 아래쪽 목적지 확정을 누르면 출항해요.';
 return <p className="beginner-context-hint" role="status">항해사 · {text}</p>;
}
const functionBeats=MARCO_TOPICS.flatMap(topic=>topic.answer.split(/(?<=[.!?])\s+/).filter(Boolean).map(line=>({title:topic.question,line})));
export default function BeginnerQuestCard({ progress, talkRequest=0,enabled=true,surfaceKey='',paused=false }) {
 const [open,setOpen]=useState(false),[beat,setBeat]=useState(0),[functions,setFunctions]=useState(false);
 const coachRef=useRef(null);
 const [coachHost,setCoachHost]=useState(()=>document.body);
 const [narrow,setNarrow]=useState(()=>window.innerWidth<=650);
 const mission=BEGINNER_QUESTS[progress.step], beats=getMarcoBeats(progress);
 const total=functions?functionBeats.length:beats.length,current=Math.min(beat,total-1),last=current===total-1;
 const cue=getMarcoCue(progress,surfaceKey,narrow);
 const reset=()=>{setBeat(0);setFunctions(false);};
 const openDialogue=()=>{reset();setOpen(true);};
 useEffect(()=>{const resize=()=>setNarrow(window.innerWidth<=650);window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
 useEffect(()=>{if(enabled&&!progress.legacy&&mission){setBeat(0);setFunctions(false);setOpen(true);}},[enabled,progress.step,progress.legacy,progress.departedShipId,progress.reasonSaved]);
 useEffect(()=>{if(talkRequest>0&&enabled){setBeat(0);setFunctions(false);setOpen(true);}},[talkRequest,enabled]);
 useEffect(()=>{
  if(!open||!enabled)return;
  const update=()=>{const dialogs=document.querySelectorAll('dialog[open]');setCoachHost(dialogs[dialogs.length-1]||document.body);};
  const observer=new MutationObserver(update);
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
  update();
  return()=>observer.disconnect();
 },[open,enabled]);
 useEffect(()=>{
  const coach=coachRef.current;
  if(open&&enabled&&coach&&!coach.matches(':popover-open'))coach.showPopover();
 },[open,enabled,coachHost]);
 useEffect(()=>{if(!open)return;const close=e=>{if(e.key==='Escape')setOpen(false);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[open]);
 useEffect(()=>{
  if(!enabled||!mission)return;
  const target=document.querySelector(cue.selector);target?.classList.add('marco-current-target');
  return()=>target?.classList.remove('marco-current-target');
 },[cue.selector,enabled,mission,surfaceKey]);
 const showTarget=()=>{const target=document.querySelector(cue.selector);target?.scrollIntoView({block:'nearest',inline:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});target?.focus({preventScroll:true});};
 return <section aria-label="초보 상인의 첫 항해" className="beginner-logbook beginner-compact">
  <div className="beginner-compact-row">
   <img src={navigatorPortraitUrl} alt="" width={32} height={32} className="navigator-portrait" />
   <div className="beginner-compact-copy"><span className="npc-speaker">항해사</span>{!progress.legacy&&<span className="beginner-count">{Math.min(progress.step,7)}/7</span>}<p>{mission?.title||'자유 항해'}</p></div>
   <button className="beginner-action" onClick={openDialogue}>항해사와 대화</button>
  </div>
  {open&&enabled&&createPortal(<aside ref={coachRef} popover="manual" className="marco-coach" aria-label="항해사의 플레이 안내">
   <GuideSprite row={0} line={functions?functionBeats[current].line:beats[current]} paused={paused} className="marco-coach-illustration" label="항해사 일러스트" />
   <div className="marco-coach-copy marco-speech">
    <div className="marco-coach-heading"><strong>{functions?functionBeats[current].title:'항해사'}</strong><button onClick={()=>setOpen(false)} aria-label="설명 닫기">닫기</button></div>
    <p className="marco-dialogue-line" aria-live="polite">{functions?functionBeats[current].line:beats[current]}</p>
    {!functions&&mission&&<p className="marco-button-location">지금 할 일 · {cue.location}</p>}
    <div className="marco-coach-controls">
     {current>0&&<button onClick={()=>setBeat(current-1)}>이전 대사</button>}
     {!last?<button className="coach-next" onClick={()=>setBeat(current+1)}>다음 대사</button>:functions?<button className="coach-next" onClick={reset}>현재 목표로</button>:<button className="coach-next" onClick={showTarget}>버튼 위치 보기</button>}
     <span className="marco-beat-count">{current+1}/{total}</span>
     {!functions&&last&&<button onClick={()=>{setBeat(0);setFunctions(true);}}>다른 기능 안내</button>}
    </div>
   </div>
  </aside>,coachHost)}
 </section>;
}
