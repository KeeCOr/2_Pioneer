import './game-metrics.js';
const fallback={record(){return null},startRun(){return null},endRun(){return null},flush(){return false},exportJSONL(){return ''},diagnostics(){return {unavailable:true}}};
let instance=fallback;
try {instance=globalThis.GameMetrics.createGameMetrics({gameId:'game-02',buildId:'2-9b7d4b73d12e78c3',environment:'playtest',actorType:'human',eventSchemas:{"run_started":{"entry_kind":"string"},"trade_requested":{"request_id":"string","direction":"string","resource_id":"string","port_id":"string","ship_type":"string","quantity":"number"},"trade_rejected":{"request_id":"string","rejection_code":"string"},"trade_committed":{"request_id":"string","direction":"string","resource_id":"string","port_id":"string","ship_type":"string","quantity":"number","gold_delta":"number"},"voyage_arrived":{"port_id":"string","ship_type":"string"},"prediction_resolved":{"tier":"string","hit":"boolean","resource_id":"string"}}});}catch(_){}
export const metrics=instance;
