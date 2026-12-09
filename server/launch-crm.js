export const emailValue = value => typeof value==='string'?value.trim().toLowerCase():'';
export const phoneValue = value => typeof value==='string'?value.replace(/[\s()-]/g,''):'';
export const validEmail = value => value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const validPhone = value => /^\+[1-9]\d{7,14}$/.test(value);
export function crmClient(env=process.env,fetchImpl=fetch){
 return async(path,body,method='POST')=>{
  const r=await fetchImpl('https://services.leadconnectorhq.com'+path,{method,headers:{Authorization:`Bearer ${env.GHL_API_KEY}`,Version:'2021-07-28','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  if(!r.ok){
   const detail=await r.json().catch(()=>null);
   const error=new Error('CRM_'+r.status);
   // Keep contact names/IDs and provider response bodies out of logs and the browser.
   if(r.status===400&&detail?.message==='This location does not allow duplicated contacts.'){
    error.code='CRM_DUPLICATE_CONTACT';
    error.matchingField=['phone','email'].includes(detail.meta?.matchingField)?detail.meta.matchingField:null;
   }
   throw error;
  }
  return r.json();
 };
}
