import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discordDestinations,discordDestination,discordRetrySeconds} from '../server/webinar-discord-destinations.js';
const first='setternative001',second='setternative002';
const general='https://discord.com/api/webhooks/123/general',specific='https://discord.com/api/webhooks/456/specific';
test('each setter uses its configured private webhook and channel metadata',()=>{
  const config=discordDestinations({DISCORD_WEBINAR_SETTER_ROUTES:JSON.stringify({[first]:{webhookUrl:specific,channelId:'456789'}}),DISCORD_WEBINAR_WEBHOOK_URL:general});
  assert.deepEqual(discordDestination(config,first),{webhookUrl:specific+'?wait=true',channelId:'456789'});
  assert.deepEqual(discordDestination(config,second),{webhookUrl:general+'?wait=true',channelId:null});
});
test('strict routing disables general fallback and accepts no caller-controlled destination',()=>{
  const config=discordDestinations({DISCORD_WEBINAR_SETTER_ROUTES:JSON.stringify({[first]:specific}),DISCORD_WEBINAR_REQUIRE_SETTER_ROUTE:'true'});
  assert.equal(discordDestination(config,first).webhookUrl,specific+'?wait=true');
  assert.throws(()=>discordDestination(config,second),/DISCORD_DESTINATION_MISSING/);
  assert.throws(()=>discordDestinations({DISCORD_WEBINAR_REQUIRE_SETTER_ROUTE:'true'}),/DISCORD_ROUTES_INVALID/);
});
test('rejects invalid/private destinations and strips webhook query overrides',()=>{
  for(const value of ['https://example.com/api/webhooks/123/x','http://discord.com/api/webhooks/123/x','https://discord.com:444/api/webhooks/123/x','https://user:pass@discord.com/api/webhooks/123/x']) {
    assert.throws(()=>discordDestinations({DISCORD_WEBINAR_WEBHOOK_URL:value}),/DISCORD_NOT_CONFIGURED/);
  }
  const config=discordDestinations({DISCORD_WEBINAR_WEBHOOK_URL:general+'?thread_id=999&wait=false#token'});
  assert.equal(config.discordUrl,general+'?wait=true');
  for(const routes of ['[]','null','bad','{"__proto__":{"webhookUrl":"https://discord.com/api/webhooks/123/x"}}'])assert.throws(()=>discordDestinations({DISCORD_WEBINAR_SETTER_ROUTES:routes,DISCORD_WEBINAR_WEBHOOK_URL:general}));
});
test('429 honors decimal body and headers without fixed per-webhook rate assumptions',()=>{
  const response={headers:new Headers({'Retry-After':'2.4','X-RateLimit-Reset-After':'3.1'})};
  assert.equal(discordRetrySeconds(response,{retry_after:1.5}),5);
  assert.equal(discordRetrySeconds({},{}),61);
  assert.equal(discordRetrySeconds({},{retry_after:100000}),86400);
});
