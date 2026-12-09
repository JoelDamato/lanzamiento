import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publishDiscordJob,createDiscordQueueProcessor,discordQueueRetry,pendingRetrySeconds,WEBINAR_DISCORD_TOPIC} from '../server/webinar-queue.js';
import {createNativeHandler} from '../server/webinar-native-http.js';
import {NATIVE_CAMPAIGN_ID} from '../server/webinar-native.js';
import {LOCATION_ID} from '../server/webinar-routing.js';
const contactId='contactnative001';
const job={campaignId:NATIVE_CAMPAIGN_ID,contactId,status:'pending_discord'};
const env={WEBINAR_QUEUE_ENABLED:'true',WEBINAR_ROUTING_SECRET:'test'};
test('publish sends only identifiers, uses stable dedupe and seven-day retention',async()=>{
  const calls=[];
  await publishDiscordJob({...job,setterName:'Private',phone:'Private'},{send:async(...args)=>{calls.push(args);return {messageId:null};}});
  assert.deepEqual(calls,[[WEBINAR_DISCORD_TOPIC,{campaignId:NATIVE_CAMPAIGN_ID,contactId},{idempotencyKey:`${NATIVE_CAMPAIGN_ID}:${contactId}`,retentionSeconds:604800}]]);
  await assert.rejects(publishDiscordJob(job,{send:()=>new Promise(()=>{}),timeoutMs:5}),/QUEUE_PUBLISH_TIMEOUT/);
});
test('consumer acknowledges only confirmed complete jobs',async()=>{
  for(const results of [[],['retry_scheduled'],['lease_lost']]) {
    const service={state:async()=>job,drain:async()=>results};
    const consumer=createDiscordQueueProcessor({env,serviceFactory:()=>service});
    await assert.rejects(consumer(job),/QUEUE_JOB_PENDING/);
  }
  let read=0,drains=0;
  const consumer=createDiscordQueueProcessor({env,serviceFactory:()=>({state:async()=>++read===1?job:{...job,status:'complete'},drain:async()=>{drains++;return ['complete'];}})});
  await consumer(job);assert.equal(drains,1);
  const duplicate=createDiscordQueueProcessor({env,serviceFactory:()=>({state:async()=>({...job,status:'complete'}),drain:async()=>{throw new Error('Duplicate delivery');}})});
  await duplicate(job);
});
test('consumer respects persistent cooldown/lease and never acknowledges disabled or missing state',async()=>{
  const clock=Date.parse('2026-10-17T00:00:00Z');
  const waiting={...job,nextAttemptAt:new Date(clock+31000).toISOString(),leaseExpiresAt:new Date(clock+81000).toISOString()};
  assert.equal(pendingRetrySeconds(waiting,clock),82);
  const consumer=createDiscordQueueProcessor({env,now:()=>clock,serviceFactory:()=>({state:async()=>waiting,drain:async()=>{throw new Error('Should not claim');}})});
  await assert.rejects(consumer(job),error=>error.afterSeconds===82);
  await assert.rejects(createDiscordQueueProcessor({env:{}})(job),/QUEUE_DISABLED/);
  await assert.rejects(createDiscordQueueProcessor({env,serviceFactory:()=>({state:async()=>null})})(job),/QUEUE_JOB_MISSING/);
});
test('retry never acknowledges a valid pending job, even after many deliveries',()=>{
  assert.deepEqual(discordQueueRetry({message:'QUEUE_JOB_PENDING',afterSeconds:75.1},{deliveryCount:100}),{afterSeconds:76});
  assert.deepEqual(discordQueueRetry(new Error('GHL_503'),{deliveryCount:100}),{afterSeconds:3600});
  assert.deepEqual(discordQueueRetry(new Error('INVALID_QUEUE_MESSAGE')),{acknowledge:true});
});
const response=()=>({setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
const req={method:'POST',headers:{authorization:'Bearer test'},body:{contact_id:contactId,location:{id:LOCATION_ID},customData:{setterId:'setternative001'}}};
test('webhook waits for durable publish before success; publisher failure keeps GHL retrying',async()=>{
  for(const fail of [false,true]) {
    const stages=[];
    const handler=createNativeHandler('discord',{env,configFactory:()=>({}),serviceFactory:()=>({enqueueDiscord:async()=>{stages.push('saved');return job;},drain:async()=>{throw new Error('Queue mode');}}),publishJob:async()=>{stages.push('publish');if(fail)throw new Error('Queue failed');}});
    const res=response();await handler(req,res);
    assert.deepEqual(stages,['saved','publish']);assert.equal(res.code,fail?503:200);
    if(!fail)assert.equal(res.body.status,'queued');
  }
});
test('completed callback does not republish a duplicate job',async()=>{
  const handler=createNativeHandler('discord',{env,configFactory:()=>({}),serviceFactory:()=>({enqueueDiscord:async()=>({...job,status:'complete'})}),publishJob:async()=>{throw new Error('Do not republish');}});
  const res=response();await handler(req,res);assert.equal(res.code,200);assert.equal(res.body.status,'complete');
});
test('immediate launch delivery confirms delivery after durable enqueue and reports retry when not delivered',async()=>{
  for(const result of ['complete','retry_scheduled']) {
    const stages=[];
    const handler=createNativeHandler('discord',{env,processImmediately:true,configFactory:()=>({}),
      serviceFactory:()=>({enqueueDiscord:async()=>job,drain:async()=>{stages.push('drain');return [result];}}),
      publishJob:async()=>{stages.push('publish');}});
    const res=response();await handler(req,res);
    assert.deepEqual(stages,['publish','drain']);
    assert.equal(res.code,result==='complete'?200:503);
    assert.equal(res.body.status,result);
  }
});
