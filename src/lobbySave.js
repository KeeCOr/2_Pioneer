export function readLobbySave(storage,allowedShipTypes){
 try{
  const raw=storage.getItem('pioneer_save');
  if(!raw)return {kind:'missing'};
  let data;try{data=JSON.parse(raw);}catch{return {kind:'invalid'};}
  const gs=data?.gs;
  if(!['1.1','1.2'].includes(data?.saveVersion)||!gs||!Number.isFinite(gs.gold)||!Number.isFinite(gs.gems)||!Array.isArray(gs.crew)||!Array.isArray(gs.ships)||!gs.ships.length)return {kind:'invalid'};
  if(gs.ships.some(ship=>!ship||!allowedShipTypes.includes(ship.type)||!Number.isFinite(ship.x)||!Number.isFinite(ship.y)||ship.id==null))return {kind:'invalid'};
  if(gs.crew.some(crew=>!crew||typeof crew!=='object'))return {kind:'invalid'};
  for(const key of ['availableCrew','availableQuests','activeQuests','activeDeliveries','predictions','decisionJournal']){
   if(key in gs&&(!Array.isArray(gs[key])||gs[key].some(item=>!item||typeof item!=='object')))return {kind:'invalid'};
  }
  for(const key of ['purchasedInfo','infoBuyCounts','portDeliveries'])if(key in gs&&(!gs[key]||typeof gs[key]!=='object'||Array.isArray(gs[key])))return {kind:'invalid'};
  for(const ship of gs.ships){
   if(ship.name!=null&&typeof ship.name!=='string')return {kind:'invalid'};
   if(ship.isMoving&&(!Number.isFinite(ship.targetX)||!Number.isFinite(ship.targetY)))return {kind:'invalid'};
   for(const key of ['cargo','upgrades'])if(key in ship&&(!ship[key]||typeof ship[key]!=='object'||Array.isArray(ship[key])||Object.values(ship[key]).some(value=>!Number.isFinite(value))))return {kind:'invalid'};
  }
  return {kind:'valid',data,shipCount:gs.ships.length,savedAt:Number.isFinite(Date.parse(data.savedAt))?data.savedAt:null};
 }catch{return {kind:'unavailable'};}
}
