import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRetryHandler} from '../api/webinar-retry.js';

const request={method:'GET',headers:{authorization:'Bearer cron-test'}};
const env={CRON_SECRET:'cron-test',WEBINAR_ROUTING_ENABLED:'true'};
const response=()=>({setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
test('daily retry gives native and legacy one shared 55-second deadline',async()=>{
  let clock=1000;
  const calls=[];
  const factory=name=>options=>({drain:async()=>{
    calls.push({name,deadlineAt:options.deadlineAt,remaining:options.deadlineAt-options.now()});
    if(name==='native')clock+=50000;
    return name==='native'?['complete']:[];
  }});
  const handler=createRetryHandler({env,now:()=>clock,nativeFactory:factory('native'),legacyFactory:factory('legacy'),nativeConfigFactory:()=>({}),legacyConfigFactory:()=>({})});
  const res=response();await handler(request,res);
  assert.equal(res.code,200);
  assert.deepEqual(calls,[{name:'native',deadlineAt:56000,remaining:55000},{name:'legacy',deadlineAt:56000,remaining:5000}]);
  assert.deepEqual(res.body.results,{native:['complete'],legacy:[]});
});
test('a queue failure does not hide or prevent recovery of the other queue',async()=>{
  let legacyCalls=0;
  const handler=createRetryHandler({env,nativeConfigFactory:()=>{throw new Error('secret provider details');},legacyConfigFactory:()=>({}),legacyFactory:()=>({drain:async()=>{legacyCalls++;return ['complete'];}})});
  const res=response();await handler(request,res);
  assert.equal(res.code,503);assert.equal(legacyCalls,1);
  assert.deepEqual(res.body,{results:{legacy:['complete']},status:'degraded',error:'retry_failed',queues:['native']});
});
test('stale GHL workflow steps are visible without retrying follower assignment',async()=>{
  const health={awaitingWorkflow:2,staleAwaitingWorkflow:1,pendingDiscord:3};
  let drains=0;
  const handler=createRetryHandler({env,nativeConfigFactory:()=>({}),legacyConfigFactory:()=>({}),
    nativeFactory:()=>({health:async()=>health,drain:async()=>{drains++;return ['complete'];}}),
    legacyFactory:()=>({drain:async()=>[]}),
  });
  const res=response();await handler(request,res);
  assert.equal(res.code,503);assert.equal(drains,1);
  assert.deepEqual(res.body.health,{native:health});
  assert.deepEqual(res.body.queues,['native_awaiting_workflow']);
  assert.equal(res.body.status,'degraded');
});
