import {createCommunityHandler} from '../server/community-redirect.js';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {createCommunityStore,syncCommunity} from '../server/communities.js';
import {crmClient} from '../server/launch-crm.js';
import {LAUNCH_KEY} from '../shared/launch.js';
export const config={maxDuration:60};
export function createWhatsappHandler({env=process.env,store=createCommunityStore(),call=crmClient(env),now=()=>new Date()}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET')return createCommunityHandler({store,now})(req,res);
  if(req.method!=='POST')return res.status(405).json({error:'Método no permitido'});
  let id;
  if(req.body?.token){
   try{
    const [payload,signature,extra]=String(req.body.token).split('.');
    const expected=createHmac('sha256',env.GHL_API_KEY).update(payload||'').digest('base64url');
    if(extra||!signature||signature.length!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))throw Error('INVALID');
    const data=JSON.parse(Buffer.from(payload,'base64url').toString());
    if(!/^[A-Za-z0-9_-]{1,120}$/.test(data.id||'')||data.campaign!==LAUNCH_KEY||!(data.exp>Date.now()))throw Error('INVALID');id=data.id;
   }catch{return res.status(401).json({error:'Volvé a completar el registro para acceder.'});}
  }
  try{
   const community=id?await store.assign(id,now()):await store.current(now());
   if(!community)throw Error('COMMUNITY_NOT_CONFIGURED');
   if(id){
    await syncCommunity(call,env.GHL_LOCATION_ID,id,community);
    try{await call(`/contacts/${encodeURIComponent(id)}/tags`,{tags:['webinar 26-11-2026 - clic grupo']});}catch(e){console.warn('Community click tag failed:',e.message);}
   }
   return res.status(200).json({url:community.invite_url,community:community.day});
  }catch(e){console.error('Community access failed:',e.message);return res.status(503).json({error:'No pudimos recuperar tu comunidad. Intentá nuevamente en unos minutos.'});}
 };
}
export default createWhatsappHandler();
