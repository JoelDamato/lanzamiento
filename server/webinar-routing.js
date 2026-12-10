import { timingSafeEqual } from 'node:crypto';
import { createRotationStore } from './rotation-store.js';

export const CAMPAIGN_ID = 'webinar:2026-10-28';
export const LOCATION_ID = 'WU2z8kl23Dr3IyBW1hv5';
export const REGISTRATION_TAG = 'webinar 28-10-2026 - registrado';
export const SETTER_NAMES = Object.freeze([
  'Tomás Mórtola', 'Ignacio Joaquin Irusta', 'Fabian Mendarte',
  'Valentina Suarez', 'Brenda Damato', 'Agostina Vigliocco',
  'María Eugenia Soliz', 'Sebastián Aman', 'Edwin Mendez',
]);

export function authorized(req, secret) {
  const value = req.headers?.authorization;
  if (!secret || typeof value !== 'string') return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(value);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function routingConfig(env = process.env) {
  if (env.WEBINAR_ROUTING_ENABLED !== 'true') throw new Error('ROUTING_DISABLED');
  const ids = JSON.parse(env.WEBINAR_SETTER_IDS || '[]');
  if (!Array.isArray(ids) || ids.length !== SETTER_NAMES.length || new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9]{10,40}$/.test(id))) throw new Error('SETTERS_NOT_CONFIGURED');
  if (!env.GHL_API_KEY || env.GHL_LOCATION_ID !== LOCATION_ID || !(env.DATABASE_URL || env.POSTGRES_URL)) throw new Error('ROUTING_NOT_CONFIGURED');
  const discordUrl = new URL(env.DISCORD_WEBINAR_WEBHOOK_URL || '');
  if (discordUrl.protocol !== 'https:' || discordUrl.hostname !== 'discord.com' || !/^\/api\/webhooks\/\d+\/[^/]+$/.test(discordUrl.pathname)) throw new Error('DISCORD_NOT_CONFIGURED');
  discordUrl.searchParams.set('wait', 'true');
  return {key:env.GHL_API_KEY, discordUrl:discordUrl.toString(), roster:ids.map((id,i)=>({id,name:SETTER_NAMES[i]}))};
}

