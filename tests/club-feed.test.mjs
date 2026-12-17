import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClubFeedHandler} from '../api/club-feed.js';
const res=()=>({code:200,setHeader(){},status(c){this.code=c;return this},json(b){this.body=b;return this}});
const env={GHL_API_KEY:'k',GHL_LOCATION_ID:'l',CLUB_SOLD_TAG:'club - suscripto'};
test('sin etiqueta configurada no devuelve datos',async()=>{
 const r=res();await createClubFeedHandler({env:{...env,CLUB_SOLD_TAG:''},call:async()=>{throw Error('no')},views:{}})({method:'GET',query:{}},r);
 assert.equal(r.code,503);
});
test('devuelve vendidos, últimas compras reales y viendo',async()=>{
 const calls=[];const t=Date.parse('2026-12-17T12:00:00Z');
 const call=async(p,b)=>{calls.push(b);return {total:9,contacts:[{id:'a',firstName:'Lucía Marta',city:'Rosario',dateAdded:'2026-12-17T11:58:00Z'},{id:'b',firstName:'',contactName:''}]};};
 const r=res();await createClubFeedHandler({env,call,views:{beat:async id=>7,count:async()=>0},now:()=>t})({method:'GET',query:{v:'abc123xyz'}},r);
 assert.equal(r.code,200);
 assert.deepEqual(r.body,{vendidos:9,viendo:7,ultimos:[{id:'a',nombre:'Lucía',lugar:'Rosario',hace_seg:120}]});
 assert.deepEqual(calls[0].filters[0].value,['club - suscripto']);
});
test('si falla el CRM responde 502 sin inventar',async()=>{
 const r=res();await createClubFeedHandler({env,call:async()=>{throw Error('CRM_500')},views:{count:async()=>0}})({method:'GET',query:{}},r);
 assert.equal(r.code,502);
});
