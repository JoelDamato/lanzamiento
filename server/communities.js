import {LAUNCH_KEY} from '../shared/launch.js';
// First cohort starts 17 Nov. The next cohort opens at 19:45 ARG (22:45 UTC).
export function communityDay(now = new Date()) {
 const firstCutoff=Date.parse('2026-11-17T19:45:00-03:00');
 return Math.max(1,Math.min(10,2+Math.floor((new Date(now).getTime()-firstCutoff)/86400000)));
}
export function createCommunityStore({query,databaseUrl=process.env.DATABASE_URL||process.env.POSTGRES_URL}={}) {
 let sql;
 const exec=query||(async(q,p)=>{if(!databaseUrl)throw Error('COMMUNITY_DATABASE_UNAVAILABLE');sql||=(await import('@neondatabase/serverless')).neon(databaseUrl);return sql.query(q,p,{fetchOptions:{signal:AbortSignal.timeout(5000)}})});
 const rows=async(q,p)=>{const r=await exec(q,p);return Array.isArray(r)?r:r.rows;};
 const get=async contactId=>(await rows(`SELECT c.* FROM webinar_community_assignments a JOIN webinar_communities c USING(campaign,day) WHERE a.campaign=$1 AND a.contact_id=$2`,[LAUNCH_KEY,contactId]))[0];
 return {
  get,
  current:async(now=new Date())=>(await rows('SELECT * FROM webinar_communities WHERE campaign=$1 AND day=$2',[LAUNCH_KEY,communityDay(now)]))[0],
  assign:async(contactId,now=new Date())=>{
   const existing=await get(contactId);if(existing)return existing;
   const day=communityDay(now);
   await exec(`INSERT INTO webinar_community_assignments(campaign,contact_id,day)
    SELECT campaign,$2,day FROM webinar_communities WHERE campaign=$1 AND day=$3
    ON CONFLICT(campaign,contact_id) DO NOTHING`,[LAUNCH_KEY,contactId,day]);
   const assigned=await get(contactId);if(!assigned)throw Error('COMMUNITY_NOT_CONFIGURED');return assigned;
  }
 };
}
export async function syncCommunity(call,locationId,contactId,community,definitions){
 if(!community)throw Error('COMMUNITY_NOT_CONFIGURED');
 const defs=definitions||(await call(`/locations/${encodeURIComponent(locationId)}/customFields`,undefined,'GET')).customFields;
 const fields=[['Webinar 26/11 - Comunidad',community.name],['Webinar 26/11 - Enlace comunidad',community.invite_url]].map(([name,value])=>{const f=defs?.find(x=>x.name===name&&(!x.model||x.model==='contact'));if(!f)throw Error('COMMUNITY_FIELD_MISSING');return {id:f.id,field_value:value}});
 await call(`/contacts/${encodeURIComponent(contactId)}`,{customFields:fields},'PUT');
}
