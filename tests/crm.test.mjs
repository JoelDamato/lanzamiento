import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createCaptureHandler} from '../api/capture.js';
import {createRegistrationHandler} from '../api/register.js';
import {createCommunityStore} from '../server/communities.js';
import {createCaptureStore} from '../server/capture-store.js';
import {recordRegistration} from '../server/registration-history.js';
import {ATTRIBUTION_KEYS} from '../shared/attribution.js';
import {COMPLETE_TAG,PARTIAL_TAG,QUALIFIED_TAG} from '../shared/launch.js';
const {PGlite}=createRequire('/Users/jota/metricas-back/package.json')('@electric-sql/pglite');
const env={GHL_API_KEY:'testing-secret',GHL_LOCATION_ID:'location',GHL_REVENUE_FIELD_ID:'revenue'};
const response=()=>({code:200,setHeader(){},status(c){this.code=c;return this},json(b){this.body=b;return this}});
const full={name:'QA Test',email:'qa@example.invalid',phone:'+12025550118',revenue:'Entre 30.000 y 50.000 USD al mes'};
async function fixture(){
 const db=new PGlite();await db.exec(fs.readFileSync(new URL('../server/capture-schema.sql',import.meta.url),'utf8'));await db.exec(fs.readFileSync(new URL('../server/registration-history-schema.sql',import.meta.url),'utf8'));
 await db.exec(fs.readFileSync(new URL('../server/community-schema.sql',import.meta.url),'utf8'));
 await db.query("INSERT INTO webinar_communities SELECT 'webinar-2026-11-26',d,'QA Comunidad','https://chat.whatsapp.com/QA','2026-11-17'::timestamptz FROM generate_series(1,10) d");
 const query=(q,p)=>db.query(q,p);const store=createCaptureStore({query});const communities=createCommunityStore({query});
 const fields=[...ATTRIBUTION_KEYS.map(k=>({id:k,fieldKey:'contact.'+k})),{id:'community',name:'Webinar 26/11 - Comunidad'},{id:'community_url',name:'Webinar 26/11 - Enlace comunidad'}];
 const contact={id:'testcontact',locationId:'location',customFields:[{id:'utm_source',value:'october'},{id:'adname',value:'old-ad'},{id:'RiQFFRZIKDl3m282TAiC',value:'INSTAGRAM'}],tags:[]};
 const calls=[];let fail=false;let failure=Error('CRM_503');const matches={};
 const call=async(path,body,method='POST')=>{
  calls.push({path,body,method});if(fail&&method==='PUT'&&(failure.code!=='CRM_DUPLICATE_CONTACT'||body?.phone))throw failure;
  if(path.startsWith('/contacts/search/duplicate?')){const q=new URL('https://test'+path).searchParams;return {contact:matches[q.has('email')?'email':'phone']||null};}
  if(path.endsWith('/customFields'))return {customFields:fields};
  if(path.endsWith('/tags')){contact.tags=method==='DELETE'?contact.tags.filter(t=>!body.tags.includes(t)):[...new Set([...contact.tags,...body.tags])];return {};}
  if(method==='PUT'){Object.assign(contact,Object.fromEntries(Object.entries(body).filter(([k])=>k!=='customFields')));for(const f of body.customFields||[]){contact.customFields=contact.customFields.filter(x=>x.id!==f.id);contact.customFields.push({id:f.id,value:f.field_value});}return {contact};}
  return {contact};
 };
 return {db,contact,calls,store,matches,fail:(error)=>{fail=true;if(error)failure=error},capture:createCaptureHandler({env,store,call,communities}),register:createRegistrationHandler({env,store,call,communities,record:input=>recordRegistration(input,{query})})};
}
async function capture(f,body={}){const r=response();await f.capture({method:'POST',body:{captureId:randomUUID(),email:full.email,consent:true,attribution:{utm_source:'ig',utm_campaign:'november'},...body}},r);return r;}
async function finish(f,token,body={}){const r=response();await f.register({method:'POST',body:{...full,captureToken:token,...body}},r);return r;}
test('partial capture persists November source without completing or replacing historical GHL attribution',async()=>{
 const f=await fixture();try{const id=randomUUID();const r=await capture(f,{captureId:id});assert.equal(r.code,200);assert.ok(r.body.captureToken);assert.deepEqual(f.contact.tags,[PARTIAL_TAG]);assert.equal(f.contact.customFields.find(x=>x.id==='utm_source').value,'october');const s=await f.store.get(id);assert.equal(s.campaign,'webinar-2026-11-26');assert.equal(s.attribution.utm_campaign,'november');assert.equal(s.completed_at,null);
 await capture(f,{captureId:id});assert.equal(f.calls.filter(x=>x.path==='/contacts/upsert').length,1);
 }finally{await f.db.close();}
});
test('completion freezes captured UTM, preserves first origin, clears stale fields, removes partial and routes qualified once',async()=>{
 const f=await fixture();try{const c=await capture(f);const r=await finish(f,c.body.captureToken,{attribution:{utm_campaign:'tampered'}});assert.equal(r.code,200);assert.ok(r.body.token);
 assert.deepEqual(f.contact.tags,[COMPLETE_TAG,QUALIFIED_TAG]);assert.equal(f.contact.customFields.find(x=>x.id==='adname').value,'');assert.equal(f.contact.customFields.find(x=>x.id==='utm_campaign').value,'november');assert.equal(f.contact.customFields.find(x=>x.id==='RiQFFRZIKDl3m282TAiC').value,'INSTAGRAM');
 const count=f.calls.length;await finish(f,c.body.captureToken);assert.equal(f.calls.length,count);const rows=(await f.db.query('select * from webinar_registration_attribution')).rows;assert.equal(rows.length,1);assert.equal(rows[0].webinar_key,'webinar-2026-11-26');assert.equal(rows[0].previous_contact_attribution.adname,'old-ad');assert.equal(rows[0].attribution.utm_campaign,'november');
 }finally{await f.db.close();}
});
test('phone-first and no UTM never inherit October and lower revenue is not routed',async()=>{
 const f=await fixture();try{f.contact.tags.push(QUALIFIED_TAG);const c=await capture(f,{email:'',phone:full.phone,attribution:{}});const r=await finish(f,c.body.captureToken,{revenue:'Menos de 10.000 USD al mes'});assert.equal(r.code,200);assert.deepEqual(f.contact.tags,[COMPLETE_TAG]);assert.equal(f.contact.customFields.find(x=>x.id==='utm_source').value,'');const rows=(await f.db.query('select attribution from webinar_registration_attribution')).rows;assert.deepEqual(rows[0].attribution,{});}finally{await f.db.close();}
});
test('invalid receipt, changed identity and missing consent cannot complete or trigger workflow',async()=>{
 const f=await fixture();try{assert.equal((await capture(f,{consent:false})).code,400);assert.equal(f.calls.length,0);assert.equal((await finish(f,'invalid')).code,400);const c=await capture(f);assert.equal((await finish(f,c.body.captureToken,{email:'other@example.invalid'})).code,409);assert.ok(!f.contact.tags.includes(COMPLETE_TAG));}finally{await f.db.close();}
});
test('CRM sync failure does not mark complete or emit registration tags',async()=>{
 const f=await fixture();try{const c=await capture(f);f.fail();const r=await finish(f,c.body.captureToken);assert.equal(r.code,502);assert.ok(!f.contact.tags.includes(COMPLETE_TAG));}finally{await f.db.close();}
});

