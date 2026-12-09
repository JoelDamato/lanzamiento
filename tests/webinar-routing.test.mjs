import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRoutingService,discordMessage,routingConfig,authorized,LOCATION_ID,REGISTRATION_TAG} from '../server/webinar-routing.js';
import handler from '../api/webinar-route.js';
const job={campaignId:'webinar:2026-10-28',contactId:'testcontact0001',setterId:'setteruser0001',setterName:'Tomás Mórtola',sequence:1,status:'pending_follower',attemptCount:1};
const config={key:'test',discordUrl:'https://discord.com/api/webhooks/123/fake?wait=true',roster:[{id:job.setterId,name:job.setterName}]};
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
function setup({contact={},discordStatus=200,followerStatus=200}={}) {
 const calls=[],transitions=[];
 const store={reserve:async(args)=>{transitions.push(['reserve',args]);return job;},claim:async()=>[],followerDone:async(j)=>{transitions.push(['followed']);return {...j,status:'pending_discord'};},complete:async(j,args)=>{transitions.push(['complete',args]);return {...j,status:'complete'};},retry:async(j,args)=>{transitions.push(['retry',j.status,args]);return j;}};
 const fetchImpl=async(url,options)=>{
  calls.push({url,method:options.method,body:options.body?JSON.parse(options.body):undefined});
  if(url.startsWith('https://discord.com'))return response(discordStatus===200?{id:'123456789'}:{retry_after:47},discordStatus);
  if(url.endsWith('/followers'))return response({followers:[job.setterId]},followerStatus);
  return response({contact:{id:job.contactId,locationId:LOCATION_ID,firstName:'Lead',tags:[REGISTRATION_TAG],followers:[],assignedTo:'existing-owner',...contact}});
 };
 return {service:createRoutingService({store,config,fetchImpl}),calls,transitions,store};
}
test('queues only contacts in the expected location with webinar tag',async()=>{
 const x=setup();await x.service.enqueue(job.contactId);assert.equal(x.transitions[0][0],'reserve');
 for(const contact of [{locationId:'other'},{tags:[]}]) {const x=setup({contact});await assert.rejects(x.service.enqueue(job.contactId));assert.equal(x.transitions.length,0);}
});
test('adds one follower without altering owner, then notifies common Discord',async()=>{
 const x=setup();assert.equal(await x.service.process(job),'complete');
 assert.deepEqual(x.calls[1].body,{followers:[job.setterId]});assert.equal(x.calls.some(c=>c.method==='PUT'),false);
 assert.match(x.calls[2].body.embeds[0].fields[1].value,/Tomás/);assert.deepEqual(x.calls[2].body.allowed_mentions,{parse:[]});
 assert.deepEqual(x.transitions.map(t=>t[0]),['followed','complete']);
});
test('existing follower is preserved and not added again',async()=>{
 const x=setup({contact:{followers:['someone-else',job.setterId]}});await x.service.process(job);assert.equal(x.calls.some(c=>c.url.endsWith('/followers')),false);
});
test('follower failure schedules retry without Discord message',async()=>{
 const x=setup({followerStatus:503});assert.equal(await x.service.process(job),'retry_scheduled');assert.equal(x.calls.some(c=>c.url.startsWith('https://discord.com')),false);assert.equal(x.transitions[0][1],'pending_follower');
});
test('Discord failure preserves follower stage and honors rate limit',async()=>{
 const x=setup({discordStatus:429});await x.service.process(job);assert.equal(x.transitions[1][1],'pending_discord');assert.equal(x.transitions[1][2].delaySeconds,47);
 const y=setup();await y.service.process({...job,status:'pending_discord'});assert.equal(y.calls.some(c=>c.url.endsWith('/followers')),false);
});
test('lost lease stops before Discord',async()=>{
 const x=setup();x.store.followerDone=async()=>null;assert.equal(await x.service.process(job),'lease_lost');assert.equal(x.calls.some(c=>c.url.startsWith('https://discord.com')),false);
});
test('webhook rejects unauthenticated calls before any processing',async()=>{
 const res={setHeader(){},status(n){this.code=n;return this;},json(d){this.body=d;return this;}};
 await handler({method:'POST',headers:{}},res);assert.equal(res.code,401);
 assert.equal(authorized({headers:{authorization:'Bearer abc'}},'abc'),true);assert.equal(authorized({headers:{authorization:'Bearer abd'}},'abc'),false);
});
test('roster needs nine distinct real IDs and feature remains off by default',()=>{
 assert.throws(()=>routingConfig({}),/ROUTING_DISABLED/);
 assert.throws(()=>routingConfig({WEBINAR_ROUTING_ENABLED:'true',WEBINAR_SETTER_IDS:'[]'}),/SETTERS_NOT_CONFIGURED/);
});
test('Discord message suppresses user mentions and excludes private phone/email',()=>{
 const message=discordMessage(job,{name:'<@123> **Lead**',phone:'+123456789',email:'private@example.com'});assert.deepEqual(message.allowed_mentions,{parse:[]});assert.equal(JSON.stringify(message).includes('private@example.com'),false);
});

test('shared deadline includes enqueue and prevents another slow cron job',async()=>{
 let clock=0, claims=0;
 const campaigns=[];
 const store={
  reserve:async(args)=>{clock+=5000;campaigns.push(args.campaignId);return job;},
  claim:async(args)=>{clock+=5000;claims++;campaigns.push(args.campaignId);return [job];},
  followerDone:async(j)=>{clock+=5000;return {...j,status:'pending_discord'};},
  complete:async(j)=>{clock+=5000;return {...j,status:'complete'};},
  retry:async()=>{throw new Error('No retry expected');},
 };
 const fetchImpl=async(url,options)=>{
  assert.ok(options.signal instanceof AbortSignal);clock+=8000;
  if(url.startsWith('https://discord.com'))return response({id:'123456789'});
  if(url.endsWith('/followers'))return response({followers:[job.setterId]});
  return response({contact:{id:job.contactId,locationId:LOCATION_ID,tags:[REGISTRATION_TAG],followers:[]}});
 };
 const service=createRoutingService({store,config,fetchImpl,now:()=>clock,campaignId:'isolated-test'});
 await service.enqueue(job.contactId);
 assert.deepEqual(await service.drain({maxJobs:3}),['complete']);
 assert.equal(clock,52000);
 assert.equal(claims,1);
 assert.deepEqual(campaigns,['isolated-test','isolated-test']);
});

test('does not start Discord when there is insufficient time to persist delivery',async()=>{
 let clock=0, sends=0, retry;
 const store={retry:async(j,options)=>{retry={status:j.status,...options};clock+=5000;return j;}};
 const fetchImpl=async(url)=>{
  if(url.startsWith('https://discord.com')){sends++;throw new Error('Should not send');}
  clock+=8000;
  return response({contact:{id:job.contactId,locationId:LOCATION_ID}});
 };
 const service=createRoutingService({store,config,fetchImpl,now:()=>clock,deadlineAt:20000});
 assert.equal(await service.process({...job,status:'pending_discord'}),'retry_scheduled');
 assert.equal(sends,0);
 assert.equal(retry.status,'pending_discord');
 assert.equal(retry.errorCode,'ROUTING_DEADLINE');
 assert.ok(clock<20000);
});
