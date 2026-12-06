import React, { useState } from 'react';
import { createTradePractice, getTradePracticeReport } from './tradePractice.js';

export default function TradePracticePanel({ state, onChange, onAction, onSave }) {
  const [reason, setReason] = useState('');
  const [expanded, setExpanded] = useState(Boolean(state));
  const practice = state?.version === 1 ? state : null;
  const report = getTradePracticeReport(practice?.caseId);
  return <section className="trade-practice mb-3 p-3 text-xs" aria-label="입문 정보 거래 연습">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="text-amber-100">입문 정보 거래 연습</strong>
      {practice && <button className="underline text-gray-200" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>{expanded ? '연습 접기' : '연습 펼치기'}</button>}
    </div>
    <p className="mt-1 text-gray-300">정보를 읽고 거래한 뒤, 기다림 없이 시세 변화와 손익을 확인합니다. 연습 자금은 본게임과 분리됩니다.</p>
    {!practice && <button className="beginner-action mt-2 px-3 py-2" onClick={() => { setReason(''); setExpanded(true); onChange(createTradePractice()); }}>연습 시작 · 500금</button>}
    {practice && expanded && <>
      <div className="mt-2 border-t border-amber-200/20 pt-2">
        <p className="font-bold text-white">리스본 · 양털 · 상승 예상</p>
        <p className="mt-1 text-gray-200">{report.report}</p>
        <p className="mt-1 text-amber-100">출처: {report.source} · {report.confidence}</p>
        <p className="mt-1 text-gray-300">유효 기간: 이번 연습 시장 사건까지 · 판매 수수료 10%</p>
      </div>
      <p className="mt-2 font-bold text-white">연습 자금 {practice.gold}금 · 양털 {practice.cargo}개 · 현재 단가 {practice.price}금</p>
      {practice.phase === 'decision' && <>
        <label className="mt-2 block text-amber-100" htmlFor="practice-reason">어떤 정보를 믿거나 의심하나요?</label>
        <textarea id="practice-reason" maxLength={120} rows={2} className="mt-1 w-full rounded bg-black/40 p-2 text-white" value={reason} onChange={event => setReason(event.target.value)} />
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="beginner-action px-3 py-2 disabled:opacity-40" disabled={!reason.trim()} onClick={() => onAction({ type: 'decide', choice: 'buy', reason })}>양털 1개 매입 · 100금</button>
          <button className="beginner-port-link px-2 py-2 disabled:opacity-40" disabled={!reason.trim()} onClick={() => onAction({ type: 'decide', choice: 'hold', reason })}>이번에는 관망</button>
        </div>
      </>}
      {practice.reason && <p className="mt-2 break-words text-gray-200">내 판단: {practice.reason}</p>}
      {practice.phase === 'event' && <button className="beginner-action mt-2 px-3 py-2" onClick={() => onAction({ type: 'reveal' })}>시장 사건 확인</button>}
      <div aria-live="polite">
        {['sell', 'review'].includes(practice.phase) && <p className="mt-2 text-gray-100">{practice.explanation} 예측은 {practice.forecastHit ? '적중했습니다.' : '빗나갔습니다.'}</p>}
        {practice.phase === 'sell' && <>
          <p className="mt-1 text-gray-300">가격 상승·하락만으로는 실현 손익이 아닙니다. 매각 후 수수료를 포함해 확인하세요.</p>
          <button className="beginner-action mt-2 px-3 py-2" onClick={() => onAction({ type: 'sell' })}>양털 1개 매각</button>
        </>}
        {practice.phase === 'review' && <>
          <p className="mt-2 font-bold text-white">실현 손익 {practice.profit >= 0 ? '+' : ''}{practice.profit}금</p>
          {practice.choice === 'buy' ? <p className="mt-1 text-gray-200">매입 {practice.paid}금 → 매각 수령 {practice.proceeds}금 · 판매 수수료 10% 포함</p>
            : <p className="mt-1 text-gray-200">관망으로 자금을 유지했습니다. 매입했다면 손익은 {practice.alternativeProfit >= 0 ? '+' : ''}{practice.alternativeProfit}금이었습니다.</p>}
          <p className="mt-2 text-amber-100">다음 판단: 공급 소식과 정보 출처를 함께 확인하고, 판매 수수료를 포함해 거래 규모를 정해보세요.</p>
          <button className="beginner-action mt-2 px-3 py-2" onClick={() => { setReason(''); onChange(createTradePractice(practice.caseId === 'demand' ? 'supply' : 'demand')); }}>다른 사례 연습</button>
        </>}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-gray-200">
        <button className="underline" onClick={onSave}>연습 진행 저장</button>
        <button className="underline" onClick={() => setExpanded(false)}>본게임 정보 보기</button>
      </div>
      <p className="mt-2 text-[10px] text-gray-400">학습용 두 사례입니다. 본게임의 예측 적중률·정보망·보상에는 반영되지 않습니다.</p>
    </>}
  </section>;
}
