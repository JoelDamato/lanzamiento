import {readFile} from 'node:fs/promises';
import {neon} from '@neondatabase/serverless';
const url=process.env.DATABASE_URL || process.env.POSTGRES_URL;
if(!url) throw new Error('Missing DATABASE_URL');
const sql=neon(url);
const schema=await readFile(new URL('../server/webinar-priority-schema.sql',import.meta.url),'utf8');
await sql.query('DO $migration$ BEGIN\n'+schema+'\nEND $migration$;');
console.log('Priority routing schema ready; existing reservations preserved');
