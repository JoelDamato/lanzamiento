import {authorized} from '../server/webinar-routing.js';
import {createNativeService,nativeConfig} from '../server/webinar-native.js';
export const config={maxDuration:60};
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET') return res.status(405).json({error:'method_not_allowed'});
  if(!authorized(req,process.env.CRON_SECRET)) return res.status(401).json({error:'unauthorized'});
  if(process.env.WEBINAR_ROUTING_ENABLED!=='true') return res.status(200).json({status:'disabled'});
  try {
    const config=nativeConfig();
    const service=createNativeService({config});
    const health=await service.health();
    const results=await service.drain({maxJobs:20});
    const degraded=health.staleAwaitingWorkflow>0;
    return res.status(degraded?503:200).json({results,health,...(degraded?{status:'degraded',error:'workflow_followup_missing'}:{})});
  } catch {return res.status(503).json({error:'retry_failed'});}
}
