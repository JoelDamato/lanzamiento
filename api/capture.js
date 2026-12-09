import {createCommunityStore,syncCommunity} from '../server/communities.js';
import { createCaptureStore, identityHash, isUuid, signCapture } from '../server/capture-store.js';
import { crmClient, emailValue, phoneValue, validEmail, validPhone } from '../server/launch-crm.js';
import { PARTIAL_TAG } from '../shared/launch.js';
export const config={maxDuration:60};
export function createCaptureHandler({store=createCaptureStore(),env=process.env,call=crmClient(env),communities=createCommunityStore()}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Método no permitido'});
  const {captureId,consent}=req.body||{};
  const email=emailValue(req.body?.email),phone=phoneValue(req.body?.phone);
  if(!isUuid(captureId)||consent!==true||(!email&&!phone)||(email&&!validEmail(email))||(phone&&!validPhone(phone)))return res.status(400).json({error:'Ingresá un email o teléfono válido y aceptá recibir la información de la clase.'});
  if(!env.GHL_API_KEY||!env.GHL_LOCATION_ID)return res.status(503).json({error:'Intentá nuevamente en unos minutos.'});
  try{
   const hash=identityHash(email?'email:'+email:'phone:'+phone);
   let session=await store.get(captureId);
   if(session&&session.identity_hash!==hash)return res.status(409).json({error:'Los datos cambiaron. Recargá la página para empezar de nuevo.'});
   if(!session){
    // Resolve BOTH identifiers before creating a partial email-only record.
    const lookup=async(key,value)=>value?(await call('/contacts/search/duplicate?'+new URLSearchParams({locationId:env.GHL_LOCATION_ID,[key]:value}),undefined,'GET')).contact:null;
    const [byEmail,byPhone]=await Promise.all([lookup('email',email),lookup('number',phone)]);
    if(byEmail?.id&&byPhone?.id&&byEmail.id!==byPhone.id)return res.status(409).json({error:'El correo y el WhatsApp corresponden a fichas distintas. Revisá tus datos o pedile a tu asesor que los unifique antes de continuar.'});
    const existing=byEmail?.id?byEmail:byPhone?.id?byPhone:null;
    const result=existing?{contact:existing}:await call('/contacts/upsert',{locationId:env.GHL_LOCATION_ID,...(email?{email}:{}),...(phone?{phone}:{}),createNewIfDuplicateAllowed:false});
    if(!result.contact?.id)throw Error('CONTACT_MISSING');
    session=await store.save({id:captureId,contactId:result.contact.id,identityHash:hash,attribution:req.body.attribution,page:req.body.registrationPage,referrer:req.body.registrationReferrer})||await store.get(captureId);
    if(session.identity_hash!==hash)throw Error('SESSION_CONFLICT');
   }
   const community=await communities.assign(session.contact_id,session.created_at);
   await syncCommunity(call,env.GHL_LOCATION_ID,session.contact_id,community);
   if(!session.completed_at)await call(`/contacts/${encodeURIComponent(session.contact_id)}/tags`,{tags:[PARTIAL_TAG]});
   return res.status(200).json({captureToken:signCapture(session,env.GHL_API_KEY),stage:session.completed_at?'complete':'partial'});
  }catch(error){console.error('Capture failed:',error.message);return res.status(502).json({error:'No pudimos guardar tus datos. Intentá nuevamente.'});}
 };
}
export default createCaptureHandler();
