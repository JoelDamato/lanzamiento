import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createNativeStore} from '../server/webinar-native-store.js';

const row={campaign_id:'test-campaign',contact_id:'test-contact',sequence:'10',slot:1,total_setters:9,setter_id:null,setter_name:null,status:'awaiting_workflow',attempt_count:0};
test('native store validates input and keeps all values parameterized',async()=>{
  const calls=[];
  const store=createNativeStore({query:async(...args)=>{calls.push(args);return [row];}});
  const job=await store.reserve({campaignId:'campaign',contactId:'contact',totalSetters:9});
  assert.equal(job.sequence,10);assert.equal(job.slot,1);assert.equal(job.setterId,null);
  assert.deepEqual(calls[0][1],['campaign','contact',9]);assert.match(calls[0][0],/\$1, \$2, \$3/);
  assert.ok(calls[0][2].fetchOptions.signal instanceof AbortSignal);
  for(const count of [0,51,1.5,'9'])assert.throws(()=>store.reserve({campaignId:'campaign',contactId:'contact',totalSetters:count}),TypeError);
  assert.throws(()=>store.selectSetter({campaignId:'campaign',contactId:'contact',setterId:'setter',setterName:' '}),TypeError);
  assert.equal(calls.length,1);
});
test('store exposes missing selection/lease loss and shared deadline',async()=>{
  let clock=0,calls=0;
  const store=createNativeStore({now:()=>clock,deadlineAt:5000,query:async()=>{calls++;return [];}});
  assert.equal(await store.get({campaignId:'campaign',contactId:'contact'}),null);
  assert.equal(await store.selectSetter({campaignId:'campaign',contactId:'contact',setterId:'setter',setterName:'Setter'}),null);
  const job={campaignId:'campaign',contactId:'contact',leaseToken:randomUUID()};
  assert.equal(await store.complete(job,{messageId:'123456789'}),null);
  assert.equal(await store.retry(job,{errorCode:'GHL_503'}),null);
  clock=5000;await assert.rejects(store.claim({campaignId:'campaign'}),/ROUTING_DEADLINE/);assert.equal(calls,4);
});
test('health returns only aggregated status counts for the selected campaign',async()=>{
  let captured;
  const store=createNativeStore({query:async(text,params)=>{captured={text,params};return [{awaiting_workflow:'3',stale_awaiting_workflow:'1',pending_discord:'2'}];}});
  assert.deepEqual(await store.health({campaignId:'campaign'}),{awaitingWorkflow:3,staleAwaitingWorkflow:1,pendingDiscord:2});
  assert.deepEqual(captured.params,['campaign']);assert.match(captured.text,/interval '15 minutes'/);
  assert.doesNotMatch(captured.text,/setter_name|contact_id/);
});
test('shared cooldown storage uses opaque keys, monotonic deadlines and parameterized writes',async()=>{
  const calls=[];
  const store=createNativeStore({query:async(text,params)=>{calls.push({text,params});return [{blocked_until:'2026-10-17T01:00:00Z',disabled:false}];}});
  const key='a'.repeat(64);
  assert.deepEqual(await store.discordCooldown({destinationKey:key}),{blockedUntil:'2026-10-17T01:00:00Z',disabled:false});
  await store.setDiscordCooldown({destinationKey:key,delaySeconds:12.1,errorCode:'DISCORD_429'});
  assert.deepEqual(calls[1].params,[key,13,false,'DISCORD_429']);
  assert.match(calls[0].text,/\$1, 'global'/);
  assert.match(calls[1].text,/greatest\(/);
  assert.match(calls[1].text,/disabled OR excluded.disabled/);
  await assert.rejects(store.discordCooldown({destinationKey:'https://discord.com/api/webhooks/1/secret'}),TypeError);
  assert.equal(calls.length,2);
});

// Explicit opt-in only, after applying webinar-native-schema.sql. Isolated IDs,
// no CRM calls or notifications, and cleanup affects only this test campaign.
test('live native counter: exact cycles, concurrent deduplication, editable count, leases and durable delivery',{
  skip:!process.env.NATIVE_ROTATION_TEST_DATABASE_URL,timeout:120000,
},async(t)=>{
  const {neon}=await import('@neondatabase/serverless');
  const sql=neon(process.env.NATIVE_ROTATION_TEST_DATABASE_URL);
  const query=(text,params)=>sql.query(text,params);
  const store=createNativeStore({query}),campaignId=`native-test-${randomUUID()}`;
  t.after(async()=>{
    await query('DELETE FROM public.webinar_native_jobs WHERE campaign_id = $1',[campaignId]);
    await query('DELETE FROM public.webinar_native_campaigns WHERE campaign_id = $1',[campaignId]);
  });
  for(let index=0;index<18;index++) {
    const job=await store.reserve({campaignId,contactId:`sequential-${index}`,totalSetters:9});
    assert.equal(job.sequence,index+1);assert.equal(job.slot,(index%9)+1);
  }
  const duplicate=await Promise.all(Array.from({length:8},()=>store.reserve({campaignId,contactId:'same-contact',totalSetters:9})));
  assert.ok(duplicate.every(job=>job.sequence===19&&job.slot===1));
  const concurrent=await Promise.all(Array.from({length:9},(_,index)=>store.reserve({campaignId,contactId:`concurrent-${index}`,totalSetters:9})));
  assert.deepEqual(concurrent.map(job=>job.sequence).sort((a,b)=>a-b),[20,21,22,23,24,25,26,27,28]);
  for(const job of concurrent)assert.equal(job.slot,((job.sequence-1)%9)+1);
  const changed=await store.reserve({campaignId,contactId:'new-total',totalSetters:5});
  assert.equal(changed.sequence,29);assert.equal(changed.slot,4);
  const saved=await store.reserve({campaignId,contactId:'same-contact',totalSetters:5});
  assert.equal(saved.slot,1);assert.equal(saved.totalSetters,9);
  assert.deepEqual(await store.claim({campaignId}),[]); // Await GHL follower step.
  assert.equal(await store.selectSetter({campaignId,contactId:'missing',setterId:'setter-1',setterName:'Setter One'}),null);
  const selected=await store.selectSetter({campaignId,contactId:'same-contact',setterId:'setter-1',setterName:'Setter One'});
  assert.equal(selected.status,'pending_discord');
  await query("UPDATE public.webinar_native_jobs SET created_at = clock_timestamp() - interval '16 minutes' WHERE campaign_id = $1 AND contact_id = $2",[campaignId,'sequential-0']);
  assert.deepEqual(await store.health({campaignId}),{awaitingWorkflow:28,staleAwaitingWorkflow:1,pendingDiscord:1});
  const conflict=await store.selectSetter({campaignId,contactId:'same-contact',setterId:'setter-2',setterName:'Setter Two'});
  assert.equal(conflict.setterId,'setter-1');
  const leases=(await Promise.all(Array.from({length:8},()=>store.claim({campaignId,contactId:'same-contact'})))).flat();
  assert.equal(leases.length,1);
  const lease=leases[0];assert.equal(await store.complete({...lease,leaseToken:randomUUID()},{messageId:'123'}),null);
  await store.retry(lease,{errorCode:'DISCORD_429',delaySeconds:60});
  assert.deepEqual(await store.claim({campaignId,contactId:'same-contact'}),[]);
  await query("UPDATE public.webinar_native_jobs SET next_attempt_at = clock_timestamp() - interval '1 second' WHERE campaign_id = $1 AND contact_id = $2",[campaignId,'same-contact']);
  const [reclaimed]=await store.claim({campaignId,contactId:'same-contact'});
  assert.notEqual(reclaimed.leaseToken,lease.leaseToken);
  assert.equal(await store.complete(lease,{messageId:'123'}),null);
  const complete=await store.complete(reclaimed,{messageId:'1234567890123456789'});
  assert.equal(complete.status,'complete');assert.equal(complete.discordMessageId,'1234567890123456789');
  assert.deepEqual(await store.claim({campaignId}),[]);
  assert.equal((await store.selectSetter({campaignId,contactId:'same-contact',setterId:'setter-1',setterName:'Setter One'})).status,'complete');
});
