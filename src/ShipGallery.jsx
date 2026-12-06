import React, { useEffect, useRef, useState } from 'react';
import { getShipComparison } from './harborPresentation.js';

export default function ShipGallery({ mode, onMode, ships, types, saleTypes, currentShip, gold, portName, renderShip, renderGold, onSelect, onBuy, onClose }) {
  const [previewKey, setPreviewKey] = useState(mode === 'owned' ? String(currentShip?.id) : saleTypes[0]);
  const root = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    root.current?.querySelector('button')?.focus();
    return () => opener?.isConnected && opener.focus();
  }, []);
  const entries = mode === 'owned'
    ? ships.map(ship => ({ key: String(ship.id), type: ship.type, name: ship.name, ship }))
    : saleTypes.map(type => ({ key: type, type, name: types[type].name }));
  const preview = entries.find(entry => entry.key === previewKey) || entries[0];
  const type = preview && types[preview.type];
  const reference = types[currentShip?.type || 'rowboat'];
  const onKeyDown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
    if (event.key !== 'Tab') return;
    const buttons = [...root.current.querySelectorAll('button:not([disabled])')];
    const first = buttons[0], last = buttons.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  return <div className="ship-gallery-backdrop" onClick={onClose}>
    <section className="ship-gallery" role="dialog" aria-modal="true" aria-labelledby="ship-gallery-title" ref={root} onClick={event => event.stopPropagation()} onKeyDown={onKeyDown}>
      <header className="ship-gallery-heading"><h2 id="ship-gallery-title">선박 선택</h2><button onClick={onClose} aria-label="선박 선택 닫기">닫기</button></header>
      <div className="ship-gallery-tabs" role="group" aria-label="선박 목록">
        <button aria-pressed={mode === 'owned'} onClick={() => { onMode('owned'); setPreviewKey(String(currentShip?.id)); }}>보유 선박 · {ships.length}</button>
        <button aria-pressed={mode === 'buy'} onClick={() => { onMode('buy'); setPreviewKey(saleTypes[0]); }}>항구 조선소</button>
        <span>보유 {renderGold(gold)}</span>
      </div>
      {preview ? <div className="ship-gallery-layout">
        <div className="ship-gallery-detail">
          <div className="ship-showcase" key={preview.key + mode}><span className="showcase-water" aria-hidden="true" />{renderShip(preview.type, 'gallery-ship-art')}<span className="showcase-caption">{mode === 'owned' ? '나의 선박' : portName+' 조선소'} · {type.name}</span></div><div className="ship-gallery-highlights" aria-label="선박 핵심 성능"><span>적재량<strong>{type.baseCapacity}</strong></span><span>속도 지수<strong>{Math.round(type.baseSpeed/.014*100)}</strong></span><span>승무원 정원<strong>{type.maxCrew}명</strong></span></div>
          <h3>{preview.name}</h3><p className="ship-gallery-description">{type.desc}</p>
          {preview.ship && <p className="ship-gallery-status">{preview.ship.isMoving ? '항해 중' : '정박 중'} · 화물 {Object.values(preview.ship.cargo).reduce((sum, n) => sum + n, 0)}개 · 연료 {Math.floor(preview.ship.fuel ?? 100)}% · 내구 {Math.floor(preview.ship.hull ?? 100)}%</p>}
          <div className="ship-comparison" aria-label="선박 성능 비교">
            <p>현재 선택한 {reference.name}의 기본 성능과 비교</p>
            {getShipComparison(type, reference).map(row => <div key={row.label}><span>{row.label}</span><strong>{row.value}</strong><span className={row.delta > 0 ? 'gain' : row.delta < 0 ? 'loss' : ''}>{row.delta === 0 ? '동일' : `${row.delta > 0 ? '+' : ''}${row.delta}`}</span></div>)}
            <small>통통배 속도 = 100 · 선원·강화·날씨 효과 제외</small>
          </div>
          {mode === 'owned'
            ? <button className="gallery-confirm" onClick={() => onSelect(preview.ship.id)}>이 배 선택</button>
            : <div className="ship-purchase"><div>건조 비용 {renderGold(type.cost)}</div><p>구입 후 세금 레벨 +1 · 승무원은 별도 배치해야 출항할 수 있습니다.</p><button className="gallery-confirm" disabled={gold < type.cost} onClick={() => onBuy(preview.type)}>선박 구입</button>{gold < type.cost && <p role="status">{(type.cost - gold).toLocaleString()}금이 더 필요합니다.</p>}</div>}
        </div>
        <div className="ship-gallery-list" aria-label={mode === 'owned' ? '보유 선박 미리보기' : '구입 선박 미리보기'}>
          <p>{mode === 'owned' ? '배를 눌러 먼저 살펴보세요.' : `${portName}에서 건조 가능`}</p>
          {entries.map(entry => <button key={entry.key} aria-pressed={entry.key === preview.key} onClick={() => setPreviewKey(entry.key)}>{renderShip(entry.type, 'gallery-list-art')}<span><strong>{entry.name}</strong><small>{mode === 'owned' ? types[entry.type].name : `${types[entry.type].baseCapacity} 적재 · ${types[entry.type].cost.toLocaleString()}금`}</small></span></button>)}
        </div>
      </div> : <p className="ship-gallery-empty">항구에 정박하면 그곳 조선소의 선박을 살펴볼 수 있습니다.</p>}
    </section>
  </div>;
}
