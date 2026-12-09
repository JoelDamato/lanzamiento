import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeService,nativeConfig,parseNativePayload,totalSetterCount,NATIVE_CAMPAIGN_ID} from '../server/webinar-native.js';
import {createNativeHandler} from '../server/webinar-native-http.js';
import {LOCATION_ID,REGISTRATION_TAG} from '../server/webinar-routing.js';

const contactId='contactnative001',setterId='setternative001';
const job={campaignId:NATIVE_CAMPAIGN_ID,contactId,sequence:1,slot:1,totalSetters:9,setterId,setterName:'Nombre guardado',status:'pending_discord',attemptCount:1};
const config={key:'test',turnFieldId:'turnfield000001',discordUrl:'https://discord.com/api/webhooks/123/fake?wait=true'};
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
function setup({contact={},user={},discordStatus=200,reserved=job}={}) {
  const calls=[],transitions=[];
  const store={
    discordCooldown:async()=>({blockedUntil:null,disabled:false}),
    setDiscordCooldown:async args=>{transitions.push(['cooldown',args]);},
    reserve:async args=>{transitions.push(['reserve',args]);return {...job,status:'awaiting_workflow',setterId:null,setterName:null};},
    get:async()=>reserved,
    selectSetter:async args=>{transitions.push(['select',args]);return {...job,setterName:args.setterName};},
    claim:async()=>[job],
    complete:async (j,args)=>{transitions.push(['complete',args]);return {...j,status:'complete'};},
    retry:async (j,args)=>{transitions.push(['retry',args]);return j;},
  };
  const fetchImpl=async(url,options)=>{
    calls.push({url,method:options.method,body:options.body?JSON.parse(options.body):undefined});
    if(url.startsWith('https://discord.com'))return response(discordStatus===200?{id:'123456789'}:{retry_after:75},discordStatus);
    if(url.includes('/users/'))return response({id:setterId,name:'Nombre de GHL',roles:{type:'account',locationIds:[LOCATION_ID]},...user});
    return response({contact:{id:contactId,locationId:LOCATION_ID,name:'Lead',tags:[REGISTRATION_TAG],followers:[setterId],assignedTo:'owner-existing',...contact}});
  };
  return {service:createNativeService({store,config,fetchImpl}),calls,transitions,store,fetchImpl};
}
test('accepts native GHL payload and editable numeric branch count',()=>{
  assert.deepEqual(parseNativePayload({contact_id:contactId,location:{id:LOCATION_ID},customData:{totalSetters:'12',setterId,setterName:'Untrusted'}}),{contactId,setterId,totalSetters:'12'});
  assert.equal(totalSetterCount('12'),12);
  assert.equal(totalSetterCount(),8);
  for(const value of ['',0,51,'9.5',null,{},true])assert.throws(()=>totalSetterCount(value),/INVALID_TOTAL_SETTERS/);
  assert.throws(()=>parseNativePayload({contact_id:contactId,location:{id:'other'}}),/WRONG_LOCATION/);
});
test('native config requires field but no server-side roster',()=>{
  const result=nativeConfig({WEBINAR_ROUTING_ENABLED:'true',GHL_API_KEY:'test',GHL_LOCATION_ID:LOCATION_ID,DATABASE_URL:'test',GHL_WEBINAR_TURN_FIELD_ID:config.turnFieldId,DISCORD_WEBINAR_WEBHOOK_URL:'https://discord.com/api/webhooks/123/fake'});
  assert.equal(result.turnFieldId,config.turnFieldId);assert.equal(result.roster,undefined);
  assert.throws(()=>nativeConfig({}),/ROUTING_DISABLED/);
});
test('reserves stable slot then writes only configured turn field, never follower or owner',async()=>{
  const x=setup();const result=await x.service.reserveTurn(contactId,'9');
  assert.equal(result.slot,1);assert.deepEqual(x.transitions,[['reserve',{campaignId:NATIVE_CAMPAIGN_ID,contactId,totalSetters:9}]]);
  assert.equal(x.calls.length,2);
  assert.deepEqual(x.calls[1],{url:`https://services.leadconnectorhq.com/contacts/${contactId}`,method:'PUT',body:{customFields:[{id:config.turnFieldId,field_value:1}]}});
  for(const contact of [{tags:[]},{locationId:'other'}]) {
    const y=setup({contact});await assert.rejects(y.service.reserveTurn(contactId));assert.equal(y.transitions.length,0);assert.equal(y.calls.some(call=>call.method==='PUT'),false);
  }
});
test('turn update failure rejects so webhook retry reuses persisted reservation',async()=>{
  const x=setup();let reservations=0;
  x.store.reserve=async()=>{reservations++;return {...job,slot:4};};
  const service=createNativeService({store:x.store,config,fetchImpl:async(url,options)=>options.method==='PUT'?response({},503):x.fetchImpl(url,options)});
  await assert.rejects(service.reserveTurn(contactId),/GHL_503/);
  assert.equal(reservations,1);
});
test('Discord queue uses authoritative setter name and requires workflow-added follower',async()=>{
  const x=setup();await x.service.enqueueDiscord(contactId,setterId);
  assert.deepEqual(x.transitions,[['select',{campaignId:NATIVE_CAMPAIGN_ID,contactId,setterId,setterName:'Nombre de GHL'}]]);
  assert.ok(x.calls.every(call=>call.method==='GET'));
  const missing=setup({contact:{followers:['someone-else']}});
  await assert.rejects(missing.service.enqueueDiscord(contactId,setterId),/FOLLOWER_NOT_CONFIRMED/);
  assert.equal(missing.transitions.length,0);
});
test('Discord queue rejects unknown reservation, foreign user and changed chosen setter',async()=>{
  const missing=setup({reserved:null});await assert.rejects(missing.service.enqueueDiscord(contactId,setterId),/NOT_RESERVED/);
  const foreign=setup({user:{roles:{locationIds:['elsewhere']}}});await assert.rejects(foreign.service.enqueueDiscord(contactId,setterId),/SETTER_WRONG_LOCATION/);
  const conflicting=setup({reserved:{...job,setterId:'otheruser00001'}});await assert.rejects(conflicting.service.enqueueDiscord(contactId,setterId),/SETTER_CONFLICT/);
  for(const x of [missing,foreign,conflicting])assert.equal(x.transitions.length,0);
});
test('confirmed complete callback is idempotent even if follower was later removed',async()=>{
  const x=setup({reserved:{...job,status:'complete'},contact:{followers:[]}});
  assert.equal((await x.service.enqueueDiscord(contactId,setterId)).status,'complete');
  assert.equal(x.transitions.length,0);assert.equal(x.calls.some(call=>call.url.startsWith('https://discord.com')),false);
});
test('delivery verifies existing follower and never adds/reassigns anyone',async()=>{
  const x=setup();assert.equal(await x.service.process(job),'complete');
  assert.equal(x.calls.filter(call=>call.method!=='GET').length,1);
  assert.ok(x.calls.find(call=>call.method==='POST').url.startsWith('https://discord.com'));
  assert.equal(x.calls.some(call=>call.url.endsWith('/followers')),false);
  assert.equal(x.calls.at(-1).body.embeds[0].fields[1].value,'Nombre de GHL');
  assert.deepEqual(x.transitions,[['complete',{messageId:'123456789'}]]);
});
test('missing follower postpones Discord; rate limit persists retry without changing assignment',async()=>{
  const missing=setup({contact:{followers:[]}});assert.equal(await missing.service.process(job),'retry_scheduled');
  assert.equal(missing.calls.some(call=>call.url.startsWith('https://discord.com')),false);
  assert.equal(missing.transitions[0][1].errorCode,'FOLLOWER_NOT_CONFIRMED');
  const limited=setup({discordStatus:429});assert.equal(await limited.service.process(job),'retry_scheduled');
  assert.equal(limited.transitions[0][0],'cooldown');assert.match(limited.transitions[0][1].destinationKey,/^[0-9a-f]{64}$/);
  assert.deepEqual(limited.transitions[1],['retry',{errorCode:'DISCORD_429',delaySeconds:76}]);
});
test('shared destination cooldown prevents another CRM/Discord attempt',async()=>{
  const x=setup();x.store.discordCooldown=async()=>({blockedUntil:new Date(Date.now()+60000).toISOString(),disabled:false});
  assert.equal(await x.service.process(job),'retry_scheduled');assert.equal(x.calls.length,0);
  assert.equal(x.transitions[0][1].errorCode,'DISCORD_COOLDOWN');
});
test('invalid webhook is disabled for all jobs until credential configuration changes',async()=>{
  const x=setup({discordStatus:404});assert.equal(await x.service.process(job),'retry_scheduled');
  assert.equal(x.transitions[0][1].disabled,true);assert.equal(x.transitions[0][1].errorCode,'DISCORD_404');
  const permission=setup({discordStatus:403});await permission.service.process(job);
  assert.equal(permission.transitions[0][1].disabled,false);assert.equal(permission.transitions[0][1].delaySeconds,3600);
});
test('provider cooldown survives a database failure while recording backoff',async()=>{
  const x=setup({discordStatus:429});
  x.store.setDiscordCooldown=async()=>{throw new Error('DB temporarily unavailable');};
  x.store.retry=async()=>{throw new Error('DB temporarily unavailable');};
  await assert.rejects(x.service.process(job),error=>error.message==='RETRY_PERSIST_FAILED'&&error.afterSeconds===76);
});
test('delivery selects the confirmed setter destination and fails closed when strict mapping is missing',async()=>{
  const x=setup();
  const target='https://discord.com/api/webhooks/456/setter-channel?wait=true';
  const specific=createNativeService({store:x.store,fetchImpl:x.fetchImpl,config:{...config,requireSetterRoute:true,discordRoutes:{[setterId]:{webhookUrl:target,channelId:'98765'}}}});
  assert.equal(await specific.process(job),'complete');assert.equal(x.calls.at(-1).url,target);
  const y=setup();const missing=createNativeService({store:y.store,fetchImpl:y.fetchImpl,config:{...config,requireSetterRoute:true,discordRoutes:{}}});
  assert.equal(await missing.process(job),'retry_scheduled');assert.equal(y.calls.length,0);
  assert.equal(y.transitions[0][1].errorCode,'DISCORD_DESTINATION_MISSING');
});
test('deadline prevents claiming jobs without delivery and persistence budget',async()=>{
  const x=setup();let claims=0;
  x.store.claim=async()=>{claims++;return [job];};
  const service=createNativeService({store:x.store,config,fetchImpl:x.fetchImpl,now:()=>0,deadlineAt:30000});
  assert.deepEqual(await service.drain(),[]);assert.equal(claims,0);
});

