import {createHash} from 'node:crypto';
const SETTER_ID=/^[a-zA-Z0-9]{10,40}$/;
export const discordDestinationKey=url=>createHash('sha256').update(url).digest('hex');

function webhookUrl(value) {
  let url;
  try {url=new URL(value);} catch {throw new Error('DISCORD_NOT_CONFIGURED');}
  if(url.origin!=='https://discord.com' || url.username || url.password
    || !/^\/api\/webhooks\/\d+\/[^/]+$/.test(url.pathname)) throw new Error('DISCORD_NOT_CONFIGURED');
  // A configured webhook is the entire destination. Do not accept query-string
  // overrides (for example a different thread) from configuration or callers.
  url.search='';url.hash='';url.searchParams.set('wait','true');
  return url.toString();
}

export function discordDestinations(env=process.env) {
  let data;
  try {data=JSON.parse(env.DISCORD_WEBINAR_SETTER_ROUTES||'{}');} catch {throw new Error('DISCORD_ROUTES_INVALID');}
  if(!data || Array.isArray(data) || typeof data!=='object' || Object.keys(data).length>50) throw new Error('DISCORD_ROUTES_INVALID');
  const discordRoutes=Object.create(null);
  for(const [setterId,value] of Object.entries(data)) {
    if(!SETTER_ID.test(setterId))throw new Error('DISCORD_ROUTES_INVALID');
    const entry=typeof value==='string'?{webhookUrl:value}:value;
    if(!entry || typeof entry!=='object' || Array.isArray(entry)
      || (entry.channelId!==undefined && !/^\d{1,30}$/.test(entry.channelId)))throw new Error('DISCORD_ROUTES_INVALID');
    discordRoutes[setterId]={webhookUrl:webhookUrl(entry.webhookUrl),channelId:entry.channelId||null};
  }
  const requireSetterRoute=env.DISCORD_WEBINAR_REQUIRE_SETTER_ROUTE==='true';
  const discordUrl=env.DISCORD_WEBINAR_WEBHOOK_URL?webhookUrl(env.DISCORD_WEBINAR_WEBHOOK_URL):null;
  if(!requireSetterRoute && !discordUrl)throw new Error('DISCORD_NOT_CONFIGURED');
  if(requireSetterRoute && !Object.keys(discordRoutes).length)throw new Error('DISCORD_ROUTES_INVALID');
  return {discordRoutes,discordUrl,requireSetterRoute};
}

export function discordDestination(config,setterId) {
  const route=config.discordRoutes?.[setterId];
  if(route)return route;
  if(config.requireSetterRoute || !config.discordUrl)throw new Error('DISCORD_DESTINATION_MISSING');
  return {webhookUrl:config.discordUrl,channelId:null};
}

export function discordRetrySeconds(response,data={}) {
  // Discord supplies decimal seconds. Respect both body and header, use the
  // longer delay when they disagree, and add one second for clock/network skew.
  const values=[data.retry_after,response.headers?.get?.('Retry-After'),response.headers?.get?.('X-RateLimit-Reset-After')]
    .map(Number).filter(value=>Number.isFinite(value)&&value>0);
  return Math.min(86400,Math.ceil(values.length?Math.max(...values):60)+1);
}