test('new capture checks both identifiers and creates with email AND phone',async()=>{
 const f=await fixture();try{await capture(f,{phone:'+541122223333'});const upsert=f.calls.find(c=>c.path==='/contacts/upsert');assert.equal(upsert.body.email,full.email);assert.equal(upsert.body.phone,'+541122223333');assert.equal(f.calls.filter(c=>c.path.startsWith('/contacts/search/duplicate?')).length,2);}finally{await f.db.close();}
});

test('duplicate phone never completes a phone-less registration or routes the setter',async()=>{
 const f=await fixture();try{const c=await capture(f);f.fail(Object.assign(Error('CRM_400'),{code:'CRM_DUPLICATE_CONTACT',matchingField:'phone'}));const r=await finish(f,c.body.captureToken);assert.equal(r.code,409);assert.ok(!r.body.token);assert.ok(!f.contact.tags.includes(COMPLETE_TAG));assert.ok(!f.contact.tags.includes(QUALIFIED_TAG));const updates=f.calls.filter(c=>c.method==='PUT'&&c.body.email);assert.equal(updates.length,1);assert.equal(updates[0].body.phone,full.phone);}finally{await f.db.close();}
});

test('phone-only match reuses existing contact and preserves its historical email',async()=>{
 const f=await fixture();try{f.contact.email='historic@example.invalid';f.matches.phone=f.contact;const c=await capture(f,{phone:full.phone});assert.equal(c.code,200);assert.equal(f.calls.filter(x=>x.path==='/contacts/upsert').length,0);const r=await finish(f,c.body.captureToken);assert.equal(r.code,200);assert.equal(f.contact.phone,full.phone);assert.equal(f.contact.email,'historic@example.invalid');const row=(await f.db.query('select contact_id from webinar_capture_sessions')).rows[0];assert.equal(row.contact_id,f.contact.id);}finally{await f.db.close();}
});
test('conflicting email and phone stop before any partial record, community, or workflow',async()=>{
 const f=await fixture();try{f.matches.email={id:'one'};f.matches.phone={id:'two'};const r=await capture(f,{phone:full.phone});assert.equal(r.code,409);assert.ok(!r.body.captureToken);assert.equal(f.calls.filter(x=>x.method!=='GET').length,0);assert.equal((await f.db.query('select * from webinar_capture_sessions')).rows.length,0);}finally{await f.db.close();}
});
test('same contact matching both fields is reused without creating a duplicate',async()=>{
 const f=await fixture();try{f.matches.email=f.contact;f.matches.phone=f.contact;const c=await capture(f,{phone:full.phone});assert.equal(c.code,200);assert.equal(f.calls.filter(x=>x.path==='/contacts/upsert').length,0);}finally{await f.db.close();}
});
