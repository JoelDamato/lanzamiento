// Datos reales de la landing del Club (public/club/index.html):
//  - vendidos: contactos de GHL con la etiqueta de suscripción confirmada (CLUB_SOLD_TAG).
//  - ultimos: las últimas compras reales (nombre de pila y ciudad) para los avisos.
//  - viendo: visitantes con la página abierta en el último minuto (latido propio en Neon).
// Sin CLUB_SOLD_TAG o sin GHL no devuelve nada inventado: responde 503 y la página esconde los tres elementos.
import { crmClient } from '../server/launch-crm.js';
export const config={maxDuration:30};
const VIEW_WINDOW_S=60,CACHE_MS=10000,LAST=8;
export const firstName=v=>typeof v==='string'?(v.trim().split(/\s+/)[0]||'').slice(0,30):'';
export const place=c=>{const v=(c.city||c.state||'').toString().trim().slice(0,40);return v;};
export function createClubFeedHandler({env=process.env,call=crmClient(env),views=createViewStore(),now=()=>Date.now()}={}){
 let cache=null;
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'Método no permitido'});
  const tag=env.CLUB_SOLD_TAG;
  if(!tag||!env.GHL_API_KEY||!env.GHL_LOCATION_ID)return res.status(503).json({error:'No disponible'});
  const vid=String(req.query?.v||'');
  const viendoP=/^[a-z0-9]{6,40}$/.test(vid)?views.beat(vid):views.count();
  try{
   if(!cache||now()-cache.at>CACHE_MS){
    const r=await call('/contacts/search',{locationId:env.GHL_LOCATION_ID,page:1,pageLimit:LAST,filters:[{field:'tags',operator:'contains',value:[tag]}],sort:[{field:'dateAdded',direction:'desc'}]});
    const contacts=r.contacts||[];
    cache={at:now(),vendidos:Number(r.total)||contacts.length,ultimos:contacts.map(c=>({id:String(c.id),nombre:firstName(c.firstName||c.contactName),lugar:place(c),at:Date.parse(c.dateAdded)||now()})).filter(u=>u.nombre)};
   }
   const viendo=await viendoP.catch(()=>0);
   return res.status(200).json({vendidos:cache.vendidos,viendo,ultimos:cache.ultimos.map(({at,...u})=>({...u,hace_seg:Math.max(0,Math.round((now()-at)/1000))}))});
  }catch(e){console.error('Club feed failed:',e.message);return res.status(502).json({error:'No disponible'});}
 };
}
export function createViewStore({query,databaseUrl=process.env.DATABASE_URL||process.env.POSTGRES_URL}={}){
 let sql,ready;
 const exec=query||(async(text,params)=>{
  if(!databaseUrl)throw Error('DB_UNAVAILABLE');
  sql||=(await import('@neondatabase/serverless')).neon(databaseUrl);
  return sql.query(text,params,{fetchOptions:{signal:AbortSignal.timeout(4000)}});
 });
 const rows=async(q,p)=>{const r=await exec(q,p);return Array.isArray(r)?r:r.rows;};
 const init=()=>ready||=exec('CREATE TABLE IF NOT EXISTS public.club_viewers(id text PRIMARY KEY,seen_at timestamptz NOT NULL DEFAULT now())').catch(e=>{ready=null;throw e;});
 const count=async()=>Number((await rows(`SELECT count(*)::int AS n FROM public.club_viewers WHERE seen_at>now()-make_interval(secs=>${VIEW_WINDOW_S})`))[0]?.n)||0;
 return {
  count:async()=>{await init();return count();},
  beat:async id=>{await init();await rows('INSERT INTO public.club_viewers(id,seen_at) VALUES($1,now()) ON CONFLICT(id) DO UPDATE SET seen_at=now()',[id]);
   if(Math.random()<0.02)await rows("DELETE FROM public.club_viewers WHERE seen_at<now()-interval '1 hour'");return count();},
 };
}
export default createClubFeedHandler();
