import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {priorityReservation} from '../server/webinar-priority.js';
import {createNativeStore} from '../server/webinar-native-store.js';
const config={routingMode:'priority_setter_4',revenueFieldId:'revenue'};
for(const value of ['Entre 50.000 y 100.000 USD al mes','Entre 100.000 y 200.000 USD al mes','Entre 200.000 y 500.000 USD al mes','Más de 500.000 USD al mes']) {
 test(`priority: ${value}`,()=>assert.deepEqual(priorityReservation({customFields:[{id:'revenue',value}]},config,8),{prioritySlot:4}));
}
for(const value of ['Entre 30.000 y 50.000 USD al mes','Entre 10.000 y 30.000 USD al mes','Menos de 10.000 USD al mes',undefined,{},'unexpected']) {
 test(`regular: ${JSON.stringify(value)}`,()=>assert.deepEqual(priorityReservation({customFields:[{id:'revenue',value}]},config,8),{excludedSlot:4}));
}
test('rollback mode restores normal reservations',()=>assert.deepEqual(priorityReservation({}, {...config,routingMode:'round_robin'},8),{}));
test('reject priority when branch 4 is absent',()=>assert.throws(()=>priorityReservation({},config,3),/PRIORITY_SLOT_NOT_AVAILABLE/));
test('priority calls use parameterized database overload',async()=>{
 const calls=[];const store=createNativeStore({query:async(sql,params)=>{calls.push(params);return [];}});
 await store.reserve({campaignId:'test',contactId:'contact',totalSetters:8,prioritySlot:4});
 await store.reserve({campaignId:'test',contactId:'contact',totalSetters:8,excludedSlot:4});
 assert.deepEqual(calls,[['test','contact',8,4,null],['test','contact',8,null,4]]);
});
test('live priority counter, concurrent retries and return to round robin', {skip:!process.env.PRIORITY_TEST_DATABASE_URL,timeout:60000},async()=>{
 const {neon}=await import('@neondatabase/serverless');
 const sql=neon(process.env.PRIORITY_TEST_DATABASE_URL);
 const store=createNativeStore({databaseUrl:process.env.PRIORITY_TEST_DATABASE_URL});
 const campaignId=`priority-test-${randomUUID()}`;
 const reserve=(contactId,extra={})=>store.reserve({campaignId,contactId,totalSetters:8,...extra});
 try {
  for(let n=1;n<=3;n++) assert.equal((await reserve(`old-${n}`)).slot,n);
  const first=await reserve('high',{prioritySlot:4}); assert.equal(first.slot,4);
  const repeats=await Promise.all(Array.from({length:8},()=>reserve('high',{excludedSlot:4})));
  assert.ok(repeats.every(job=>job.slot===4 && job.sequence===first.sequence));
  assert.equal((await reserve('regular',{excludedSlot:4})).slot,5);
  const jobs=await Promise.all(Array.from({length:14},(_,n)=>reserve(`regular-${n}`,{excludedSlot:4})));
  const counts={};for(const j of jobs) counts[j.slot]=(counts[j.slot]||0)+1;
  assert.equal(counts[4],undefined);assert.deepEqual(Object.values(counts),Array(7).fill(2));
  const restored=[];for(let n=0;n<8;n++)restored.push((await reserve(`restored-${n}`)).slot);
  assert.deepEqual([...restored].sort(),[1,2,3,4,5,6,7,8]);
  assert.equal((await reserve('high')).slot,4);
 } finally {
  await sql.query('DELETE FROM public.webinar_native_jobs WHERE campaign_id=$1',[campaignId]);
  await sql.query('DELETE FROM public.webinar_native_campaigns WHERE campaign_id=$1',[campaignId]);
 }
});