function safeText(value, max=200) {
  return String(value || '').replace(/[\r\n]/g,' ').replace(/([\\`*_~|<>])/g,'\\$1').slice(0,max) || 'Sin nombre';
}
export function discordMessage(job, contact) {
  const name = contact.name || [contact.firstName,contact.lastName].filter(Boolean).join(' ');
  if (['webinar:2026-11-26:ghl','desafio:2026-12-17:ghl'].includes(job.campaignId)) {
    const phone = String(contact.phone || '').trim();
    const digits = phone.replace(/[+\s()-]/g, '');
    const whatsapp = /^[1-9]\d{7,14}$/.test(digits)
      ? `\n💬 [Hablar por WhatsApp](https://wa.me/${digits})` : '';
    return {
      allowed_mentions: {parse: []},
      embeds: [{
        title: '🔔 Nuevo lead registrado | Escribile',
        color: 3447003,
        description: `👤 **Nombre:** ${safeText(name)}\n📞 **Teléfono:** ${phone ? safeText(phone) : 'No informado'}\n\n${whatsapp.trim()}\n\n🔗 [Ver contacto en GHL](https://app.gohighlevel.com/v2/location/${LOCATION_ID}/contacts/detail/${encodeURIComponent(job.contactId)})`,
      }],
    };
  }
  return {
    allowed_mentions:{parse:[]},
    embeds:[{
      title:'Nuevo registro al webinar · 28/10',
      color:2450411,
      fields:[
        {name:'Contacto',value:safeText(name),inline:true},
        {name:'Setter seguidor',value:safeText(job.setterName),inline:true},
        {name:'Abrir contacto en GHL',value:`https://app.gohighlevel.com/v2/location/${LOCATION_ID}/contacts/detail/${encodeURIComponent(job.contactId)}`},
      ],
      footer:{text:`Webinar 28/10 · Registro ${job.sequence} · ${job.contactId}`},
    }],
  };
}

const PROVIDER_TIMEOUT_MS = 8000;
const DATABASE_TIMEOUT_MS = 5000;
// claim + contact read + add follower + persist follower + Discord + complete.
const FULL_JOB_BUDGET_MS = 3 * PROVIDER_TIMEOUT_MS + 3 * DATABASE_TIMEOUT_MS;

export function createRoutingService({store, config, fetchImpl=fetch, campaignId=CAMPAIGN_ID, now=Date.now, deadlineAt=now()+55000}={}) {
  config ||= routingConfig();
  store ||= createRotationStore({deadlineAt,now});
  const remaining = () => deadlineAt - now();
  function providerSignal() {
    // Leave time to persist success or a retry before the overall deadline.
    const available = Math.floor(remaining() - DATABASE_TIMEOUT_MS);
    if (available <= 0) throw new Error('ROUTING_DEADLINE');
    return AbortSignal.timeout(Math.min(PROVIDER_TIMEOUT_MS, available));
  }
  async function ghl(path, {method='GET',body}={}) {
    const response = await fetchImpl(`https://services.leadconnectorhq.com${path}`,{
      method,headers:{Authorization:`Bearer ${config.key}`,Version:'2021-07-28','Content-Type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body),signal:providerSignal(),
    });
    if (!response.ok) throw new Error(`GHL_${response.status}`);
    return response.json();
  }
  async function getContact(contactId) {
    const {contact} = await ghl(`/contacts/${encodeURIComponent(contactId)}`);
    if (!contact || contact.locationId !== LOCATION_ID) throw new Error('WRONG_LOCATION');
    return contact;
  }
  async function enqueue(contactId) {
    if(typeof contactId !== 'string' || !/^[a-zA-Z0-9]{10,40}$/.test(contactId)) throw new Error('INVALID_CONTACT');
    const contact = await getContact(contactId);
    if (!contact.tags?.includes(REGISTRATION_TAG)) throw new Error('NOT_REGISTERED');
    return store.reserve({campaignId,contactId,roster:config.roster});
  }
  async function process(job) {
    try {
      const contact = await getContact(job.contactId);
      if (job.status === 'pending_follower') {
        if (!contact.followers?.includes(job.setterId)) {
          const added = await ghl(`/contacts/${encodeURIComponent(job.contactId)}/followers`,{method:'POST',body:{followers:[job.setterId]}});
          if(!added.followers?.includes(job.setterId) && !added.followersAdded?.includes(job.setterId)) throw new Error('FOLLOWER_NOT_CONFIRMED');
        }
        job = await store.followerDone(job);
        if (!job) return 'lease_lost';
      }
      if(job.status !== 'pending_discord') return 'invalid_stage';
      // Do not start a new Discord delivery without its full request/persistence
      // budget: aborting a message after Discord accepted it can duplicate it.
      if(remaining() < PROVIDER_TIMEOUT_MS + DATABASE_TIMEOUT_MS) throw new Error('ROUTING_DEADLINE');
      const response = await fetchImpl(config.discordUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(discordMessage(job,contact)),signal:providerSignal()});
      if(!response.ok) {
        const err = new Error(`DISCORD_${response.status}`);
        if(response.status === 429) {
          const data = await response.json().catch(()=>({}));
          err.retryAfter = Math.min(86400,Math.max(30,Math.ceil(Number(data.retry_after)||60)));
        }
        throw err;
      }
      const message = await response.json();
      if(!message.id) throw new Error('DISCORD_UNCONFIRMED');
      return await store.complete(job,{messageId:message.id}) ? 'complete' : 'lease_lost';
    } catch(error) {
      // No provider URLs, tokens, contact data or response bodies enter logs/state.
      const errorCode = /^(GHL_\d+|DISCORD_\d+|WRONG_LOCATION|FOLLOWER_NOT_CONFIRMED|DISCORD_UNCONFIRMED|ROUTING_DEADLINE)$/.test(error.message)?error.message:'DELIVERY_FAILED';
      const delaySeconds = error.retryAfter || Math.min(3600,30*2**Math.min(job.attemptCount || 1,7));
      await store.retry(job,{errorCode,delaySeconds});
      return 'retry_scheduled';
    }
  }
  async function drain({contactId=null,maxJobs=3}={}) {
    const results=[];
    // The deadline starts when the service is created, before enqueue, and is
    // never reset between jobs. Don't acquire a lease we lack time to process.
    for(let n=0;n<maxJobs && remaining()>=FULL_JOB_BUDGET_MS;n++) {
      const [job] = await store.claim({campaignId,contactId,limit:1,leaseSeconds:180});
      if(!job) break;
      results.push(await process(job));
    }
    return results;
  }
  return {enqueue,drain,process};
}
