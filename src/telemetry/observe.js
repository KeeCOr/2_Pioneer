import { metrics } from './metrics.js';
import { getNewArrivals } from '../harborPresentation.js';
const resourceIds={'향신료':'spices','도자기':'porcelain','비단':'silk','와인':'wine','다이아몬드':'diamonds','해산물':'seafood','면직물':'cotton','양털':'wool','계피':'cinnamon','쌀':'rice'};
let nextRequestId=0;
export function createPioneerTelemetry(ports,entryKind,collector=metrics){
  let previous=null,started=false;const pending=[];
  return {
    reset(state){previous=state;},
    trade(direction,resource,port,ship,quantity,goldDelta,request_id){
      if(!resourceIds[resource]||!Object.hasOwn(ports,port))return;
      const params={direction,resource_id:resourceIds[resource],port_id:port,ship_type:ship.type,quantity,gold_delta:goldDelta};
      if(request_id)params.request_id=request_id;
      pending.push({event:'trade_committed',params});
    },
    request(direction,resource,port,ship,quantity){
      if(!resourceIds[resource]||!Object.hasOwn(ports,port)||!ship?.type)return null;
      const request_id=`trade-${++nextRequestId}`;
      pending.push({event:'trade_requested',params:{request_id,direction,resource_id:resourceIds[resource],port_id:port,ship_type:ship.type,quantity}});
      return request_id;
    },
    reject(request_id,rejection_code){
      if(typeof request_id!=='string'||!request_id||typeof rejection_code!=='string'||!rejection_code)return;
      pending.push({event:'trade_rejected',params:{request_id,rejection_code}});
    },
    observe(state){try{
      if(!started){started=true;collector.startRun({mode_id:'campaign_observation',entry_kind:entryKind});}
      for(const pendingEvent of pending.splice(0))collector.record(pendingEvent.event,pendingEvent.params,{screenId:'harbor'});
      if(previous){
        for(const arrival of getNewArrivals(previous.ships,state.ships,ports)){
          const ship=state.ships.find(s=>s.id===arrival.shipId);
          collector.record('voyage_arrived',{port_id:arrival.portKey,ship_type:ship.type},{screenId:'ocean'});
        }
        const before=new Map((previous.predictions||[]).map(p=>[p.id,p]));
        for(const pred of state.predictions||[]){
          if(before.has(pred.id)&&!before.get(pred.id).applied&&pred.applied&&typeof pred.hit==='boolean'&&resourceIds[pred.resource])
            collector.record('prediction_resolved',{tier:pred.tier,hit:pred.hit,resource_id:resourceIds[pred.resource]},{screenId:'ocean'});
        }
      }
      previous=state;
    }catch(_){previous=state;pending.length=0;}}
  };
}
