import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdvisorHandler, advisorWhatsapp } from '../api/mi-asesor.js';
const fields = (name, link) => ({customFields:[{id:'t4wuwvA3ttgiJOCMviBw',value:name},{id:'s8c6GejwM14rq7JT2MVA',value:link}]});
test('advisor link only uses matching CRM advisor and a safe WhatsApp number',()=>{
 assert.equal(advisorWhatsapp(fields('Asesor Test','https://wa.me/5491112345678'),'Asesor Test'),'https://wa.me/5491112345678');
 assert.equal(advisorWhatsapp(fields('Otro asesor','https://wa.me/5491112345678'),'Asesor Test'),null);
 for(const link of ['javascript:alert(1)','https://evil.example/123456789','https://wa.me.evil.example/123456789','abc']) assert.equal(advisorWhatsapp(fields('Asesor Test',link),'Asesor Test'),null);
});
test('phone lookup normalizes formatting and refuses a mismatching contact',async()=>{
 for(const matches of [true,false]) {
  const handler=createAdvisorHandler({env:{GHL_API_KEY:'test',GHL_LOCATION_ID:'location'},fetchImpl:async url=>{
   assert.equal(new URL(url).searchParams.get('number'),'+5491112345678');
   return {ok:true,json:async()=>({contact:{id:'contact1',locationId:'location',phone:matches?'+5491112345678':'+5491112345679',...fields('Asesor Test','https://wa.me/5491199999999')}})};
  },store:{get:async()=>({setterId:'setter1',setterName:'Asesor Test'})}});
  const res={setHeader(){},status(c){this.code=c;return this},json(b){this.body=b;return this}};
  await handler({method:'POST',body:{identifier:'+54 (911) 1234-5678'}},res);
  assert.equal(res.code,200);assert.equal(res.body.status,matches?'found':'not_found');
  if(matches)assert.equal(res.body.whatsappUrl,'https://wa.me/5491199999999');
 }
});
