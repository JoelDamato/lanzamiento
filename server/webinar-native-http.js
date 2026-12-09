import {authorized} from './webinar-routing.js';
import {createNativeService,nativeConfig,parseNativePayload} from './webinar-native.js';
import {publishDiscordJob} from './webinar-queue.js';

export function createNativeHandler(action,{env=process.env,serviceFactory=createNativeService,configFactory=nativeConfig,publishJob=publishDiscordJob,processImmediately=false}={}) {
  return async function handler(req,res) {
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='POST') return res.status(405).json({error:'method_not_allowed'});
    if(!authorized(req,env.WEBINAR_ROUTING_SECRET)) return res.status(401).json({error:'unauthorized'});
    let config;
    try {config=configFactory(env);} catch {return res.status(503).json({error:'routing_not_ready'});}
    try {
      const {contactId,setterId,totalSetters}=parseNativePayload(req.body||{});
      const service=serviceFactory({config});
      if(action==='turn') {
        const job=await service.reserveTurn(contactId,totalSetters);
        return res.status(200).json({accepted:true,status:'turn_ready',slot:job.slot});
      }
      const job=await service.enqueueDiscord(contactId,setterId);
      if(job.status!=='complete' && env.WEBINAR_QUEUE_ENABLED==='true') {
        await publishJob(job);
        if(!processImmediately) return res.status(200).json({accepted:true,status:'queued'});
      }
      const results=job.status==='complete'?[]:await service.drain({contactId,maxJobs:1});
      const status=job.status==='complete'?'complete':results[0]||'queued';
      if(status!=='complete') res.setHeader('Retry-After','60');
      return res.status(status==='complete'?200:503).json({accepted:true,status});
    } catch(error) {
      const invalid=['INVALID_CONTACT','WRONG_LOCATION','NOT_REGISTERED','INVALID_SETTER','INVALID_TOTAL_SETTERS','SETTER_WRONG_LOCATION'].includes(error.message);
      const code=invalid?400:error.message==='SETTER_CONFLICT'?409:503;
      if(code===503) res.setHeader('Retry-After','60');
      return res.status(code).json({error:invalid?'invalid_request':code===409?'setter_conflict':'routing_retry_required'});
    }
  };
}