const makeRes=()=>({headers:{},setHeader(key,value){this.headers[key]=value;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}});
const request={method:'POST',headers:{authorization:'Bearer test-secret'},body:{contact_id:contactId,location:{id:LOCATION_ID},customData:{setterId,totalSetters:'9'}}};
function api(action,service) {return createNativeHandler(action,{env:{WEBINAR_ROUTING_SECRET:'test-secret'},configFactory:()=>config,serviceFactory:()=>service});}
test('HTTP authenticates before touching service; turn returns ready only after successful update',async()=>{
  let invoked=0;
  const handler=api('turn',{reserveTurn:async(id,count)=>{invoked++;assert.equal(id,contactId);assert.equal(count,'9');return {...job,slot:7};}});
  let res=makeRes();await handler({...request,headers:{}},res);assert.equal(res.code,401);assert.equal(invoked,0);
  res=makeRes();await handler(request,res);assert.equal(res.code,200);assert.equal(res.body.slot,7);assert.equal(invoked,1);
  res=makeRes();await api('turn',{reserveTurn:async()=>{throw new Error('GHL_503');}})(request,res);assert.equal(res.code,503);assert.equal(res.headers['Retry-After'],'60');
});
test('HTTP Discord keeps GHL retrying queued/retry jobs and stops after known complete',async()=>{
  for(const status of ['queued','retry_scheduled','lease_lost','complete']) {
    const res=makeRes();await api('discord',{enqueueDiscord:async()=>job,drain:async()=>status==='queued'?[]:[status]})(request,res);
    assert.equal(res.code,status==='complete'?200:503);
  }
  const res=makeRes();await api('discord',{enqueueDiscord:async()=>({...job,status:'complete'}),drain:async()=>{throw new Error('Must not drain');}})(request,res);
  assert.equal(res.code,200);
});

