import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';
import {communityDay,createCommunityStore} from '../server/communities.js';import {createWhatsappHandler} from '../api/whatsapp.js';
const {PGlite}=createRequire('/Users/jota/metricas-back/package.json')('@electric-sql/pglite');
test('ARG 19:45 exact cutoff across all ten cohorts, prelaunch and late visitors',()=>{
 assert.equal(communityDay('2026-11-16T22:00:00Z'),1);
 for(let d=17;d<=25;d++){assert.equal(communityDay(`2026-11-${d}T22:44:59.999Z`),d-16);assert.equal(communityDay(`2026-11-${d}T22:45:00.000Z`),d-15)}
 assert.equal(communityDay('2026-11-26T22:45:00Z'),10);assert.equal(communityDay('2026-12-01T00:00:00Z'),10);
});
test('saved contact cohort survives cutoff and repeat requests; missing cohort does not fall back to old invite',async()=>{
 const db=new PGlite();try{await db.exec(fs.readFileSync(new URL('../server/community-schema.sql',import.meta.url),'utf8'));const query=(q,p)=>db.query(q,p);await db.query("INSERT INTO webinar_communities VALUES ('webinar-2026-11-26',1,'Uno','https://chat.whatsapp.com/ONE','2026-11-17'),('webinar-2026-11-26',2,'Dos','https://chat.whatsapp.com/TWO','2026-11-17T22:45:00Z')");const store=createCommunityStore({query});assert.equal((await store.assign('a','2026-11-17T22:44:59Z')).day,1);assert.equal((await store.assign('a','2026-11-17T22:45:01Z')).day,1);assert.equal((await store.assign('b','2026-11-17T22:45:01Z')).day,2);assert.equal((await store.current('2026-11-17T22:45:00Z')).day,2);await assert.rejects(store.assign('c','2026-11-18T22:45:00Z'),/NOT_CONFIGURED/);assert.equal((await db.query('select * from webinar_community_assignments')).rows.length,2);}finally{await db.close()}
});
test('invalid registration token cannot retrieve a saved cohort; anonymous visit uses current cohort',async()=>{
 const response=()=>({code:200,setHeader(){},status(c){this.code=c;return this},json(b){this.body=b;return this}});let reads=0;const handler=createWhatsappHandler({env:{GHL_API_KEY:'test'},store:{current:async()=>{reads++;return {day:2,invite_url:'https://chat.whatsapp.com/TWO'}}}});const bad=response();await handler({method:'POST',body:{token:'fake'}},bad);assert.equal(bad.code,401);assert.equal(reads,0);const anon=response();await handler({method:'POST',body:{}},anon);assert.equal(anon.body.community,2);
});

test('signed contact uses saved community and requires successful CRM sync before exposing invite',async()=>{
 const {createHmac}=await import('node:crypto');const payload=Buffer.from(JSON.stringify({id:'qa',campaign:'webinar-2026-11-26',exp:Date.now()+60000})).toString('base64url');const token=payload+'.'+createHmac('sha256','test').update(payload).digest('base64url');
 const saved={name:'Uno',day:1,invite_url:'https://chat.whatsapp.com/ONE'};let writes=[];let fail=false;const handler=createWhatsappHandler({env:{GHL_API_KEY:'test',GHL_LOCATION_ID:'loc'},store:{assign:async id=>{assert.equal(id,'qa');return saved;}},call:async(path,body,method)=>{if(method==='GET')return {customFields:[{id:'name',name:'Webinar 26/11 - Comunidad'},{id:'url',name:'Webinar 26/11 - Enlace comunidad'}]};if(fail)throw Error('CRM_FAIL');writes.push(body);return {};}});
 const response=()=>({setHeader(){},status(c){this.code=c;return this},json(b){this.body=b;return this}});let r=response();await handler({method:'POST',body:{token}},r);assert.equal(r.code,200);assert.equal(r.body.url,saved.invite_url);assert.equal(writes[0].customFields[1].field_value,saved.invite_url);fail=true;r=response();await handler({method:'POST',body:{token}},r);assert.equal(r.code,503);assert.equal(r.body.url,undefined);
});

test('public redirect is uncached and fails closed when today has no community',async()=>{
 const {createCommunityHandler}=await import('../server/community-redirect.js');const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},send(b){this.body=b},redirect(c,url){this.code=c;this.url=url}});const r=response();await createCommunityHandler({store:{current:async()=>({invite_url:'https://chat.whatsapp.com/TWO'})}})({method:'GET'},r);assert.equal(r.code,302);assert.match(r.headers['Cache-Control'],/no-store/);const bad=response();await createCommunityHandler({store:{current:async()=>undefined}})({method:'GET'},bad);assert.equal(bad.code,503);assert.equal(bad.url,undefined);
});
