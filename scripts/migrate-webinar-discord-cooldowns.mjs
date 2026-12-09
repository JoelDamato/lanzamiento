import {readFile} from 'node:fs/promises';
import {neon} from '@neondatabase/serverless';
const url=process.env.DATABASE_URL||process.env.POSTGRES_URL;
if(!url)throw new Error('DATABASE_URL_MISSING');
try {
  const sql=neon(url);
  const schema=await readFile(new URL('../server/webinar-discord-cooldown-schema.sql',import.meta.url),'utf8');
  await sql.query('DO $migration$ BEGIN\n'+schema+'\nEND $migration$;');
  console.log('Discord shared cooldown schema ready');
}catch{console.error('DISCORD_COOLDOWN_MIGRATION_FAILED');process.exitCode=1;}
