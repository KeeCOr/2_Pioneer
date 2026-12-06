import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getBuyTotal, getSellTotal } from '../src/trade.js';
import { getNearestPortKey } from '../src/harborPresentation.js';
import { attachSaleReceipt } from '../src/decisionReview.js';
globalThis.__GAME_METRICS_CONFIG__={environment:'qa',actorType:'automation'};
const {metrics}=await import('../src/telemetry/metrics.js');
const {createPioneerTelemetry}=await import('../src/telemetry/observe.js');
const source=fs.readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8');
const ports={lisbon:{x:0,y:0},london:{x:20,y:20}};
const events=()=>metrics.exportJSONL().trim().split('\n').map(JSON.parse);
test('actual accepted manual handlers commit quantities/net proceeds; rejection and repeated effects do not log',()=>{
  const gsRef={current:{gold:1000,gems:0,ships:[{id:1,type:'rowboat',name:'PRIVATE-RENAMED-SHIP',cargo:{'양털':8},isMoving:false,x:0,y:0}],crew:[],predictions:[],activeQuests:[{type:'trade',progress:0,target:1,rewardGold:77,rewardGems:0}],activeDeliveries:[],totalEarned:0,taxLevel:1,decisionJournal:['PRIVATE-JOURNAL']}};
  const telemetryRef={current:createPioneerTelemetry(ports,'fresh')};telemetryRef.current.observe(gsRef.current);
  const noop=()=>{};
  const env={gsRef,telemetryRef,portOf:ship=>getNearestPortKey(ship,ports),attachSaleReceipt,useCallback:f=>f,portKey:'lisbon',prices:{lisbon:{'양털':100}},calcStats:()=>({tradePct:0,capacity:20}),calcBuyPrice:p=>p,calcSellPrice:p=>p,getFeeRate:()=>10,getBuyTotal,getSellTotal,cargoN:s=>Object.values(s.cargo).reduce((a,b)=>a+b,0),addLog:noop,updateBeginnerQuest:s=>s,EARN_MILESTONES:[],RESOURCES:{'양털':{icon:'wool'}},setPrices:noop,setPriceHistory:noop,pioneerAudio:{play:noop},setTradeDone:noop,setTimeout:noop,setBigTradePopup:noop,setDailyGoals:f=>f([]),setGs:f=>{gsRef.current=typeof f==='function'?f(gsRef.current):f},setGsRaw:f=>{gsRef.current=f(gsRef.current)}};
  function actions(){env.cur=gsRef.current.ships[0];env.gs=gsRef.current;return new Function('env',`with(env){${source.slice(source.indexOf('  const doBuy ='),source.indexOf('  const refuel ='))};return {buy:doBuy,sell:doSell};}`)(env);}
  actions().buy('양털',2);assert.equal(events().filter(e=>e.event_name==='trade_committed').length,0,'wait for committed effect');telemetryRef.current.observe(gsRef.current);assert.equal(gsRef.current.gold,800);
  actions().buy('양털',99);telemetryRef.current.observe(gsRef.current);assert.equal(events().filter(e=>e.event_name==='trade_committed').length,1);
  actions().sell('양털',100);telemetryRef.current.observe(gsRef.current);telemetryRef.current.observe(gsRef.current);
  const rows=events().filter(e=>e.event_name==='trade_committed');assert.equal(rows.length,2);assert.deepEqual(rows.map(e=>[e.params.direction,e.params.quantity,e.params.gold_delta]),[['buy',2,-200],['sell',10,900]]);assert.equal(gsRef.current.gold,1777,'trade900 plus separate quest bonus77');
  actions().sell('양털',1);telemetryRef.current.observe(gsRef.current);assert.equal(events().filter(e=>e.event_name==='trade_committed').length,2);
  assert(!metrics.exportJSONL().includes('PRIVATE'));assert.equal(metrics.diagnostics().invalid_events,0);
});
test('arrival/prediction committed transitions, replay, restored states and late resolved snapshots',()=>{
  const observer=createPioneerTelemetry(ports,'resume');
  const before={ships:[{id:1,type:'rowboat',isMoving:true,x:10,y:10}],predictions:[{id:11,applied:false,tier:'basic',resource:'양털'}]};observer.reset(before);observer.observe(before);
  const next={ships:[{id:1,type:'rowboat',isMoving:false,x:20,y:20}],predictions:[{id:11,applied:true,tier:'basic',resource:'양털',hit:true},{id:12,applied:true,tier:'premium',resource:'쌀',hit:false}]};observer.observe(next);observer.observe(next);
  const pending={...next,predictions:[...next.predictions,{id:13,applied:false,tier:'premium',resource:'쌀'}]};observer.observe(pending);observer.observe({...pending,predictions:pending.predictions.map(p=>p.id===13?{...p,applied:true,hit:false}:p)});
  observer.reset(before);observer.reset(next);observer.observe(next);
  assert.equal(events().filter(e=>e.event_name==='voyage_arrived').length,1);assert.deepEqual(events().filter(e=>e.event_name==='prediction_resolved').map(e=>e.params.hit),[true,false]);assert.equal(events().filter(e=>e.event_name==='run_ended').length,0);
  assert.equal(metrics.diagnostics().invalid_events,0);
  if(process.env.METRICS_QA_LOG)fs.writeFileSync(process.env.METRICS_QA_LOG,metrics.exportJSONL());
});
test('trade attempts have one request outcome with a reason only when rejected',()=>{
  const observer=createPioneerTelemetry(ports,'fresh');
  observer.observe({ships:[],predictions:[]});
  const requestId=observer.request('buy','양털','lisbon',{type:'rowboat'},2);
  observer.reject(requestId,'insufficient_gold');
  observer.observe({ships:[],predictions:[]});
  const rows=events().filter(e=>['trade_requested','trade_rejected'].includes(e.event_name) && e.params.request_id===requestId);
  assert.deepEqual(rows.map(e=>[e.event_name,e.params.request_id,e.params.rejection_code]),[
    ['trade_requested',requestId,undefined],
    ['trade_rejected',requestId,'insufficient_gold'],
  ]);
});