for (const [revenue,expected] of [
  ['Entre 50.000 y 100.000 USD al mes',{prioritySlot:4}],
  ['Entre 30.000 y 50.000 USD al mes',{excludedSlot:4}],
]) test(`native service uses CRM revenue for ${revenue}`,async()=>{
  const x=setup({contact:{customFields:[{id:'revenue',value:revenue}]}});
  const service=createNativeService({store:x.store,fetchImpl:x.fetchImpl,config:{...config,routingMode:'priority_setter_4',revenueFieldId:'revenue'}});
  await service.reserveTurn(contactId,8);
  assert.deepEqual(x.transitions[0],['reserve',{campaignId:NATIVE_CAMPAIGN_ID,contactId,totalSetters:8,...expected}]);
});

test('reads GHL product field before reserving priority; existing buyers rotate elsewhere',async()=>{
  for(const product of [[],['Club']]) {
    const x=setup({contact:{customFields:[
      {id:'revenue',value:'Entre 50.000 y 100.000 USD al mes'},
      {id:'product',value:product},
    ]}});
    const service=createNativeService({store:x.store,fetchImpl:x.fetchImpl,config:{...config,routingMode:'priority_setter_4',revenueFieldId:'revenue',productAcquiredFieldId:'product'}});
    await service.reserveTurn(contactId,8);
    assert.equal(x.calls[0].method,'GET');
    assert.deepEqual(x.transitions[0][1],{campaignId:NATIVE_CAMPAIGN_ID,contactId,totalSetters:8,...(product.length?{excludedSlot:4}:{prioritySlot:4})});
  }
});
test('failed GHL lookup never reserves a priority turn',async()=>{
  const x=setup();
  const service=createNativeService({store:x.store,config:{...config,routingMode:'priority_setter_4',revenueFieldId:'revenue',productAcquiredFieldId:'product'},fetchImpl:async()=>response({},503)});
  await assert.rejects(service.reserveTurn(contactId,8),/GHL_503/);
  assert.equal(x.transitions.length,0);
});

test('unreadable product field still reserves Brenda and writes the selected turn',async()=>{
 const x=setup({contact:{customFields:[{id:'revenue',value:'Entre 50.000 y 100.000 USD al mes'},{id:'product',value:{invalid:true}}]}});
 x.store.reserve=async args=>{x.transitions.push(['reserve',args]);return {...job,slot:4};};
 const service=createNativeService({store:x.store,fetchImpl:x.fetchImpl,config:{...config,routingMode:'priority_setter_4',revenueFieldId:'revenue',productAcquiredFieldId:'product'}});
 const selected=await service.reserveTurn(contactId,8);
 assert.equal(selected.slot,4);
 assert.equal(x.transitions[0][1].prioritySlot,4);
 assert.equal(x.calls.at(-1).body.customFields[0].field_value,4);
});