test('live catch-up skips exactly five turns then includes setter 4 automatically', {skip:!process.env.PRIORITY_TEST_DATABASE_URL,timeout:60000},async()=>{
 const {neon}=await import('@neondatabase/serverless');
 const sql=neon(process.env.PRIORITY_TEST_DATABASE_URL);
 const store=createNativeStore({databaseUrl:process.env.PRIORITY_TEST_DATABASE_URL});
 const campaignId=`catchup-test-${randomUUID()}`;
 const reserve=contactId=>store.reserve({campaignId,contactId,totalSetters:8});
 try {
  // Start immediately before setter 4, as well as testing preserved existing jobs.
  for(let n=1;n<=3;n++)await reserve(`old-${n}`);
  await sql.query('UPDATE public.webinar_native_campaigns SET setter4_skips_remaining=5 WHERE campaign_id=$1',[campaignId]);
  const first=await reserve('first'); assert.equal(first.slot,5);
  await Promise.all(Array.from({length:8},()=>reserve('first')));
  const [remaining]=await sql.query('SELECT setter4_skips_remaining AS n FROM public.webinar_native_campaigns WHERE campaign_id=$1',[campaignId]);
  assert.equal(remaining.n,4);
  const jobs=await Promise.all(Array.from({length:42},(_,n)=>reserve(`new-${n}`)));
  const ordered=[first,...jobs].sort((a,b)=>a.sequence-b.sequence);
  assert.ok(ordered.slice(0,35).every(j=>j.slot!==4));
  assert.equal(ordered[35].slot,4);
  const counts={};for(const j of ordered.slice(0,35))counts[j.slot]=(counts[j.slot]||0)+1;
  assert.deepEqual(Object.values(counts),Array(7).fill(5));
  assert.deepEqual(ordered.slice(35).map(j=>j.slot).sort(),[1,2,3,4,5,6,7,8]);
  assert.equal((await reserve('old-1')).slot,1);
  const [final]=await sql.query('SELECT setter4_skips_remaining AS n FROM public.webinar_native_campaigns WHERE campaign_id=$1',[campaignId]);
  assert.equal(final.n,0);
 } finally {
  await sql.query('DELETE FROM public.webinar_native_jobs WHERE campaign_id=$1',[campaignId]);
  await sql.query('DELETE FROM public.webinar_native_campaigns WHERE campaign_id=$1',[campaignId]);
 }
});

for (const value of [['Club'], ['Meg 2.1'], 'Club', {}, [''] , [], '', null, undefined]) {
 test(`priority checks purchased products: ${JSON.stringify(value)}`,()=>{
  const purchased=Array.isArray(value)?value.some(v=>typeof v==='string' && v.trim()):typeof value==='string' && value.trim()!=='';
  const contact={customFields:[{id:'revenue',value:'Entre 50.000 y 100.000 USD al mes'},{id:'product',value}]};
  assert.deepEqual(priorityReservation(contact,{...config,productAcquiredFieldId:'product'},8),purchased?{excludedSlot:4}:{prioritySlot:4});
 });
}
test('missing customFields cannot establish high revenue',()=>{
 assert.deepEqual(priorityReservation({}, {...config,productAcquiredFieldId:'product'},8),{excludedSlot:4});
});

for (const product of [{unexpected:true}, [42], [null,{bad:true}], false, 123]) {
 test(`unreadable purchase check still prioritizes eligible lead: ${JSON.stringify(product)}`,()=>{
  const contact={customFields:[null,{id:'revenue',value:'Entre 50.000 y 100.000 USD al mes'},{id:'product',value:product}]};
  assert.deepEqual(priorityReservation(contact,{...config,productAcquiredFieldId:'product'},8),{prioritySlot:4});
 });
}
test('confirmed purchase wins over malformed entries and duplicate product fields',()=>{
 const contact={customFields:[{id:'revenue',value:'Entre 50.000 y 100.000 USD al mes'},{id:'product',value:{}},{id:'product',value:['Club',42]}]};
 assert.deepEqual(priorityReservation(contact,{...config,productAcquiredFieldId:'product'},8),{excludedSlot:4});
});
test('product parser failure is contained and does not block Brenda',()=>{
 const field={id:'product',get value(){throw new Error('unexpected provider shape');}};
 const contact={customFields:[{id:'revenue',value:'Entre 50.000 y 100.000 USD al mes'},field]};
 assert.deepEqual(priorityReservation(contact,{...config,productAcquiredFieldId:'product'},8),{prioritySlot:4});
});
test('unavailable product configuration preserves revenue qualification',()=>{
 for(const value of ['Entre 50.000 y 100.000 USD al mes','Menos de 10.000 USD al mes']) {
  assert.deepEqual(priorityReservation({customFields:[{id:'revenue',value}]},{...config,productCheckUnavailable:true},8),value.startsWith('Entre')?{prioritySlot:4}:{excludedSlot:4});
 }
});
