import React from 'react';
import HarborScene from './HarborScene.jsx';
import { ShipSprite } from './AnimatedSprite.jsx';
import { GuideSprite } from './AnimatedSprite.jsx';

export default function HarborArrival({ portName, shipName, cargoCount, illustration, region, shipType, inline = false, onMarket, onClose, paused=false }) {
  return <section className={`harbor-arrival ${inline ? 'is-inline' : 'is-floating'}`} aria-label="항구 도착 안내" role="status" data-sprites-paused={paused}>
    <div className="harbor-arrival-art arrival-depth" aria-hidden="true"><HarborScene region={region} className="arrival-harbor-backdrop" /><span className="arrival-water" /><span className="arrival-port-silhouette">{illustration}</span><ShipSprite type={shipType} paused={paused} className="arrival-foreground-ship" /></div>
    <div className="harbor-arrival-copy"><strong>{portName} 입항</strong><p>{shipName} · {cargoCount > 0 ? `화물 ${cargoCount}개를 싣고 도착` : '빈 화물칸으로 도착'}</p>
      <div className="arrival-marco"><GuideSprite row={0} line={`${shipName}:${portName}`} paused={paused} label="항해사" className="arrival-marco-sprite" /><p>항해사 · {cargoCount > 0 ? '무사히 도착했어요. 시세와 수수료를 보고 판매를 결정해 보세요.' : '다음 항해를 준비해 볼까요? 항구 시세부터 살펴보죠.'}</p></div>
      {!inline && <button onClick={onMarket}>도착한 배의 거래소 보기</button>}
    </div>
    <button className="arrival-dismiss" aria-label="입항 안내 닫기" onClick={onClose}>닫기</button>
  </section>;
}
