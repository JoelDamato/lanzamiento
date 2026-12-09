import { authorized, routingConfig, createRoutingService, LOCATION_ID } from '../server/webinar-routing.js';
export const config = {maxDuration:60};
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method !== 'POST') return res.status(405).json({error:'method_not_allowed'});
  if(!authorized(req,process.env.WEBINAR_ROUTING_SECRET)) return res.status(401).json({error:'unauthorized'});
  try {routingConfig();} catch {return res.status(503).json({error:'routing_not_ready'});}
  const body=req.body || {};
  // Standard GHL Webhook includes contact_id and a nested location object;
  // explicit custom data and direct API clients can use camelCase instead.
  const contactId=body.contactId ?? body.contact_id ?? body.customData?.contactId;
  const locationId=body.locationId ?? body.location?.id ?? body.customData?.locationId;
  if(locationId !== LOCATION_ID) return res.status(400).json({error:'invalid_location'});
  try {
    const service=createRoutingService();
    const job=await service.enqueue(contactId);
    const results=await service.drain({contactId,maxJobs:1});
    const status=job.status==='complete'?'complete':results[0] || 'queued';
    // GHL retries failed webhook deliveries; a queued job is not yet delivered.
    if(status !== 'complete') res.setHeader('Retry-After','60');
    return res.status(status==='complete'?200:503).json({accepted:true,status});
  } catch(e) {
    const code = ['INVALID_CONTACT','WRONG_LOCATION','NOT_REGISTERED'].includes(e.message)?400:502;
    return res.status(code).json({error:code===400?'invalid_contact':'routing_failed'});
  }
}
