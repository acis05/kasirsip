import Fastify from 'fastify';
import pg from 'pg';
import staticFiles from '@fastify/static';
import {timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const app=Fastify({logger:true});
if(!process.env.DATABASE_URL || !process.env.ADMIN_TOKEN || process.env.ADMIN_TOKEN.length<32) throw Error('DATABASE_URL and ADMIN_TOKEN (32+ chars) required');
const db=new pg.Pool({connectionString:process.env.DATABASE_URL});
await db.query(`CREATE TABLE IF NOT EXISTS ads(id serial primary key,title text not null, url text not null, active boolean not null default true, starts timestamptz not null default now(), ends timestamptz not null);`);
await app.register(staticFiles,{root:fileURLToPath(new URL('./public/',import.meta.url)),prefix:'/admin/'});
async function auth(req,reply){const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+process.env.ADMIN_TOKEN);if(a.length!==b.length||!timingSafeEqual(a,b))return reply.code(401).send({error:'Unauthorized'});}
app.get('/health',async()=>{await db.query('SELECT 1');return {ok:true}});
app.get('/v1/ads',async()=> (await db.query('SELECT id,title,url FROM ads WHERE active AND starts<=now() AND ends>now() ORDER BY id DESC LIMIT 10')).rows);
app.get('/v1/admin/ads',{preHandler:auth},async()=> (await db.query('SELECT * FROM ads ORDER BY id DESC')).rows);
app.post('/v1/admin/ads',{preHandler:auth,schema:{body:{type:'object',required:['title','url','ends'],additionalProperties:false,properties:{title:{type:'string',minLength:1,maxLength:120},url:{type:'string',maxLength:1000},ends:{type:'string'}}}}},async(req,reply)=>{const {title,url,ends}=req.body;let u;try{u=new URL(url)}catch{return reply.code(400).send({error:'Invalid URL'})}if(u.protocol!=='https:'||!Number.isFinite(Date.parse(ends))||Date.parse(ends)<=Date.now())return reply.code(400).send({error:'HTTPS URL and future end date required'});return (await db.query('INSERT INTO ads(title,url,ends) VALUES($1,$2,$3) RETURNING *',[title,u.href,ends])).rows[0]});
app.delete('/v1/admin/ads/:id',{preHandler:auth,schema:{params:{type:'object',properties:{id:{type:'integer',minimum:1}},required:['id']}}},async(req)=>{await db.query('UPDATE ads SET active=false WHERE id=$1',[req.params.id]);return {ok:true}});
await app.listen({host:'0.0.0.0',port:Number(process.env.PORT||3000)});
