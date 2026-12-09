import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { LAUNCH_KEY } from '../shared/launch.js';
import { sanitizeAttribution } from '../shared/attribution.js';
import { safePage } from './registration-history.js';
export const identityHash = value => createHash('sha256').update(value).digest('hex');
export const isUuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export function signCapture(session, key) {
 const data=Buffer.from(JSON.stringify({sid:session.id,campaign:LAUNCH_KEY,exp:Date.now()+7*86400000})).toString('base64url');
 return data+'.'+createHmac('sha256',key).update(data).digest('base64url');
}
export function verifyCapture(token,key) {
 try {
  const [data,sig,extra]=String(token||'').split('.');
  const expected=createHmac('sha256',key).update(data||'').digest('base64url');
  if(extra||!sig||sig.length!==expected.length||!timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return null;
  const body=JSON.parse(Buffer.from(data,'base64url').toString());
  return body.campaign===LAUNCH_KEY&&body.exp>Date.now()&&isUuid(body.sid)?body:null;
 } catch{return null;}
}
export function createCaptureStore({query,databaseUrl=process.env.DATABASE_URL||process.env.POSTGRES_URL}={}) {
 let sql;
 const exec=query||async function(text,params){
  if(!databaseUrl)throw Error('CAPTURE_DATABASE_UNAVAILABLE');
  sql ||= (await import('@neondatabase/serverless')).neon(databaseUrl);
  return sql.query(text,params,{fetchOptions:{signal:AbortSignal.timeout(5000)}});
 };
 const rows=async(q,p)=>{const r=await exec(q,p);return Array.isArray(r)?r:r.rows;};
 return {
  get:async id=>(await rows('SELECT * FROM public.webinar_capture_sessions WHERE id=$1 AND campaign=$2',[id,LAUNCH_KEY]))[0],
  save:async s=>(await rows(`INSERT INTO public.webinar_capture_sessions(id,campaign,contact_id,identity_hash,attribution,page,referrer)
   VALUES($1,$2,$3,$4,$5::jsonb,$6,$7) ON CONFLICT(id) DO NOTHING RETURNING *`,[s.id,LAUNCH_KEY,s.contactId,s.identityHash,JSON.stringify(sanitizeAttribution(s.attribution)),safePage(s.page),safePage(s.referrer)]))[0],
  complete:async id=>exec('UPDATE public.webinar_capture_sessions SET completed_at=coalesce(completed_at,now()),synced_at=now() WHERE id=$1 AND campaign=$2',[id,LAUNCH_KEY]),
 };
}
