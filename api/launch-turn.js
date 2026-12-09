import {createNativeHandler} from '../server/webinar-native-http.js';
import {createLaunchRoutingService,launchRoutingConfig} from '../server/launch-routing.js';
export const config={maxDuration:60};
const options={serviceFactory:createLaunchRoutingService,configFactory:launchRoutingConfig,processImmediately:true};
const turn=createNativeHandler('turn',options);
const discord=createNativeHandler('discord',options);
export default function handler(req,res) {
  return (req.query?.action==='discord'?discord:turn)(req,res);
}
