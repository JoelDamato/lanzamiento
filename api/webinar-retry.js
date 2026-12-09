import { authorized, routingConfig, createRoutingService } from '../server/webinar-routing.js';
import { nativeConfig, createNativeService } from '../server/webinar-native.js';
export const config = {maxDuration:60};
export function createRetryHandler({env=process.env,now=Date.now,nativeFactory=createNativeService,legacyFactory=createRoutingService,
  nativeConfigFactory=nativeConfig,legacyConfigFactory=routingConfig}={}) {
  return async function handler(req,res) {
    res.setHeader('Cache-Control','no-store');
    if(req.method !== 'GET') return res.status(405).json({error:'method_not_allowed'});
    if(!authorized(req,env.CRON_SECRET)) return res.status(401).json({error:'unauthorized'});
    if(env.WEBINAR_ROUTING_ENABLED !== 'true') return res.status(200).json({status:'disabled'});
    // Both consumers share one request deadline. Each service checks the
    // remaining budget before claiming another job; the old queue is preserved
    // during migration without allowing two independent 55-second runs.
    const deadlineAt=now()+55000;
    const results={},health={},errors=[];
    for(const [name,factory,configFactory] of [
      ['native',nativeFactory,nativeConfigFactory],['legacy',legacyFactory,legacyConfigFactory],
    ]) {
      try {
        const service=factory({config:configFactory(env),now,deadlineAt});
        if(name==='native' && service.health) {
          health.native=await service.health();
          if(health.native.staleAwaitingWorkflow>0) errors.push('native_awaiting_workflow');
        }
        results[name]=await service.drain({maxJobs:20});
      }
      catch {errors.push(name);}
    }
    const payload={results,...(Object.keys(health).length?{health}:{})};
    return res.status(errors.length?503:200).json(errors.length?{...payload,status:'degraded',error:'retry_failed',queues:errors}:payload);
  };
}
export default createRetryHandler();
