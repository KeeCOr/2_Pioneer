import React from 'react';
import wordmark from './assets/pioneer-wordmark.png';
import subtitle from './assets/pioneer-subtitle.png';
import ships from './assets/painted/fleet-harbor-v2.webp';
import './pioneer-lobby.css';

export default function PioneerLobby({save,onNew,onContinue,error}){
 const canContinue=save.kind==='valid';
 return <main className="pioneer-lobby" aria-label="파이오니어 로비">
  <div className="lobby-vessel" aria-hidden="true" style={{backgroundImage:`url(${ships})`}} />
  <section className="lobby-menu" aria-label="항해 시작 선택">
   <header className="lobby-brand"><h1><img src={wordmark} alt="Pioneer" /></h1><img src={subtitle} alt="항해와 정보의 시대" /></header>
   <p className="lobby-kicker">항해의 시작</p>
   {canContinue?<div className="lobby-save-summary"><strong>저장된 항해 기록</strong><p>{save.savedAt?new Date(save.savedAt).toLocaleString('ko-KR'):'저장 시각 없음'}</p><p>선단 {save.shipCount}척</p></div>:<p className="lobby-save-empty">{save.kind==='missing'?'저장된 항해 기록이 없습니다.':save.kind==='unavailable'?'이 기기의 저장 기록을 읽을 수 없습니다.':'이 항해 기록을 불러올 수 없습니다.'}</p>}
   <nav className="lobby-actions" aria-label="게임 시작">
    <button className={`lobby-start ${canContinue?'is-primary':'is-disabled'}`} disabled={!canContinue} onClick={onContinue}>이어하기</button>
    <button className={`lobby-start ${canContinue?'is-secondary':'is-primary'}`} onClick={onNew}>새 게임</button>
   </nav>
   {save.kind!=='missing'&&<p className="lobby-replace-note">새 게임을 시작하면 기존 항해 기록이 초기화됩니다.</p>}
   {error&&<p role="alert" className="lobby-error">{error}</p>}
  </section>
 </main>;
}
