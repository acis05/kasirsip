import {V13_MIGRATION,cashPortion,cashRefund,cashBalance,cashMove,manualCashMove,cashReport} from './cash-v13.js';
import {normalizeWhatsapp,canReadReport,V121_MIGRATION} from './registration-v121.js';
import {V12_MIGRATION,makeReport,prepareReturn,saleUnits,period} from './reports-v12.js';
import {paymentDetails,earnedPoints,validId,normalizeHold,V1_MIGRATION,movePoints,TOP_PRODUCTS_SQL,BUSY_HOURS_SQL} from './pos-v1.js';
import {initActivity,pruneActivity,recordActivity,eventFor,canRecordMenu,ADMIN_USERS_SQL,adminAccount,ADMIN_ACTIVITY_SQL} from './activity.js';
import Fastify from 'fastify';
import pg from 'pg';
import staticFiles from '@fastify/static';
import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const app=Fastify({logger:true,bodyLimit:1000000});
if(!process.env.DATABASE_URL||!process.env.ADMIN_TOKEN||process.env.ADMIN_TOKEN.length<32) throw Error('DATABASE_URL and ADMIN_TOKEN (32+ chars) required');
const db=new pg.Pool({connectionString:process.env.DATABASE_URL});
// Only successful requests; logging failures never change business responses.
app.addHook('onResponse',async(q,r)=>{
 const event=eventFor(q,r.statusCode);
 if(event)try{await recordActivity(db,event)}catch(e){q.log.warn({err:e},'Pencatatan aktivitas tertunda')}
});

