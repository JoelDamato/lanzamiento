import {createCommunityStore,syncCommunity} from '../server/communities.js';
import { recordRegistration } from '../server/registration-history.js';
import { saveAttribution } from '../server/attribution.js';
import { createCaptureStore, verifyCapture, identityHash } from '../server/capture-store.js';
import { crmClient, emailValue, phoneValue, validEmail, validPhone } from '../server/launch-crm.js';
import { LAUNCH_KEY, LAUNCH_LABEL, PARTIAL_TAG, COMPLETE_TAG, QUALIFIED_TAG } from '../shared/launch.js';
import { createHmac } from 'node:crypto';
const FIRST_ORIGIN_FIELD='RiQFFRZIKDl3m282TAiC';
export const config={maxDuration:60};
export function createRegistrationHandler({record=recordRegistration,store=createCaptureStore(),env=process.env,call=crmClient(env),communities=createCommunityStore()}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Método no permitido'});
  if(!env.GHL_API_KEY||!env.GHL_LOCATION_ID||!env.GHL_REVENUE_FIELD_ID)return res.status(503).json({error:'El registro todavía no está disponible. Intentá nuevamente en unos minutos.'});
  const {name,revenue}=req.body||{};const email=emailValue(req.body?.email),phone=phoneValue(req.body?.phone);
  const options=['Más de 500.000 USD al mes','Entre 200.000 y 500.000 USD al mes','Entre 100.000 y 200.000 USD al mes','Entre 50.000 y 100.000 USD al mes','Entre 30.000 y 50.000 USD al mes','Entre 10.000 y 30.000 USD al mes','Menos de 10.000 USD al mes'];
  if(typeof name!=='string'||!name.trim()||name.length>150||!validEmail(email)||!validPhone(phone)||!options.includes(revenue))return res.status(400).json({error:'Revisá los datos del formulario.'});
  const receipt=verifyCapture(req.body.captureToken,env.GHL_API_KEY);
  if(!receipt)return res.status(400).json({error:'Volvé al primer paso para guardar tus datos.'});
  try{
   const session=await store.get(receipt.sid);
   if(!session||![identityHash('email:'+email),identityHash('phone:'+phone)].includes(session.identity_hash))return res.status(409).json({error:'Los datos no coinciden con el primer paso. Recargá la página para empezar de nuevo.'});
   const id=session.contact_id,path=`/contacts/${encodeURIComponent(id)}`;
   let attribution={status:'saved',saved:[]};
   if(!session.completed_at){
    const {contact}=await call(path,undefined,'GET');
    if(!contact||contact.locationId!==env.GHL_LOCATION_ID||!Array.isArray(contact.customFields))throw Error('CONTACT_UNAVAILABLE');
    const {customFields:definitions}=await call(`/locations/${encodeURIComponent(env.GHL_LOCATION_ID)}/customFields`,undefined,'GET');
    if(!Array.isArray(definitions))throw Error('ATTRIBUTION_DEFINITIONS_UNAVAILABLE');
    const community=await communities.assign(id,session.created_at);
    await syncCommunity(call,env.GHL_LOCATION_ID,id,community,definitions);
    // Frozen first-step attribution is authoritative. The final browser payload cannot replace it.
    await record({registrationId:session.id,contactId:id,receivedAt:new Date().toISOString(),page:session.page,referrer:session.referrer,attribution:session.attribution,contactFields:contact.customFields,definitions});
    const first=contact.customFields.find(f=>f.id===FIRST_ORIGIN_FIELD)?.value;
    const fields=[{id:env.GHL_REVENUE_FIELD_ID,field_value:revenue}];
    if(first==null||String(first).trim()==='')fields.push({id:FIRST_ORIGIN_FIELD,field_value:LAUNCH_LABEL});
    // A duplicate conflict must never become a successful phone-less registration.
    // Preserve the known email on a phone match; do not silently overwrite history.
    const savedEmail=emailValue(contact.email)||email;
    await call(path,{name:name.trim(),email:savedEmail,phone,customFields:fields},'PUT');
    attribution=await saveAttribution(call,env.GHL_LOCATION_ID,path,session.attribution,definitions,{replace:true});
    if(['failed','partial'].includes(attribution.status))throw Error('ATTRIBUTION_NOT_SYNCED');
    await call(`${path}/tags`,{tags:[COMPLETE_TAG]});
    await call(`${path}/tags`,{tags:[PARTIAL_TAG]},'DELETE');
    await call(`${path}/tags`,{tags:[QUALIFIED_TAG]},options.indexOf(revenue)<=4?'POST':'DELETE');
    await store.complete(session.id);
   }
   const payload=Buffer.from(JSON.stringify({id,campaign:LAUNCH_KEY,exp:Date.now()+7*86400000})).toString('base64url');
   return res.status(200).json({token:payload+'.'+createHmac('sha256',env.GHL_API_KEY).update(payload).digest('base64url'),attribution,registrationId:session.id});
  }catch(e){
   if(e.code==='CRM_DUPLICATE_CONTACT')return res.status(409).json({error:e.matchingField==='phone'
    ? 'Ese WhatsApp ya está asociado a otro contacto. Usá tu número real o el email con el que registraste ese número e intentá nuevamente.'
    : 'El email y el WhatsApp corresponden a contactos distintos. Revisá que ambos sean tuyos e intentá nuevamente.'});
   console.error('Registration failed:',e.message);return res.status(502).json({error:'No pudimos completar tu registro. Tus datos iniciales están guardados; intentá nuevamente.'});}
 };
}
export default createRegistrationHandler();
