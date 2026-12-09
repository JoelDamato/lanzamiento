import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {recordRegistration, safePage} from '../server/registration-history.js';
import {createRegistrationHandler} from '../api/register.js';
const require=createRequire('/Users/jota/metricas-back/package.json');
const {PGlite}=require('@electric-sql/pglite');

test('history keeps separate immutable submissions and previous values, including absent UTM',async()=>{
 const db=new PGlite(); await db.exec(fs.readFileSync(new URL('../server/registration-history-schema.sql',import.meta.url),'utf8'));
 const input={contactId:'contact123',receivedAt:new Date().toISOString(),page:'https://taller.matirandazzook.com/1?email=private',referrer:'javascript:alert(1)',attribution:{utm_source:'ig',utm_campaign:'new'},contactFields:[{id:'c1',value:'old'},{id:'ad',value:'old ad'}],definitions:[{id:'c1',fieldKey:'contact.utm_campaign'},{id:'ad',fieldKey:'contact.utm_adname',name:'adname'}]};
 const query=(q,p)=>db.query(q,p);
 await recordRegistration(input,{query});await recordRegistration({...input,attribution:{}},{query});
 const rows=(await db.query('select * from webinar_registration_attribution order by recorded_at')).rows;
 assert.equal(rows[0].previous_contact_attribution.adname,'old ad');assert.equal(rows.length,2);assert.equal(rows[0].attribution.utm_campaign,'new');assert.equal(rows[0].previous_contact_attribution.utm_campaign,'old');assert.deepEqual(rows[1].attribution,{});assert.equal(rows[0].page,'https://taller.matirandazzook.com/1');assert.equal(rows[0].referrer,null);
 await assert.rejects(db.query("update webinar_registration_attribution set attribution='{}'"),/append-only/);
 await assert.rejects(db.query('delete from webinar_registration_attribution'),/append-only/);await db.close();
 assert.equal(safePage('not a url'),null);
});
