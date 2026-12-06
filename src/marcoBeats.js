// Reading a line never substitutes for an actual trade or departure.
export function getMarcoBeats(progress = { step: 0 }) {
 if(progress.step===2&&progress.departedShipId!=null)return ['출항했군요. 배가 고른 항로를 따라 이동 중이에요.','지도 위쪽 추적을 누르면 배를 따라 항해를 감상할 수 있어요.'];
 if(progress.step===5&&progress.reasonSaved)return ['판단을 기록했군요. 위쪽 시장에서 다음 화물을 조금 매입해 보세요.'];
 return [
  ['선장님은 항구 사이를 오가며 물건을 사고파는 무역상이에요.','싸게 산 물건을 더 높은 값에 팔아 차익을 남기는 게임이죠.','판매 수수료와 보급비를 뺀 뒤에도 이익이 남는지 살펴보세요.','처음에는 배에 실린 양털 여덟 개를 팔아 첫 자금을 만들어 볼 거예요.','선단에서 황금 수호자호를 눌러 실린 화물을 확인해 볼까요?'],
  ['같은 양털도 항구마다 사주는 가격이 달라요.','화면 위쪽 항로를 누르고 지도에서 런던 같은 다른 항구를 골라보세요.','항구 창에서 수수료를 뺀 예상 수령액을 비교해 보죠.'],
  ['가격을 비교했다면 목적지를 정할 차례예요.','항구 창 아래쪽 목적지 확정을 누르면 출항해요.'],
  ['무사히 도착했군요. 이제 양털을 팔아 금화를 받아볼까요?','화면 위쪽 시장을 열면 지금 배에 실린 물건을 팔 수 있어요.','거래소에서 판매 금액을 확인한 뒤 판매 또는 전체 판매를 눌러보세요.'],
  ['이제 정보를 참고해 다음 거래를 골라볼까요?','화면 위쪽 정보 시장에서 소문을 하나 구해보세요.','출처와 신뢰도를 보고 어떤 물건 값이 달라질지 판단하는 거예요.'],
  ['믿을 만한 정보라고 생각하나요?','정보 시장의 투자 이유 칸에 판단을 한 줄 남겨보세요.','기록한 다음 시장에서 다음 화물을 매입해 보죠.'],
  ['이제 새로 산 화물을 다른 항구에 팔러 떠날 차례예요.','방금 매입한 배를 고르고 위쪽 항로에서 목적지를 정해보세요.','매입 비용과 판매 수령액을 비교하며 이익을 쌓아가는 거예요.'],
 ][progress.step]||['정보와 시세를 비교해 물건을 사고, 다른 항구에 팔며 선단을 키워보세요.'];
}

export function getMarcoCue(progress={step:0},surfaceKey='',narrow=false){
 const [market,port,info]=surfaceKey.split(':').map(v=>v==='true');
 const nav=(name,label)=>({selector:`[data-guide-target="${name}"]`,location:'화면 위쪽 · '+label});
 if(progress.step===0)return {selector:'.fleet-vessel-card.is-selected',location:(narrow?'화면 아래쪽':'화면 오른쪽')+' 선단 · 황금 수호자호'};
 if((progress.step===1||progress.step===2||progress.step===6)&&port)return {selector:'[data-guide-target="confirm-route"]',location:'항구 창 아래쪽 · 목적지 확정'};
 if(progress.step===2&&progress.departedShipId!=null)return {selector:'button[aria-label="배 추적"]',location:'지도 위쪽 · 추적'};
 if(progress.step===3||(progress.step===5&&progress.reasonSaved))return market?{selector:progress.step===3?'[data-guide-target="sell-all"]':'[data-guide-target="buy-cargo"]',location:progress.step===3?'거래소 아래쪽 · 판매 / 전체 판매':'거래소 아래쪽 · 매입'}:nav('market','시장');
 if(progress.step===4||progress.step===5)return info&&progress.step===5?{selector:'[data-guide-target="reason"]',location:'정보 시장 안 · 투자 이유 입력칸'}:nav('information','정보 시장');
 return nav('route','항로');
}