await db.query(`CREATE TABLE IF NOT EXISTS ks_users(id bigserial PRIMARY KEY,email text UNIQUE NOT NULL,shop text NOT NULL,password text NOT NULL,suspended boolean NOT NULL DEFAULT false,pro_until timestamptz,created_at timestamptz DEFAULT now()); CREATE TABLE IF NOT EXISTS ks_sessions(token text PRIMARY KEY,user_id bigint REFERENCES ks_users(id) ON DELETE CASCADE,expires timestamptz NOT NULL); CREATE TABLE IF NOT EXISTS ks_products(id bigserial PRIMARY KEY,user_id bigint REFERENCES ks_users(id),name text NOT NULL,price bigint NOT NULL); CREATE TABLE IF NOT EXISTS ks_sales(id bigserial PRIMARY KEY,user_id bigint REFERENCES ks_users(id),items jsonb NOT NULL,total bigint NOT NULL,method text NOT NULL,created_at timestamptz DEFAULT now());`);
await db.query(`ALTER TABLE ks_products ADD COLUMN IF NOT EXISTS cost bigint NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS stock integer, ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false; CREATE TABLE IF NOT EXISTS ks_expenses(id bigserial PRIMARY KEY,user_id bigint REFERENCES ks_users(id),name text NOT NULL,amount bigint NOT NULL,created_at timestamptz DEFAULT now());`);
await db.query(`ALTER TABLE ks_users ADD COLUMN IF NOT EXISTS owner_id bigint REFERENCES ks_users(id), ADD COLUMN IF NOT EXISTS permissions jsonb NOT NULL DEFAULT '{}'::jsonb; CREATE UNIQUE INDEX IF NOT EXISTS ks_one_operator ON ks_users(owner_id) WHERE owner_id IS NOT NULL;`);
await db.query(`CREATE TABLE IF NOT EXISTS ks_daily_usage(user_id bigint REFERENCES ks_users(id), day date, used integer NOT NULL DEFAULT 0, PRIMARY KEY(user_id,day)); INSERT INTO ks_daily_usage(user_id,day,used) SELECT user_id,(created_at AT TIME ZONE 'Asia/Jakarta')::date,count(*)::integer FROM ks_sales WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date=(now() AT TIME ZONE 'Asia/Jakarta')::date GROUP BY 1,2 ON CONFLICT DO NOTHING;`);
await db.query(V121_MIGRATION);
const permissionKeys=['dashboard','history','customers','stockroom','expenses','debts','reports','receiptSettings','products','corrections','loyalty','returns','cashBalance'];
const hash=t=>createHash('sha256').update(t).digest('hex');
const pw=p=>{const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex')};
const verify=(p,h)=>{const [s,k]=h.split(':');return timingSafeEqual(scryptSync(p,s,64),Buffer.from(k,'hex'))};
const valid=p=>typeof p==='string'&&p.length>=10&&p.length<=128;
const publicUser=u=>({id:u.id,email:u.email,shop:u.shop,suspended:u.suspended,pro_until:u.pro_until,role:u.owner_id?"operator":"owner",permissions:u.permissions||{},pro:!!u.pro_until&&new Date(u.pro_until)>new Date()});
const fail=(r,c,m)=>r.code(c).send({error:m});
const limits=new Map();
app.addHook('onRequest',async(q,r)=>{r.header('X-Content-Type-Options','nosniff').header('Referrer-Policy','no-referrer').header('X-Frame-Options','DENY');if(q.url.startsWith('/v1/'))r.header('Cache-Control','no-store');if(q.method==='POST'&&/\/v1\/(login|register|admin\/)/.test(q.url)){const k=q.ip+q.url.split('?')[0],now=Date.now(),v=limits.get(k)||{n:0,t:now};if(now-v.t>60000){v.n=0;v.t=now}v.n++;limits.set(k,v);if(v.n>20)return fail(r,429,'Terlalu banyak percobaan');}});
setInterval(()=>{for(const [k,v] of limits)if(Date.now()-v.t>60000)limits.delete(k)},60000).unref();
async function user(q,r){const t=q.headers.authorization?.replace(/^Bearer /,'')||'';const {rows}=await db.query('SELECT u.* FROM ks_users u JOIN ks_sessions s ON s.user_id=u.id WHERE s.token=$1 AND s.expires>now()',[hash(t)]);if(!rows[0]||rows[0].suspended)return fail(r,401,'Sesi tidak aktif');const actor=rows[0];q.actor=actor;q.user=actor;if(actor.owner_id){const {rows:[owner]}=await db.query('SELECT * FROM ks_users WHERE id=$1 AND owner_id IS NULL',[actor.owner_id]);if(!owner||owner.suspended||!owner.pro_until||new Date(owner.pro_until)<=new Date())return fail(r,403,'Akses operator tidak aktif');const path=q.routeOptions.url,method=q.method,p=actor.permissions||{};const rules={'/v1/dashboard':'dashboard','/v1/sales':'history','/v1/customers':'customers','/v1/customers/edit':'customers','/v1/customers/archive':'customers','/v1/stocklog':'stockroom','/v1/stockin':'stockroom','/v1/expenses':'expenses','/v1/debts':'debts','/v1/debtpay':'debts','/v1/debtpayments/:id':'debts','/v1/report':'reports','/v1/profit':'reports','/v1/reports/detail':'reports','/v1/returns':'returns','/v1/returns/sale/:id':'returns','/v1/cash-balance':'cashBalance','/v1/products/archive':'products'};let allowed=false;if(['/v1/me','/v1/logout','/v1/password','/v1/activity'].includes(path))allowed=true;else if(['/v1/holds','/v1/holds/:id/delete','/v1/checkout-customers'].includes(path))allowed=true;else if(['/v1/loyalty','/v1/loyalty/adjust'].includes(path))allowed=!!p.loyalty;else if(method==='GET'&&['/v1/products','/v1/receipt-settings'].includes(path))allowed=true;else if(path==='/v1/checkout-customers'&&method==='GET')allowed=true;else if(path==='/v1/sales'&&method==='POST')allowed=true;else if(path==='/v1/products'&&method==='POST')allowed=!!p.products;else if(path==='/v1/receipt-settings')allowed=!!p.receiptSettings;else if(path.endsWith('/correct'))allowed=!!p.corrections&&!!p[rules[path.replace('/:id/correct','')]|| (path.includes('debtpayments')?'debts':'')];else allowed=!!p[rules[path]];if(!allowed)return fail(r,403,'Hak akses tidak diizinkan');q.user={...owner,owner_id:owner.id,permissions:p,email:actor.email};}if(!publicUser(q.user).pro){const path=q.routeOptions.url;if(/^\/v1\/(expenses|debts|debtpay|debtpayments|loyalty|holds)(\/|$)/.test(path)||(path==='/v1/receipt-settings'&&q.method==='POST'))return fail(r,403,'Fitur khusus Pro. Upgrade Rp99.000/tahun');if(path==='/v1/products'&&q.method==='POST'&&(q.body?.photo||q.body?.barcode))return fail(r,403,'Foto dan barcode khusus Pro');if(path==='/v1/profile'&&q.method==='POST'&&q.body?.logo)return fail(r,403,'Logo toko khusus Pro');}}
async function admin(q,r){const a=Buffer.from(q.headers.authorization||''),b=Buffer.from('Bearer '+process.env.ADMIN_TOKEN);if(a.length!==b.length||!timingSafeEqual(a,b))return fail(r,401,'Token admin salah')}
async function session(u){const token=randomBytes(32).toString('hex');await db.query("INSERT INTO ks_sessions VALUES($1,$2,now()+interval '7 days')",[hash(token),u.id]);return {token,user:publicUser(u)}}
app.post('/v1/register',async(q,r)=>{
 const {email,password,shop,whatsapp}=q.body||{};
 const wa=normalizeWhatsapp(whatsapp);
 if(!wa)return fail(r,400,'Nomor WhatsApp wajib diisi dengan format yang valid (contoh: 081234567890)');
 if(typeof email!=='string'||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||!valid(password)||typeof shop!=='string'||!shop.trim()||shop.length>100)return fail(r,400,'Isi email, toko dan password minimal 10 karakter');
 try{const {rows}=await db.query('INSERT INTO ks_users(email,shop,password,whatsapp) VALUES($1,$2,$3,$4) RETURNING *',[email.trim().toLowerCase(),shop.trim(),pw(password),wa]);const result=await session(rows[0]);q.activityActor=rows[0];return result}catch(e){if(e.code==='23505')return fail(r,409,'Email sudah terdaftar');throw e}
});
app.post('/v1/login',async(q,r)=>{const {email,password}=q.body||{};if(typeof email!=='string'||!valid(password))return fail(r,401,'Email atau password salah');const {rows}=await db.query('SELECT * FROM ks_users WHERE email=$1',[email.trim().toLowerCase()]);const u=rows[0];if(!u||!verify(password,u.password))return fail(r,401,'Email atau password salah');if(u.suspended)return fail(r,403,'Akun ditangguhkan');const result=await session(u);q.activityActor=u;return result});
app.post('/v1/logout',{preHandler:user},async(q)=>{await db.query('DELETE FROM ks_sessions WHERE token=$1',[hash(q.headers.authorization.replace(/^Bearer /,''))]);return {ok:true}});
app.get('/v1/me',{preHandler:user},async q=>({...publicUser(q.user),usedToday:Number((await db.query("SELECT used FROM ks_daily_usage WHERE user_id=$1 AND day=(now() AT TIME ZONE 'Asia/Jakarta')::date",[q.user.id])).rows[0]?.used||0)}));
app.post('/v1/password',{preHandler:user},async(q,r)=>{const {old,password}=q.body||{};if(!valid(old)||!valid(password)||!verify(old,q.actor.password))return fail(r,400,'Password tidak valid');await db.query('UPDATE ks_users SET password=$1 WHERE id=$2',[pw(password),q.actor.id]);await db.query('DELETE FROM ks_sessions WHERE user_id=$1',[q.actor.id]);return {ok:true}});
app.get('/v1/products',{preHandler:user},async q=>(await db.query('SELECT id,name,price,cost,stock,category,barcode,unit,photo FROM ks_products WHERE user_id=$1 AND NOT archived ORDER BY id DESC',[q.user.id])).rows.map(p=>q.actor.owner_id&&!q.actor.permissions.products?({...p,cost:undefined}):p).map(p=>publicUser(q.user).pro?p:{...p,photo:'',barcode:''}));
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
app.post('/v1/products',{preHandler:user},async(q,r)=>{const {id,name,price,cost=0,stock=null,category='',barcode='',unit='pcs',photo}=q.body||{};if(typeof name!=='string'||!name.trim()||name.length>120||!money(price)||!price||!money(cost)||(stock!==null&&(!Number.isInteger(stock)||stock<0||stock>1e8))||typeof category!=='string'||category.length>80)return fail(r,400,'Produk tidak valid');if(photo!==undefined&&!validPhoto(photo))return fail(r,400,'Foto tidak valid');const args=[q.user.id,name.trim(),price,cost,stock,category,publicUser(q.user).pro?String(barcode).slice(0,80):null,String(unit).slice(0,30)];if(id){const x=await db.query('UPDATE ks_products SET name=$2,price=$3,cost=$4,stock=$5,category=$6,barcode=coalesce($7,barcode),unit=$8,photo=coalesce($10,photo) WHERE user_id=$1 AND id=$9 AND NOT archived',[...args,id,publicUser(q.user).pro?(photo??null):null]);if(!x.rowCount)return fail(r,404,'Produk tidak ditemukan')}else return limitedCreate(q,r,'products',async c=>c.query('INSERT INTO ks_products(user_id,name,price,cost,stock,category,barcode,unit,photo) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[...args.slice(0,6),args[6]||'',args[7],photo||'']));return {ok:true}});
app.post('/v1/products/archive',{preHandler:user},async(q,r)=>{const id=q.body?.id;if(!/^\d{1,18}$/.test(String(id)))return fail(r,400,'ID produk tidak valid');const x=await db.query('UPDATE ks_products SET archived=true WHERE user_id=$1 AND id=$2 AND NOT archived',[q.user.id,id]);if(!x.rowCount)return fail(r,404,'Produk tidak ditemukan');return {ok:true}});
app.get('/v1/expenses',{preHandler:user},async q=>(await db.query('SELECT * FROM ks_expenses WHERE user_id=$1 ORDER BY id DESC LIMIT 500',[q.user.id])).rows);
app.post('/v1/expenses',{preHandler:user},async(q,r)=>{const {name,amount}=q.body||{};if(typeof name!=='string'||!name.trim()||name.length>120||!money(amount)||!amount)return fail(r,400,'Pengeluaran tidak valid');await db.query('INSERT INTO ks_expenses(user_id,name,amount) VALUES($1,$2,$3)',[q.user.id,name,amount]);return {ok:true}});
app.get('/v1/dashboard',{preHandler:user},async q=>{
  const {rows}=await db.query(`WITH calendar AS (
    SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date - n AS sale_date
    FROM generate_series(0,6) AS g(n)
  )
  SELECT to_char(c.sale_date,'YYYY-MM-DD') AS "day",
    COALESCE(SUM(s.total),0) - COALESCE((SELECT SUM(ret.amount) FROM ks_returns ret WHERE ret.user_id=$1 AND ret.created_at >= (c.sale_date::timestamp AT TIME ZONE 'Asia/Jakarta') AND ret.created_at < ((c.sale_date+1)::timestamp AT TIME ZONE 'Asia/Jakarta')),0) AS "total", COUNT(s.id) AS "count"
  FROM calendar AS c
  LEFT JOIN ks_sales AS s ON s.user_id=$1
    AND s.created_at >= (c.sale_date::timestamp AT TIME ZONE 'Asia/Jakarta')
    AND s.created_at < ((c.sale_date+1)::timestamp AT TIME ZONE 'Asia/Jakarta')
  GROUP BY c.sale_date ORDER BY c.sale_date`,[q.user.id]);
  const e=await db.query(`SELECT COALESCE(SUM(amount),0) AS "total" FROM ks_expenses
    WHERE user_id=$1 AND (created_at AT TIME ZONE 'Asia/Jakarta')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date`,[q.user.id]);
  const [top,hours]=await Promise.all([db.query(`WITH moves AS (
 SELECT i->>'id' pid,i->>'name' name,1 AS qty FROM ks_sales s CROSS JOIN LATERAL jsonb_array_elements(s.items) i
 WHERE s.user_id=$1 AND s.created_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date-6)::timestamp AT TIME ZONE 'Asia/Jakarta') AND i->>'id' IS NOT NULL
 UNION ALL
 SELECT i->>'id',i->>'name',-1 FROM ks_returns r CROSS JOIN LATERAL jsonb_array_elements(r.items) i
 WHERE r.user_id=$1 AND r.created_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date-6)::timestamp AT TIME ZONE 'Asia/Jakarta') AND i->>'id' IS NOT NULL
 ) SELECT max(name) name,sum(qty) qty FROM moves GROUP BY pid HAVING sum(qty)>0 ORDER BY qty DESC,name LIMIT 10`,[q.user.id]),db.query(BUSY_HOURS_SQL,[q.user.id])]);
  return {days:rows,expense:e.rows[0].total,topProducts:top.rows,busyHours:hours.rows};
});
app.get('/v1/sales',{preHandler:user},async q=>(await db.query('SELECT s.*,coalesce((SELECT sum(r.amount) FROM ks_returns r WHERE r.user_id=s.user_id AND r.sale_id=s.id),0) AS returned_amount,(SELECT count(*) FROM ks_returns r WHERE r.user_id=s.user_id AND r.sale_id=s.id) AS return_count FROM ks_sales s WHERE user_id=$1 ORDER BY id DESC LIMIT 500',[q.user.id])).rows);
app.post('/v1/sales',{preHandler:user},async(q,r)=>{
 const {items,method,discount=0,paid,customer,loyaltyCustomer,parts,holdId}=q.body||{};
 if(!Array.isArray(items)||!items.length||items.length>100||!['Tunai','QRIS','Transfer','Utang','Split'].includes(method)||!money(discount)||items.some(i=>!i||typeof i.name!=='string'||!i.name.trim()||i.name.length>120||!money(i.price)||!i.price||(i.id&&!validId(i.id))))return fail(r,400,'Transaksi tidak valid');
 const c=await db.connect();try{
  await c.query('BEGIN');await c.query('SELECT id FROM ks_users WHERE id=$1 FOR UPDATE',[q.user.id]);
  const {rows:[owner]}=await c.query('SELECT * FROM ks_users WHERE id=$1',[q.user.id]);const isPro=publicUser(owner).pro;
  check(!owner.suspended,'Akun ditangguhkan');
  check(isPro||(!holdId&&!loyaltyCustomer&&method!=='Split'&&method!=='Utang'),'Fitur khusus Pro');
  if(holdId){check(validId(holdId),'ID hold tidak valid');const h=await c.query('SELECT id FROM ks_holds WHERE id=$1 AND user_id=$2 FOR UPDATE',[holdId,q.user.id]);check(h.rowCount,'Hold tidak ditemukan / sudah diselesaikan')}
  const usage=await c.query(`INSERT INTO ks_daily_usage(user_id,day,used) VALUES($1,(now() AT TIME ZONE 'Asia/Jakarta')::date,1) ON CONFLICT(user_id,day) DO UPDATE SET used=ks_daily_usage.used+1 WHERE $2::boolean OR ks_daily_usage.used<10 RETURNING used`,[q.user.id,isPro]);
  check(usage.rowCount,'Batas 10 transaksi hari ini tercapai. Upgrade Pro');
  await c.query("SELECT set_config('ks.stock_reason','Penjualan',true)");const saved=[];
  for(const i of items){if(i.id){const {rows}=await c.query('SELECT * FROM ks_products WHERE id=$1 AND user_id=$2 AND NOT archived FOR UPDATE',[i.id,q.user.id]);const p=rows[0];check(p&&(p.stock===null||p.stock>0),'Produk tidak tersedia atau stok habis');if(p.stock!==null)await c.query('UPDATE ks_products SET stock=stock-1 WHERE id=$1',[p.id]);saved.push({name:p.name,price:Number(p.price),cost:Number(p.cost),id:p.id,category:p.category,tracked:p.stock!==null})}else saved.push({name:i.name,price:i.price})}
  const total=saved.reduce((sum,i)=>sum+i.price,0)-discount;let payment;try{payment=paymentDetails({method,total,paid,parts,allowSplit:isPro})}catch(e){check(false,e.message)}
  let pointCustomer=null,rate=0,earned=0;
  if(loyaltyCustomer&&method!=='Utang'){check(validId(loyaltyCustomer),'Pelanggan poin tidak valid');const found=await c.query('SELECT id FROM ks_customers WHERE user_id=$1 AND id=$2 AND NOT archived',[q.user.id,loyaltyCustomer]);check(found.rowCount,'Pelanggan tidak ditemukan');pointCustomer=loyaltyCustomer;if(owner.loyalty_enabled){rate=Number(owner.loyalty_rate);earned=earnedPoints(total,rate,method)}}
  const {rows}=await c.query('INSERT INTO ks_sales(user_id,items,total,method,discount,paid,payment_parts,loyalty_customer_id,loyalty_rate,loyalty_earned,cash_drawer_recorded) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true) RETURNING *',[q.user.id,JSON.stringify(saved),total,method,discount,payment.paid,JSON.stringify(payment.parts),pointCustomer,rate,earned]);
  await cashMove(c,{owner:q.user.id,actor:q.actor.id,kind:'sale',delta:cashPortion(method,total,payment.parts),saleRef:rows[0].id});
  if(method==='Utang')await syncSaleDebt(c,q,rows[0].id,total,customer);
  if(earned)await movePoints(c,{owner:q.user.id,customer:pointCustomer,delta:earned,kind:'earn',saleRef:rows[0].id});
  if(holdId)await c.query('DELETE FROM ks_holds WHERE user_id=$1 AND id=$2',[q.user.id,holdId]);
  await c.query('COMMIT');return {ok:true,total,sale:rows[0],change:payment.change}
 }catch(e){await c.query('ROLLBACK');if(e.business)return fail(r,400,e.message);q.log.error({err:e},'Checkout gagal');return fail(r,400,'Transaksi gagal: Coba lagi')}finally{c.release()}
});
app.get('/v1/admin/users',{preHandler:admin},async()=> (await db.query(ADMIN_USERS_SQL)).rows.map(row=>adminAccount(row,publicUser)));
app.get('/v1/admin/users/:id/activity',{preHandler:admin},async(q,r)=>{
 const {id}=q.params;
 if(!/^[1-9]\d{0,17}$/.test(id))return fail(r,400,'ID akun tidak valid');
 const found=await db.query('SELECT id FROM ks_users WHERE id=$1 AND owner_id IS NULL',[id]);
 if(!found.rowCount)return fail(r,404,'Akun tidak ditemukan');
 return (await db.query(ADMIN_ACTIVITY_SQL,[id])).rows;
});
app.post('/v1/activity',{preHandler:user},async(q,r)=>{
 const menu=q.body?.menu;
 if(!canRecordMenu(q.actor,q.user,menu,publicUser(q.user).pro))return fail(r,400,'Menu tidak valid atau akses tidak diizinkan');
 q.activityMenu=menu;
 return {ok:true};
});
app.post('/v1/admin/users/:id',{preHandler:admin},async(q,r)=>{const {action}=q.body||{},id=q.params.id;if(!/^\d+$/.test(id))return fail(r,400,'ID salah');let sql,params=[id],temporary;if(action==='pro')sql="UPDATE ks_users SET pro_until=greatest(now(),coalesce(pro_until,now()))+interval '1 year' WHERE id=$1";else if(action==='free')sql='UPDATE ks_users SET pro_until=NULL WHERE id=$1';else if(action==='suspend'||action==='unsuspend'){sql='UPDATE ks_users SET suspended=$2 WHERE id=$1';params.push(action==='suspend')}else if(action==='reset'){temporary=randomBytes(18).toString('base64url');sql='UPDATE ks_users SET password=$2 WHERE id=$1';params.push(pw(temporary))}else return fail(r,400,'Aksi tidak valid');const result=await db.query(sql+' AND owner_id IS NULL',params);if(!result.rowCount)return fail(r,404,'Akun tidak ditemukan');if(['reset','suspend'].includes(action))await db.query('DELETE FROM ks_sessions WHERE user_id=$1',[id]);return {ok:true,temporary}});
await db.query(`CREATE TABLE IF NOT EXISTS ks_customers(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES ks_users(id),name text NOT NULL,phone text NOT NULL DEFAULT ''); CREATE INDEX IF NOT EXISTS ks_sales_user_date ON ks_sales(user_id,created_at); CREATE INDEX IF NOT EXISTS ks_expenses_user_date ON ks_expenses(user_id,created_at);`);
await db.query('ALTER TABLE ks_customers ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false');
app.get('/v1/customers',{preHandler:user},async q=>(await db.query('SELECT id,name,phone FROM ks_customers WHERE user_id=$1 AND NOT archived ORDER BY id DESC',[q.user.id])).rows);
app.post('/v1/customers',{preHandler:user},async(q,r)=>{const {name,phone=''}=q.body||{};if(typeof name!=='string'||!name.trim()||name.length>120||typeof phone!=='string'||phone.length>40)return fail(r,400,'Data pelanggan tidak valid');return limitedCreate(q,r,'customers',c=>c.query('INSERT INTO ks_customers(user_id,name,phone) VALUES($1,$2,$3)',[q.user.id,name.trim(),phone]))});
app.post('/v1/customers/edit',{preHandler:user},async(q,r)=>{const {id,name,phone=''}=q.body||{};if(!/^\d{1,18}$/.test(String(id))||typeof name!=='string'||!name.trim()||name.length>120||typeof phone!=='string'||phone.length>40)return fail(r,400,'Data pelanggan tidak valid');const x=await db.query('UPDATE ks_customers SET name=$3,phone=$4 WHERE user_id=$1 AND id=$2 AND NOT archived',[q.user.id,id,name.trim(),phone]);if(!x.rowCount)return fail(r,404,'Pelanggan tidak ditemukan');return {ok:true}});
app.post('/v1/customers/archive',{preHandler:user},async(q,r)=>{const id=q.body?.id;if(!/^\d{1,18}$/.test(String(id)))return fail(r,400,'ID pelanggan tidak valid');const x=await db.query('UPDATE ks_customers SET archived=true WHERE user_id=$1 AND id=$2 AND NOT archived',[q.user.id,id]);if(!x.rowCount)return fail(r,404,'Pelanggan tidak ditemukan');return {ok:true}});

app.get('/v1/report',{preHandler:user},async(q,r)=>{try{const d=await makeReport(db,q.user.id,'overview',q.query.from,q.query.to);return {total:d.rows[2][1],count:d.totals[0][1],expense:-d.rows[3][1]}}catch(e){if(e.code)throw e;return fail(r,400,e.message)}});
await db.query(`ALTER TABLE ks_products ADD COLUMN IF NOT EXISTS barcode text DEFAULT '', ADD COLUMN IF NOT EXISTS unit text DEFAULT 'pcs'; ALTER TABLE ks_users ADD COLUMN IF NOT EXISTS address text DEFAULT '', ADD COLUMN IF NOT EXISTS phone text DEFAULT '', ADD COLUMN IF NOT EXISTS logo text DEFAULT ''; CREATE TABLE IF NOT EXISTS ks_stocklog(id bigserial PRIMARY KEY,user_id bigint,product_id bigint,qty integer,created_at timestamptz DEFAULT now()); CREATE TABLE IF NOT EXISTS ks_debts(id bigserial PRIMARY KEY,user_id bigint,customer_id bigint REFERENCES ks_customers(id),amount bigint NOT NULL,paid bigint DEFAULT 0,note text,created_at timestamptz DEFAULT now()); CREATE TABLE IF NOT EXISTS ks_debtpayments(id bigserial PRIMARY KEY,user_id bigint,debt_id bigint,amount bigint,created_at timestamptz DEFAULT now());`);
async function pro(q,r){await user(q,r);if(r.sent)return;if(!publicUser(q.user).pro)return fail(r,403,'Fitur khusus Pro')}
app.get('/v1/profile',{preHandler:user},async q=>({shop:q.user.shop,address:q.user.address,phone:q.user.phone,logo:publicUser(q.user).pro?q.user.logo:''}));
app.post('/v1/profile',{preHandler:user},async(q,r)=>{const {shop,address='',phone='',logo=''}=q.body||{};if(typeof shop!=='string'||!shop.trim()||shop.length>100||typeof address!=='string'||address.length>500||typeof phone!=='string'||phone.length>40||typeof logo!=='string'||logo.length>400000||(logo&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo)))return fail(r,400,'Profil tidak valid');await db.query('UPDATE ks_users SET shop=$2,address=$3,phone=$4,logo=coalesce($5,logo) WHERE id=$1',[q.user.id,shop,address,phone,publicUser(q.user).pro?logo:null]);return {ok:true}});
app.get('/v1/stocklog',{preHandler:user},async q=>(await db.query('SELECT l.*,p.name FROM ks_stocklog l JOIN ks_products p ON p.id=l.product_id WHERE l.user_id=$1 ORDER BY l.id DESC LIMIT 500',[q.user.id])).rows);
app.post('/v1/stockin',{preHandler:user},async(q,r)=>{const {id,qty}=q.body||{};if(!validId(id)||!Number.isInteger(qty)||qty<1||qty>1000000)return fail(r,400,'Jumlah tidak valid');return correction(q,r,async c=>{await c.query("SELECT set_config('ks.stock_reason','Stok masuk',true)");const x=await c.query('WITH p AS (UPDATE ks_products SET stock=coalesce(stock,0)+$3 WHERE user_id=$1 AND id=$2 AND NOT archived RETURNING id) INSERT INTO ks_stocklog(user_id,product_id,qty) SELECT $1,id,$3 FROM p',[q.user.id,id,qty]);check(x.rowCount,'Barang tidak ditemukan')})});
await db.query(`ALTER TABLE ks_debts ADD COLUMN IF NOT EXISTS sale_id bigint REFERENCES ks_sales(id); CREATE UNIQUE INDEX IF NOT EXISTS ks_debts_sale_unique ON ks_debts(sale_id) WHERE sale_id IS NOT NULL`);
app.get('/v1/checkout-customers',{preHandler:user},async(q,r)=>{if(!publicUser(q.user).pro)return fail(r,403,'Khusus Pro');return (await db.query('SELECT id,name FROM ks_customers WHERE user_id=$1 AND NOT archived ORDER BY name',[q.user.id])).rows});
async function syncSaleDebt(c,q,id,total,customer){const u=q.user.id;check(publicUser(q.user).pro,'Pembayaran utang khusus Pro');check(total>0,'Nominal utang harus positif');const {rows:[old]}=await c.query('SELECT * FROM ks_debts WHERE sale_id=$1 AND user_id=$2 FOR UPDATE',[id,u]);customer=customer||old?.customer_id;check(/^\d{1,18}$/.test(String(customer)),'Pilih pelanggan untuk utang');const x=await c.query('SELECT id FROM ks_customers WHERE id=$1 AND user_id=$2 AND (NOT archived OR id=$3)',[customer,u,old?.customer_id||null]);check(x.rowCount,'Pelanggan tidak ditemukan');if(old){check(total>=Number(old.paid),'Total kurang dari pelunasan');check(!Number(old.paid)||String(customer)===String(old.customer_id),'Pelanggan tidak bisa diubah setelah pelunasan');await c.query('UPDATE ks_debts SET amount=$1,customer_id=$2 WHERE id=$3',[total,customer,old.id])}else await c.query('INSERT INTO ks_debts(user_id,customer_id,amount,note,sale_id) VALUES($1,$2,$3,$4,$5)',[u,customer,total,'Transaksi kasir #'+id,id]);}
async function removeSaleDebt(c,u,id){const {rows:[d]}=await c.query('SELECT * FROM ks_debts WHERE user_id=$1 AND sale_id=$2 FOR UPDATE',[u,id]);if(d){check(!Number(d.paid),'Hapus pelunasan dahulu sebelum mengubah metode atau menghapus transaksi');await c.query('DELETE FROM ks_debts WHERE id=$1',[d.id])}}
app.get('/v1/debts',{preHandler:user},async q=>(await db.query('SELECT d.*,c.name FROM ks_debts d JOIN ks_customers c ON c.id=d.customer_id WHERE d.user_id=$1 ORDER BY d.id DESC',[q.user.id])).rows);
app.post('/v1/debts',{preHandler:pro},async(q,r)=>{const {customer,amount,note=''}=q.body||{};if(!money(amount)||!amount||!/^\d+$/.test(String(customer))||typeof note!=='string'||note.length>500)return fail(r,400,'Utang tidak valid');const x=await db.query('INSERT INTO ks_debts(user_id,customer_id,amount,note) SELECT $1,id,$3,$4 FROM ks_customers WHERE user_id=$1 AND id=$2 AND NOT archived',[q.user.id,customer,amount,note]);if(!x.rowCount)return fail(r,404,'Pelanggan tidak ditemukan');return {ok:true}});
app.post('/v1/debtpay',{preHandler:user},async(q,r)=>{const {id,amount}=q.body||{};if(!money(amount)||!amount||!/^\d+$/.test(String(id)))return fail(r,400,'Nominal tidak valid');const x=await db.query('WITH d AS (UPDATE ks_debts SET paid=paid+$3 WHERE user_id=$1 AND id=$2 AND paid+$3<=amount RETURNING id) INSERT INTO ks_debtpayments(user_id,debt_id,amount) SELECT $1,id,$3 FROM d',[q.user.id,id,amount]);if(!x.rowCount)return fail(r,400,'Pelunasan melebihi saldo atau utang tidak ditemukan');return {ok:true}});
app.get('/v1/profit',{preHandler:user},async(q,r)=>{try{const d=await makeReport(db,q.user.id,'profit',q.query.from,q.query.to);return {revenue:d.rows[2][1],cost:d.rows[3][1],gross:d.rows[4][1],expense:d.rows[5][1],net:d.rows[6][1],unknown:Number(d.note.match(/(\d+) item terkait/)?.[1]||0)}}catch(e){if(e.code)throw e;return fail(r,400,e.message)}});
app.get('/v1/backup',{preHandler:user},async q=>{const out={version:1};for(const t of ['products','sales','expenses','customers','debts','debtpayments','stocklog','point_movements','holds','returns','stock_events','cash_movements'])out[t]=(await db.query('SELECT * FROM ks_'+t+' WHERE user_id=$1',[q.user.id])).rows.map(({user_id,...x})=>x);return out});
app.post('/v1/restore-products',{preHandler:pro},async(q,r)=>{const rows=q.body?.products;if(!Array.isArray(rows)||rows.length>2000||rows.some(p=>!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>120||!money(Number(p.price))||Number(p.price)<1||!money(Number(p.cost||0))||(p.stock!=null&&(!Number.isInteger(Number(p.stock))||Number(p.stock)<0))))return fail(r,400,'File produk tidak valid');const c=await db.connect();try{await c.query('BEGIN');for(const p of rows)await c.query('INSERT INTO ks_products(user_id,name,price,cost,stock,category,barcode,unit) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[q.user.id,p.name,Number(p.price),Number(p.cost||0),p.stock==null?null:Number(p.stock),String(p.category||'').slice(0,80),String(p.barcode||'').slice(0,80),String(p.unit||'pcs').slice(0,30)]);await c.query('COMMIT');return {ok:true,count:rows.length}}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}});
const validPhoto=v=>typeof v==='string'&&v.length<=200000&&(v===''||/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v));
await db.query(`ALTER TABLE ks_products ADD COLUMN IF NOT EXISTS photo text NOT NULL DEFAULT ''; ALTER TABLE ks_users ADD COLUMN IF NOT EXISTS receipt_settings jsonb NOT NULL DEFAULT '{}'; ALTER TABLE ks_sales ADD COLUMN IF NOT EXISTS discount bigint, ADD COLUMN IF NOT EXISTS paid bigint;`);
app.get('/v1/receipt-settings',{preHandler:user},async q=>({shop:q.user.shop,address:q.user.address,phone:q.user.phone,logo:publicUser(q.user).pro?q.user.logo:'',settings:publicUser(q.user).pro?q.user.receipt_settings:{}}));
app.post('/v1/receipt-settings',{preHandler:user},async(q,r)=>{const b=q.body||{};if(![58,80].includes(b.width)||typeof b.footer!=='string'||b.footer.length>300||typeof b.title!=='string'||b.title.length>100||!['logo','address','phone','autoPrint'].every(k=>typeof b[k]==='boolean'))return fail(r,400,'Pengaturan struk tidak valid');const settings={width:b.width,title:b.title,footer:b.footer,logo:b.logo,address:b.address,phone:b.phone,autoPrint:b.autoPrint};await db.query('UPDATE ks_users SET receipt_settings=$2 WHERE id=$1',[q.user.id,JSON.stringify(settings)]);return {ok:true}});

// Transaction corrections: all stock and record changes commit together.
async function limitedCreate(q,r,table,fn){return correction(q,r,async c=>{const {rows:[owner]}=await c.query('SELECT * FROM ks_users WHERE id=$1',[q.user.id]);if(!publicUser(owner).pro){const {rows:[n]}=await c.query('SELECT count(*) AS n FROM ks_'+table+' WHERE user_id=$1 AND NOT archived',[q.user.id]);check(Number(n.n)<10,'Batas 10 '+(table==='products'?'produk':'pelanggan')+' tercapai. Upgrade Pro');if(table==='products')check(!q.body?.photo&&!q.body?.barcode,'Foto dan barcode khusus Pro');}await fn(c);});}
async function correction(q,r,fn){const c=await db.connect();try{await c.query('BEGIN');await c.query('SELECT id FROM ks_users WHERE id=$1 FOR UPDATE',[q.user.id]);await fn(c);await c.query('COMMIT');return {ok:true}}catch(e){await c.query('ROLLBACK');if(e.business)return fail(r,400,e.message);throw e}finally{c.release()}}
function check(ok,message){if(!ok)throw Object.assign(Error(message),{business:true})}
async function owned(c,t,q){check(/^\d+$/.test(q.params.id),'ID tidak valid');const {rows}=await c.query(`SELECT * FROM ks_${t} WHERE user_id=$1 AND id=$2 FOR UPDATE`,[q.user.id,q.params.id]);check(rows.length,'Data tidak ditemukan');return rows[0]}
async function adjust(c,u,id,delta){const {rows}=await c.query('SELECT stock FROM ks_products WHERE user_id=$1 AND id=$2 FOR UPDATE',[u,id]);check(rows.length,'Produk tidak ditemukan');if(rows[0].stock===null)return;check(rows[0].stock+delta>=0,'Stok tidak cukup untuk koreksi');await c.query('UPDATE ks_products SET stock=stock+$3 WHERE user_id=$1 AND id=$2',[u,id,delta])}
for(const t of ['sales','stocklog','debts','expenses'])app.post('/v1/'+t+'/:id/correct',{preHandler:user},async(q,r)=>correction(q,r,async c=>{const old=await owned(c,t,q),b=q.body||{},u=q.user.id,id=old.id;check(['edit','delete'].includes(b.action),'Aksi tidak valid');const del=b.action==='delete';
if(t==='sales'){
 check(!(await c.query('SELECT 1 FROM ks_returns WHERE user_id=$1 AND sale_id=$2 LIMIT 1',[u,id])).rowCount,'Transaksi sudah memiliki retur dan tidak dapat diedit atau dihapus. Riwayat transaksi asli tetap dipertahankan.');await c.query("SELECT set_config('ks.stock_reason','Koreksi penjualan',true)");
 if(del||b.method!=='Utang')await removeSaleDebt(c,u,id);
 const next=[];if(!del){check(Array.isArray(b.items)&&b.items.length&&b.items.length<=100,'Isi barang tidak valid');for(const i of b.items){check(i&&typeof i.name==='string'&&i.name.trim()&&i.name.length<=120&&money(i.price)&&i.price>0,'Barang tidak valid');if(i.original!==undefined){check(Number.isInteger(i.original)&&old.items[i.original],'Barang lama tidak ditemukan');const o=old.items[i.original];next.push({...o,name:i.name,price:i.price})}else if(i.id){const {rows}=await c.query('SELECT * FROM ks_products WHERE user_id=$1 AND id=$2 AND NOT archived',[u,i.id]);check(rows.length,'Produk tidak tersedia');const p=rows[0];next.push({id:p.id,name:p.name,price:Number(p.price),cost:Number(p.cost),category:p.category,tracked:p.stock!==null})}else next.push({name:i.name,price:i.price})}}
 const delta=new Map();for(const i of old.items)if(i.id)delta.set(String(i.id),(delta.get(String(i.id))||0)+1);for(const i of next)if(i.id)delta.set(String(i.id),(delta.get(String(i.id))||0)-1);for(const [pid,n] of [...delta].sort())if(n)await adjust(c,u,pid,n);
 if(!del){
 const total=next.reduce((a,i)=>a+i.price,0)-b.discount;check(money(b.discount),'Diskon tidak valid');
 let payment;try{payment=paymentDetails({method:b.method,total,paid:b.paid,parts:b.parts,allowSplit:publicUser(q.user).pro||old.method==='Split'})}catch(e){check(false,e.message)}
 if(b.method==='Utang')await syncSaleDebt(c,q,id,total,b.customer);
 const newEarned=old.loyalty_customer_id?earnedPoints(total,Number(old.loyalty_rate),b.method):0;
 const delta=newEarned-Number(old.loyalty_earned||0);
 if(delta)await movePoints(c,{owner:u,customer:old.loyalty_customer_id,delta,kind:'sale_edit',saleRef:id,allowArchived:true});
 if(old.cash_drawer_recorded)await cashMove(c,{owner:u,actor:q.actor.id,kind:'sale_edit',delta:cashPortion(b.method,total,payment.parts)-cashPortion(old.method,old.total,old.payment_parts),saleRef:id});
 await c.query('UPDATE ks_sales SET items=$3,total=$4,method=$5,discount=$6,paid=$7,payment_parts=$8,loyalty_earned=$9 WHERE user_id=$1 AND id=$2',[u,id,JSON.stringify(next),total,b.method,b.discount,payment.paid,JSON.stringify(payment.parts),newEarned]);
 }else{if(Number(old.loyalty_earned||0))await movePoints(c,{owner:u,customer:old.loyalty_customer_id,delta:-Number(old.loyalty_earned),kind:'sale_delete',saleRef:id,allowArchived:true});if(old.cash_drawer_recorded)await cashMove(c,{owner:u,actor:q.actor.id,kind:'sale_delete',delta:-cashPortion(old.method,old.total,old.payment_parts),saleRef:id})}

}else if(t==='stocklog'){await c.query("SELECT set_config('ks.stock_reason','Koreksi stok masuk',true)");const qty=del?0:b.qty;check(Number.isInteger(qty)&&qty>=0&&qty<=1000000&&(del||qty>0),'Jumlah tidak valid');await adjust(c,u,old.product_id,qty-old.qty);if(!del)await c.query('UPDATE ks_stocklog SET qty=$3 WHERE user_id=$1 AND id=$2',[u,id,qty]);
}else if(t==='expenses'){if(!del){check(typeof b.name==='string'&&b.name.trim()&&b.name.length<=120&&money(b.amount)&&b.amount>0,'Pengeluaran tidak valid');await c.query('UPDATE ks_expenses SET name=$3,amount=$4 WHERE user_id=$1 AND id=$2',[u,id,b.name,b.amount])}}
else if(t==='debts'){check(!old.sale_id,'Utang dari kasir harus dikoreksi melalui daftar transaksi kasir');if(del){check(Number(old.paid)===0,'Utang sudah memiliki pelunasan; hapus pelunasan dahulu');}else{check(money(b.amount)&&b.amount>0&&b.amount>=Number(old.paid)&&typeof b.note==='string'&&b.note.length<=500,'Nominal tidak boleh kurang dari pelunasan');await c.query('UPDATE ks_debts SET amount=$3,note=$4 WHERE user_id=$1 AND id=$2',[u,id,b.amount,b.note])}}
if(del)await c.query(`DELETE FROM ks_${t} WHERE user_id=$1 AND id=$2`,[u,id]);
}));
app.get('/v1/debtpayments/:id',{preHandler:user},async q=>(await db.query('SELECT * FROM ks_debtpayments WHERE user_id=$1 AND debt_id=$2 ORDER BY id DESC',[q.user.id,q.params.id])).rows);
app.post('/v1/debtpayments/:id/correct',{preHandler:user},async(q,r)=>correction(q,r,async c=>{const old=await owned(c,'debtpayments',q),b=q.body||{};check(['edit','delete'].includes(b.action),'Aksi tidak valid');const amount=b.action==='delete'?0:b.amount;check(money(amount)&&(b.action==='delete'||amount>0),'Nominal tidak valid');const x=await c.query('UPDATE ks_debts SET paid=paid+$3 WHERE user_id=$1 AND id=$2 AND paid+$3 BETWEEN 0 AND amount',[q.user.id,old.debt_id,amount-Number(old.amount)]);check(x.rowCount,'Pelunasan melebihi saldo');if(b.action==='delete')await c.query('DELETE FROM ks_debtpayments WHERE user_id=$1 AND id=$2',[q.user.id,old.id]);else await c.query('UPDATE ks_debtpayments SET amount=$3 WHERE user_id=$1 AND id=$2',[q.user.id,old.id,amount])}));
app.get('/v1/team',{preHandler:user},async(q,r)=>{if(q.actor.owner_id||!publicUser(q.user).pro)return fail(r,403,'Khusus Owner Pro');const {rows}=await db.query('SELECT email,suspended,permissions FROM ks_users WHERE owner_id=$1',[q.user.id]);return {operator:rows[0]||null}});
app.post('/v1/team',{preHandler:user},async(q,r)=>{if(q.actor.owner_id||!publicUser(q.user).pro)return fail(r,403,'Khusus Owner Pro');const b=q.body||{};const permissions=Object.fromEntries(permissionKeys.map(k=>[k,b.permissions?.[k]===true]));if(typeof b.email!=='string'||b.email.length>254||!/^\S+@\S+\.\S+$/.test(b.email)|| (b.password&&!valid(b.password)))return fail(r,400,'Email atau password tidak valid');const c=await db.connect();try{await c.query('BEGIN');const {rows:[owner]}=await c.query('SELECT * FROM ks_users WHERE id=$1 FOR UPDATE',[q.user.id]);if(owner.suspended||!publicUser(owner).pro){await c.query('ROLLBACK');return fail(r,403,'Pro tidak aktif')}const {rows:[old]}=await c.query('SELECT * FROM ks_users WHERE owner_id=$1',[owner.id]);if(!old&&!valid(b.password)){await c.query('ROLLBACK');return fail(r,400,'Password minimal 10 karakter')}if(old){await c.query('UPDATE ks_users SET email=$1,permissions=$2,suspended=$3,password=coalesce($4,password) WHERE id=$5',[b.email.trim().toLowerCase(),JSON.stringify(permissions),!!b.suspended,b.password?pw(b.password):null,old.id]);await c.query('DELETE FROM ks_sessions WHERE user_id=$1',[old.id])}else await c.query('INSERT INTO ks_users(email,shop,password,owner_id,permissions,suspended) VALUES($1,$2,$3,$4,$5,$6)',[b.email.trim().toLowerCase(),owner.shop,pw(b.password),owner.id,JSON.stringify(permissions),!!b.suspended]);await c.query('COMMIT');return {ok:true}}catch(e){await c.query('ROLLBACK');if(e.code==='23505')return fail(r,409,'Email sudah digunakan');throw e}finally{c.release()}});
app.addHook('preSerialization',async(q,r,payload)=>{if(!q.actor?.owner_id)return payload;const strip=s=>s&&Array.isArray(s.items)?{...s,items:s.items.map(({cost,...i})=>i)}:s;if(q.routeOptions.url==='/v1/sales')return Array.isArray(payload)?payload.map(strip):payload?.sale?{...payload,sale:strip(payload.sale)}:payload;return payload});
app.setErrorHandler((err,q,r)=>{q.log.error({err},'KasirSip request failed');return r.code(err.statusCode>=400&&err.statusCode<500?err.statusCode:500).send({error:err.statusCode>=400&&err.statusCode<500?'Permintaan tidak valid':'Server bermasalah. Hubungi admin dengan kode '+q.id})});
app.get('/health',async()=>{await db.query('SELECT 1');return {ok:true}});
app.get('/v1/config',async()=>({ads:false,proAnnualPrice:99000,currency:'IDR'}));
// Loyalty: owner configures earning rate; permitted operator can view and adjust points.
app.get('/v1/loyalty',{preHandler:pro},async q=>{
 const {rows:[cfg]}=await db.query('SELECT loyalty_enabled,loyalty_rate,loyalty_reward FROM ks_users WHERE id=$1',[q.user.id]);
 const customers=(await db.query('SELECT id,name,reward_points FROM ks_customers WHERE user_id=$1 AND NOT archived ORDER BY name',[q.user.id])).rows;
 const history=(await db.query('SELECT m.id,m.delta,m.kind,m.note,m.sale_ref,m.created_at,c.name FROM ks_point_movements m JOIN ks_customers c ON c.id=m.customer_id AND c.user_id=m.user_id WHERE m.user_id=$1 ORDER BY m.id DESC LIMIT 100',[q.user.id])).rows;
 return {settings:cfg,customers,history};
});
app.post('/v1/loyalty/settings',{preHandler:pro},async(q,r)=>{
 if(q.actor.owner_id)return fail(r,403,'Khusus Owner');
 const {enabled,rate,reward}=q.body||{};
 if(typeof enabled!=='boolean'||!Number.isSafeInteger(rate)||rate<1||rate>100000000||typeof reward!=='string'||reward.length>200)return fail(r,400,'Pengaturan poin tidak valid');
 await db.query('UPDATE ks_users SET loyalty_enabled=$2,loyalty_rate=$3,loyalty_reward=$4 WHERE id=$1',[q.user.id,enabled,rate,reward]);return {ok:true};
});
app.post('/v1/loyalty/adjust',{preHandler:pro},async(q,r)=>{
 const {customer,delta,note}=q.body||{};
 if(!validId(customer)||!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>1000000||typeof note!=='string'||!note.trim()||note.length>200)return fail(r,400,'Isi pelanggan, poin dan alasan dengan benar');
 return correction(q,r,c=>movePoints(c,{owner:q.user.id,customer,delta,kind:delta<0?'redeem':'adjust',note:note.trim()}));
});
app.get('/v1/holds',{preHandler:pro},async q=>(await db.query('SELECT * FROM ks_holds WHERE user_id=$1 ORDER BY id DESC LIMIT 30',[q.user.id])).rows);
app.post('/v1/holds',{preHandler:pro},async(q,r)=>{
 let b;try{b=normalizeHold(q.body)}catch(e){return fail(r,400,e.message)}
 const c=await db.connect();try{await c.query('BEGIN');await c.query('SELECT id FROM ks_users WHERE id=$1 FOR UPDATE',[q.user.id]);
 if(b.customer){const x=await c.query('SELECT id FROM ks_customers WHERE id=$1 AND user_id=$2 AND NOT archived',[b.customer,q.user.id]);check(x.rowCount,'Pelanggan tidak ditemukan')}
 let row;
 if(b.holdId){const x=await c.query('UPDATE ks_holds SET label=$3,items=$4,discount=$5,customer_id=$6 WHERE user_id=$1 AND id=$2 RETURNING id',[q.user.id,b.holdId,b.label,JSON.stringify(b.items),b.discount,b.customer]);check(x.rowCount,'Hold tidak ditemukan');row=x.rows[0]}
 else{const {rows:[n]}=await c.query('SELECT count(*) AS n FROM ks_holds WHERE user_id=$1',[q.user.id]);check(Number(n.n)<30,'Maksimal 30 keranjang hold');const x=await c.query('INSERT INTO ks_holds(user_id,label,items,discount,customer_id) VALUES($1,$2,$3,$4,$5) RETURNING id',[q.user.id,b.label,JSON.stringify(b.items),b.discount,b.customer]);row=x.rows[0]}
 await c.query('COMMIT');return {ok:true,id:row.id}
 }catch(e){await c.query('ROLLBACK');if(e.business)return fail(r,400,e.message);throw e}finally{c.release()}
});
app.post('/v1/holds/:id/delete',{preHandler:pro},async(q,r)=>{
 if(!validId(q.params.id))return fail(r,400,'ID hold tidak valid');
 return correction(q,r,async c=>{const x=await c.query('DELETE FROM ks_holds WHERE user_id=$1 AND id=$2',[q.user.id,q.params.id]);check(x.rowCount,'Hold tidak ditemukan')});
});
// Run after all existing table migrations, before accepting traffic.
await db.query(V1_MIGRATION);
await db.query(V12_MIGRATION);
await db.query(V13_MIGRATION);

app.get('/v1/reports/detail',{preHandler:user},async(q,r)=>{
 const {type,from,to}=q.query||{};
 if(!canReadReport(type,publicUser(q.user).pro))return fail(r,403,'Laporan buku utang dan loyalitas khusus Pro. Upgrade Rp99.000/tahun');
 // A report permission explicitly grants access to all financial reports.
 const c=await db.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const data=type==='cashmutations'?await cashReport(c,q.user.id,from,to):await makeReport(c,q.user.id,type,from,to);await c.query('COMMIT');return data}
 catch(e){await c.query('ROLLBACK');if(e.code)throw e;return fail(r,400,e.message)}finally{c.release()}
});
app.get('/v1/returns',{preHandler:user},async q=>(await db.query('SELECT id,sale_id,amount,reason,created_at,payment_parts,points_reversed,items FROM ks_returns WHERE user_id=$1 ORDER BY id DESC LIMIT 200',[q.user.id])).rows.map(r=>({...r,items:r.items.map(({name,amount,restocked})=>({name,amount,restocked}))})));
app.get('/v1/returns/sale/:id',{preHandler:user},async(q,r)=>{
 if(!validId(q.params.id))return fail(r,400,'Nomor struk tidak valid');
 const {rows:[sale]}=await db.query('SELECT * FROM ks_sales WHERE user_id=$1 AND id=$2',[q.user.id,q.params.id]);if(!sale)return fail(r,404,'Transaksi tidak ditemukan');
 const {rows:prior}=await db.query('SELECT items,amount FROM ks_returns WHERE user_id=$1 AND sale_id=$2',[q.user.id,sale.id]);
 const used=new Set(prior.flatMap(row=>row.items.map(i=>i.index)));
 const current=(await db.query('SELECT id,stock,archived FROM ks_products WHERE user_id=$1',[q.user.id])).rows;
 const states=new Map(current.map(p=>[String(p.id),p]));
 return {id:sale.id,created_at:sale.created_at,method:sale.method,total:sale.total,returned:prior.reduce((a,b)=>a+Number(b.amount),0),items:saleUnits(sale).map(i=>({index:i.index,name:i.name,price:i.price,amount:i.amount,returned:used.has(i.index),canRestock:!!i.id&&i.tracked!==false&&states.has(String(i.id))&&!states.get(String(i.id)).archived&&states.get(String(i.id)).stock!==null}))};
});
app.post('/v1/returns',{preHandler:user},async(q,r)=>{
 const {saleId,selected,reason,requestKey}=q.body||{};
 if(!validId(saleId)||typeof reason!=='string'||!reason.trim()||reason.length>300||typeof requestKey!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(requestKey))return fail(r,400,'Isi transaksi dan alasan retur dengan benar');
 return correction(q,r,async c=>{
  const u=q.user.id;
  const {rows:[owner]}=await c.query('SELECT * FROM ks_users WHERE id=$1',[u]);check(owner&&!owner.suspended,'Akun tidak aktif');
  const dup=await c.query('SELECT id,sale_id FROM ks_returns WHERE user_id=$1 AND request_key=$2',[u,requestKey]);if(dup.rowCount){check(String(dup.rows[0].sale_id)===String(saleId),'Permintaan retur tidak valid');return}
  const {rows:[sale]}=await c.query('SELECT * FROM ks_sales WHERE user_id=$1 AND id=$2 FOR UPDATE',[u,saleId]);check(sale,'Transaksi tidak ditemukan');
  const {rows:prior}=await c.query('SELECT * FROM ks_returns WHERE user_id=$1 AND sale_id=$2 ORDER BY id',[u,saleId]);
  let ret;try{ret=prepareReturn(sale,prior,selected)}catch(e){check(false,e.message)}
  if(sale.method==='Utang'&&ret.amount){
   const d=await c.query('UPDATE ks_debts SET amount=amount-$3 WHERE user_id=$1 AND sale_id=$2 AND amount-paid >= $3 RETURNING id',[u,saleId,ret.amount]);
   check(d.rowCount,'Retur utang hanya bisa mengurangi saldo belum dibayar. Jika sudah dilunasi, hubungi owner untuk penanganan di luar fitur ini.');
  }
  await c.query("SELECT set_config('ks.stock_reason','Retur penjualan',true)");
  for(const i of ret.items){
   const {rows:[p]}=i.id?await c.query('SELECT id,stock,archived,category FROM ks_products WHERE user_id=$1 AND id=$2 FOR UPDATE',[u,i.id]):{rows:[]};
   i.category=i.category??p?.category??'';
   i.restocked=false;
   if(i.restock){check(p&&!p.archived&&p.stock!==null&&i.tracked!==false,'Barang tidak dapat dikembalikan ke stok; hapus centang restock.');await c.query('UPDATE ks_products SET stock=stock+1 WHERE user_id=$1 AND id=$2',[u,i.id]);i.restocked=true}
   delete i.restock;
  }
  if(ret.points)await movePoints(c,{owner:u,customer:sale.loyalty_customer_id,delta:-ret.points,kind:'sale_return',note:'Retur penjualan',saleRef:sale.id,allowArchived:true});
  await cashMove(c,{owner:u,actor:q.actor.id,kind:'sale_return',delta:-cashRefund(ret.paymentParts),saleRef:sale.id});
  await c.query('INSERT INTO ks_returns(user_id,sale_id,request_key,items,amount,payment_parts,points_reversed,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[u,sale.id,requestKey,JSON.stringify(ret.items),ret.amount,JSON.stringify(ret.paymentParts),ret.points,reason.trim()]);
 });
});
app.get('/v1/cash-balance',{preHandler:user},async(q,r)=>{
 const c=await db.connect();try{await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 const today=(await c.query("SELECT to_char((now() AT TIME ZONE 'Asia/Jakarta')::date,'YYYY-MM-DD') AS day")).rows[0].day;
 const report=await cashReport(c,q.user.id,today,today);const balance=await cashBalance(c,q.user.id);
 await c.query('COMMIT');return {balance,today,report};
 }catch(e){await c.query('ROLLBACK');if(e.code)throw e;return fail(r,400,e.message)}finally{c.release()}
});
app.post('/v1/cash-balance',{preHandler:user},async(q,r)=>correction(q,r,async c=>{
 try{await manualCashMove(c,q.user.id,q.actor.id,q.body)}catch(e){if(e.code||e.business)throw e;check(false,e.message)}
}));
await initActivity(db);
const prune=()=>pruneActivity(db).catch(e=>app.log.warn({err:e},'Pembersihan aktivitas tertunda'));
await prune();
setInterval(prune,24*60*60*1000).unref();
await app.register(staticFiles,{root:fileURLToPath(new URL('./public/',import.meta.url))});
app.get('/admin/',async(q,r)=>r.sendFile('admin.html'));
await app.listen({host:'0.0.0.0',port:Number(process.env.PORT||3000)});
