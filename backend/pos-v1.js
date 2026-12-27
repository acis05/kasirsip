export const PAYMENT_METHODS=['Tunai','QRIS','Transfer','Utang','Split'];
const bounded=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000000;
export function paymentDetails({method,total,paid,parts,allowSplit=false}){
 if(!PAYMENT_METHODS.includes(method)||!bounded(total))throw Error('Metode atau total pembayaran tidak valid');
 if(method==='Tunai'){
  if(!bounded(paid)||paid<total)throw Error('Uang diterima kurang atau tidak valid');
  return {paid,parts:[],change:paid-total};
 }
 if(method==='Split'){
  if(!allowSplit)throw Error('Split payment khusus Pro');
  if(!Array.isArray(parts)||parts.length<2||parts.length>3||parts.some(p=>!p||!['Tunai','QRIS','Transfer'].includes(p.method)||!bounded(p.amount)||p.amount<=0)||new Set(parts.map(p=>p.method)).size!==parts.length)throw Error('Isi minimal dua metode pembayaran berbeda');
  if(parts.reduce((s,p)=>s+p.amount,0)!==total)throw Error('Total split payment harus sama dengan total tagihan');
  return {paid:total,parts:parts.map(p=>({method:p.method,amount:p.amount})),change:0};
 }
 return {paid:method==='Utang'?0:total,parts:[],change:0};
}
export function earnedPoints(total,rate,method){
 return method==='Utang'||!Number.isSafeInteger(rate)||rate<1?0:Math.floor(total/rate);
}
export function validId(v){return /^[1-9]\d{0,17}$/.test(String(v))}
export function normalizeHold(body){
 const {items,label,discount=0,customer='',holdId}=body||{};
 if(!Array.isArray(items)||!items.length||items.length>100||items.some(i=>!i||typeof i.name!=='string'||!i.name.trim()||i.name.length>120||!Number.isSafeInteger(i.price)||i.price<1||i.price>1e9||(i.id&&!validId(i.id))))throw Error('Keranjang tidak valid');
 if(!Number.isSafeInteger(discount)||discount<0||discount>1e9||typeof label!=='string'||label.length>80||!label.trim()||(customer&&!validId(customer))||(holdId&&!validId(holdId)))throw Error('Data hold tidak valid');
 return {items:items.map(i=>({...(i.id?{id:String(i.id)}:{}),name:i.name,price:i.price})),label:label.trim(),discount,customer:customer?String(customer):null,holdId:holdId?String(holdId):null};
}
export const V1_MIGRATION=`
 ALTER TABLE ks_users ADD COLUMN IF NOT EXISTS loyalty_enabled boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS loyalty_rate integer NOT NULL DEFAULT 10000,
 ADD COLUMN IF NOT EXISTS loyalty_reward text NOT NULL DEFAULT '';
 ALTER TABLE ks_customers ADD COLUMN IF NOT EXISTS reward_points bigint NOT NULL DEFAULT 0;
 ALTER TABLE ks_sales ADD COLUMN IF NOT EXISTS payment_parts jsonb NOT NULL DEFAULT '[]',
 ADD COLUMN IF NOT EXISTS loyalty_customer_id bigint REFERENCES ks_customers(id),
 ADD COLUMN IF NOT EXISTS loyalty_rate integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS loyalty_earned bigint NOT NULL DEFAULT 0;
 CREATE TABLE IF NOT EXISTS ks_point_movements(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES ks_users(id),customer_id bigint NOT NULL REFERENCES ks_customers(id),delta bigint NOT NULL,kind text NOT NULL,note text NOT NULL DEFAULT '',sale_ref bigint,created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX IF NOT EXISTS ks_points_user_date ON ks_point_movements(user_id,created_at DESC,id DESC);
 CREATE TABLE IF NOT EXISTS ks_holds(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES ks_users(id),label text NOT NULL,items jsonb NOT NULL,discount bigint NOT NULL DEFAULT 0,customer_id bigint REFERENCES ks_customers(id),created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX IF NOT EXISTS ks_holds_user ON ks_holds(user_id,id DESC);
`;
export async function movePoints(c,{owner,customer,delta,kind,note='',saleRef=null,allowArchived=false}){
 if(!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>100000000000)throw Object.assign(Error('Jumlah poin tidak valid'),{business:true});
 const r=await c.query(`UPDATE ks_customers SET reward_points=reward_points+$3 WHERE user_id=$1 AND id=$2 AND ($4::boolean OR NOT archived) AND reward_points+$3>=0 RETURNING reward_points`,[owner,customer,delta,allowArchived]);
 if(!r.rowCount)throw Object.assign(Error('Pelanggan tidak ditemukan atau saldo poin tidak cukup. Koreksi saldo poin terlebih dahulu.'),{business:true});
 await c.query('INSERT INTO ks_point_movements(user_id,customer_id,delta,kind,note,sale_ref) VALUES($1,$2,$3,$4,$5,$6)',[owner,customer,delta,kind,note,saleRef]);
 return Number(r.rows[0].reward_points);
}
export const TOP_PRODUCTS_SQL=`
 SELECT max(i->>'name') AS name,count(*) AS qty
 FROM ks_sales s CROSS JOIN LATERAL jsonb_array_elements(s.items) AS x(i)
 WHERE s.user_id=$1 AND s.created_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date-6)::timestamp AT TIME ZONE 'Asia/Jakarta') AND i->>'id' IS NOT NULL
 GROUP BY i->>'id' ORDER BY qty DESC,name ASC LIMIT 10`;
export const BUSY_HOURS_SQL=`
 SELECT extract(hour FROM created_at AT TIME ZONE 'Asia/Jakarta')::integer AS hour,count(*) AS count
 FROM ks_sales WHERE user_id=$1 AND created_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date-6)::timestamp AT TIME ZONE 'Asia/Jakarta')
 GROUP BY 1 ORDER BY 1`;
