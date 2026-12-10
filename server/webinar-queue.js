import {QueueClient} from '@vercel/queue';
import {createNativeService,NATIVE_CAMPAIGN_ID} from './webinar-native.js';
import {LAUNCH_CAMPAIGN_ID} from './launch-routing.js';
import {DESAFIO_REGISTERED_TAG} from '../shared/launch.js';

const supportedCampaign=id=>[NATIVE_CAMPAIGN_ID,LAUNCH_CAMPAIGN_ID].includes(id);

export const WEBINAR_DISCORD_TOPIC='webinar-discord-20261028';
export const LAUNCH_DISCORD_TOPIC='webinar-discord-20261126';
// Unpinned delivery lets subsequent production deploys repair credentials or
// channel routes for queued work. PostgreSQL keeps the permanent idempotency.
export const webinarQueue=new QueueClient({region:'iad1',deploymentId:null});

export async function publishDiscordJob(job,{send=webinarQueue.send,timeoutMs=20000}={}) {
  if(!supportedCampaign(job.campaignId) || !/^[a-zA-Z0-9]{10,40}$/.test(job.contactId))throw new Error('INVALID_QUEUE_MESSAGE');
  let timer;
  try {
    // If the publish response is lost/slow, GHL gets 503 and retries the same
    // idempotency key. A publish already accepted by Queues remains deduplicated.
    return await Promise.race([
      send(job.campaignId===LAUNCH_CAMPAIGN_ID?LAUNCH_DISCORD_TOPIC:WEBINAR_DISCORD_TOPIC,{campaignId:job.campaignId,contactId:job.contactId},{
        idempotencyKey:`${job.campaignId}:${job.contactId}`,retentionSeconds:604800,
      }),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('QUEUE_PUBLISH_TIMEOUT')),timeoutMs);}),
    ]);
  } finally {clearTimeout(timer);}
}

export function pendingRetrySeconds(job,now=Date.now()) {
  const pendingUntil=Math.max(Date.parse(job?.nextAttemptAt)||0,Date.parse(job?.leaseExpiresAt)||0);
  return Math.min(86400,Math.max(5,Math.ceil((pendingUntil-now)/1000)+1));
}

export function createDiscordQueueProcessor({serviceFactory=createNativeService,env=process.env,now=Date.now}={}) {
  return async function processMessage(message) {
    if(!supportedCampaign(message?.campaignId) || typeof message?.contactId!=='string'
      || !/^[a-zA-Z0-9]{10,40}$/.test(message.contactId))throw new Error('INVALID_QUEUE_MESSAGE');
    // A temporarily disabled worker must not acknowledge pending deliveries.
    if(env.WEBINAR_QUEUE_ENABLED!=='true')throw new Error('QUEUE_DISABLED');
    const service=serviceFactory({now,deadlineAt:now()+55000,...(message.campaignId===LAUNCH_CAMPAIGN_ID?{campaignId:LAUNCH_CAMPAIGN_ID,registrationTag:DESAFIO_REGISTERED_TAG}:{})});
    const before=await service.state(message.contactId);
    if(before?.status==='complete')return;
    if(!before)throw new Error('QUEUE_JOB_MISSING');
    if(pendingRetrySeconds(before,now())>5) {
      const error=new Error('QUEUE_JOB_PENDING');error.afterSeconds=pendingRetrySeconds(before,now());throw error;
    }
    await service.drain({contactId:message.contactId,maxJobs:1});
    const after=await service.state(message.contactId);
    if(after?.status==='complete')return;
    // An empty claim means a lease is busy or backoff is active, not success.
    const error=new Error('QUEUE_JOB_PENDING');error.afterSeconds=pendingRetrySeconds(after,now());throw error;
  };
}

export function discordQueueRetry(error,metadata={}) {
  // Only structurally invalid messages are poison. Valid jobs remain queued
  // until completed or the seven-day retention expires; the daily DB consumer
  // remains a reconciliation path beyond that retention window.
  if(error?.message==='INVALID_QUEUE_MESSAGE')return {acknowledge:true};
  if(Number.isFinite(error?.afterSeconds))return {afterSeconds:Math.min(86400,Math.max(5,Math.ceil(error.afterSeconds)))};
  return {afterSeconds:Math.min(3600,30*2**Math.min(Number(metadata.deliveryCount)||1,7))};
}
