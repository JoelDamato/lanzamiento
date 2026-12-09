import {QUALIFIED_TAG} from '../shared/launch.js';
import {createNativeService,nativeConfig} from './webinar-native.js';

export const LAUNCH_CAMPAIGN_ID='webinar:2026-11-26:ghl';
export function launchRoutingConfig(env=process.env) {
  return nativeConfig({...env,WEBINAR_ROUTING_MODE:'round_robin'});
}
export function createLaunchRoutingService(options={}) {
  return createNativeService({...options,config:{...(options.config||launchRoutingConfig()),routingMode:'round_robin'},campaignId:LAUNCH_CAMPAIGN_ID,registrationTag:QUALIFIED_TAG});
}
