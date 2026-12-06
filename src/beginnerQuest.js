export const BEGINNER_QUESTS = [
  { title: '내 배와 화물 확인', text: '선장님, 저는 항해사 마르코예요. 리스본에서 물려받은 배에 양털 여덟 개가 실려 있어요. 배와 화물부터 함께 살펴볼까요?', action: '배와 화물 보기' },
  { title: '목적지 비교', text: '양털을 어디서 팔면 좋을까요? 다른 항구를 눌러 수수료를 뺀 수령액과 항해 시간, 위험을 비교해 보죠. 마음에 드는 항구를 골라주세요.', action: '항로 고르기' },
  { title: '첫 항해', text: '갈 곳을 정했다면 시세창에서 목적지를 확정해 주세요. 항로를 따라 배가 움직일 거예요. 도착할 때까지 다른 항구 시세를 둘러봐도 좋아요.', action: '항해 중인 배 보기' },
  { title: '첫 판매', text: '무사히 도착했군요! 이 배의 시장에서 양털을 팔아볼까요? 판매 전 금액을 확인하고, 거래 뒤에는 항해 기록에서 수수료와 수령액을 살펴보세요.', action: '시장 열기' },
  { title: '정보 수집', text: '다음 거래는 소문을 듣고 판단해 볼까요? 정보 시장에서 정보를 하나 구해보세요. 누가 전했는지, 어디에 언제 적용되는 예측인지 꼭 살펴보세요.', action: '정보 시장 열기' },
  { title: '투자 판단', text: '그 정보를 얼마나 믿을 수 있을까요? 정보 시장에 투자 이유를 먼저 남겨보죠. 그다음 정박한 배의 시장에서 판단에 맞는 화물을 조금 매입해 보세요.', action: '투자 이유 기록' },
  { title: '독립 항해', text: '새 화물도 실었군요. 방금 매입한 배를 고르고 다음 목적지를 확정해 보세요. 이제부터는 선장님의 판단으로 항로를 넓혀가는 거예요.', action: '다음 항로 고르기' },
];

export function restoreBeginnerQuest(game) {
  if (game.beginnerQuest) return game.beginnerQuest;
  const ship = game.ships?.find(candidate => candidate.isMoving) || game.ships?.[0];
  const base = { legacy: true, guidanceHidden: true };
  if (ship?.isMoving) return { ...base, step: 2, departedShipId: ship.id };
  if (Object.values(ship?.cargo || {}).some(quantity => quantity > 0)) return { ...base, step: 1 };
  return { ...base, step: 5, reasonSaved: false };
}

export function getBeginnerInfoScope({ ports, unlocked, resources, tradeable }) {
  return { portKeys: Object.keys(ports).filter(unlocked), resources: resources.filter(tradeable) };
}

const OBJECTIVES = [
  '선장님, 배에 실린 양털부터 확인해 볼까요?',
  '양털을 더 비싸게 사주는 항구를 찾아보죠.',
  '출항 준비됐나요? 고른 항구로 떠나봅시다.',
  '도착했군요! 화물을 팔고 수령액을 살펴보세요.',
  '소문도 거래의 단서예요. 정보 하나를 구해볼까요?',
  '무엇을 믿고 거래할지, 투자 이유를 먼저 적어보죠.',
  '이제 새 화물을 싣고 다음 항구로 출항해볼까요?',
];

export function getBeginnerObjective(state = { step: 0 }) {
  if (!BEGINNER_QUESTS[state.step]) return null;
  if (state.step === 2 && state.departedShipId != null) return '잘 가고 있어요. 항해 중엔 다른 항구 시세도 볼 수 있죠.';
  if (state.step === 5 && state.reasonSaved) return '좋아요. 기록한 판단에 맞춰 화물을 조금 매입해 보세요.';
  return OBJECTIVES[state.step];
}

export function advanceBeginnerQuest(state = { step: 0 }, event) {
  if (state.step >= BEGINNER_QUESTS.length) return state;
  const done = extra => ({ ...state, ...extra, step: state.step + 1 });
  switch (state.step) {
    case 0: return event.type === 'select' ? done() : state;
    case 1: return event.type === 'inspect' ? done() : state;
    case 2:
      if (event.type === 'depart') return { ...state, departedShipId: event.shipId };
      return event.type === 'arrive' && state.departedShipId != null && event.shipId === state.departedShipId ? done() : state;
    case 3: return event.type === 'sell' && event.shipId === state.departedShipId && event.total > 0
      ? done({ receipt: { total: event.total, feeRate: event.feeRate } }) : state;
    case 4: return event.type === 'info' ? done() : state;
    case 5:
      if (event.type === 'reason') return { ...state, reasonSaved: true };
      return event.type === 'buy' && state.reasonSaved ? done({ purchasedShipId: event.shipId }) : state;
    case 6: return event.type === 'depart' && event.shipId === state.purchasedShipId ? done() : state;
    default: return state;
  }
}

export function updateBeginnerQuest(game, event) {
  const beginnerQuest = advanceBeginnerQuest(game.beginnerQuest, event);
  return beginnerQuest === game.beginnerQuest ? game : { ...game, beginnerQuest };
}

export function trackBeginnerVoyage(previous, next) {
  // Loading a save is not a departure or arrival.
  if (!next.beginnerQuest || next.beginnerQuest !== previous.beginnerQuest) return next;
  for (const ship of next.ships) {
    const before = previous.ships.find(candidate => candidate.id === ship.id);
    if (!before) continue;
    if (!before.isMoving && ship.isMoving) next = updateBeginnerQuest(next, { type: 'depart', shipId: ship.id });
    if (before.isMoving && !ship.isMoving) next = updateBeginnerQuest(next, { type: 'arrive', shipId: ship.id });
  }
  return next;
}
