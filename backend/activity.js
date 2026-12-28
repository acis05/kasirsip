// Lightweight product analytics: event type, account ID, actor ID, timestamp only.
// No passwords, IP addresses, search terms, customer names or business amounts.
export const MENU_NAMES=Object.freeze({dashboard:'Dashboard',cash:'Kasir',products:'Produk & stok',history:'Daftar transaksi',customers:'Pelanggan',stockroom:'Stok masuk',debts:'Buku utang',expenses:'Pengeluaran',reports:'Laporan',receiptSettings:'Setting struk',account:'Akun & langganan',team:'Hak akses',loyalty:'Loyalitas pelanggan',returns:'Retur penjualan',cashBalance:'Saldo kas'});
const writes=Object.freeze({
 '/v1/sales':'sale_create','/v1/products':'product_create','/v1/products/archive':'product_archive','/v1/customers':'customer_create','/v1/customers/edit':'customer_edit','/v1/customers/archive':'customer_archive','/v1/stockin':'stockin_create','/v1/expenses':'expense_create','/v1/debts':'debt_create','/v1/debtpay':'debtpay_create','/v1/profile':'profile_update','/v1/receipt-settings':'receipt_update','/v1/restore-products':'products_import','/v1/team':'team_update','/v1/logout':'logout','/v1/password':'password_update','/v1/loyalty/settings':'loyalty_settings','/v1/loyalty/adjust':'loyalty_adjust','/v1/holds':'hold_save','/v1/holds/:id/delete':'hold_delete','/v1/returns':'sale_return','/v1/cash-balance':'cash_movement',
});
const corrections=Object.freeze({'/v1/sales/:id/correct':'sale','/v1/stocklog/:id/correct':'stockin','/v1/debts/:id/correct':'debt','/v1/expenses/:id/correct':'expense','/v1/debtpayments/:id/correct':'debtpay'});
export function canRecordMenu(actor,owner,menu,pro){
 if(typeof menu!=='string'||!Object.hasOwn(MENU_NAMES,menu))return false;
 if(!pro&&['team','debts','expenses','receiptSettings','loyalty'].includes(menu))return false;
 if(!actor.owner_id)return true;
 return menu==='cash'||(!['account','team'].includes(menu)&&actor.permissions?.[menu]===true);
}
export function eventFor(q,statusCode){
 if(statusCode<200||statusCode>=300||q.method!=='POST')return null;
 const path=q.routeOptions?.url;
 if(path==='/v1/register'||path==='/v1/login'){
   if(!q.activityActor)return null;
   return {actor:q.activityActor,event:path.endsWith('/register')?'register':'login',dedupe:false};
 }
 if(!q.actor)return null;
 if(path==='/v1/activity'){
   if(!q.activityMenu||!Object.hasOwn(MENU_NAMES,q.activityMenu))return null;
   return {actor:q.actor,event:'menu_'+q.activityMenu,dedupe:true};
 }
 if(Object.hasOwn(corrections,path)&&['edit','delete'].includes(q.body?.action))
   return {actor:q.actor,event:corrections[path]+'_'+q.body.action,dedupe:false};
 if(!Object.hasOwn(writes,path))return null;
 const event=path==='/v1/products'&&q.body?.id?'product_edit':writes[path];
 return {actor:q.actor,event,dedupe:false};
}
export async function initActivity(db){
 await db.query(`CREATE TABLE IF NOT EXISTS ks_activity (
   id bigserial PRIMARY KEY, owner_id bigint NOT NULL REFERENCES ks_users(id) ON DELETE CASCADE,
   actor_id bigint NOT NULL REFERENCES ks_users(id) ON DELETE CASCADE,
   event text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), bucket bigint
 );
 CREATE INDEX IF NOT EXISTS ks_activity_owner_time ON ks_activity(owner_id,occurred_at DESC,id DESC);
 CREATE INDEX IF NOT EXISTS ks_activity_time ON ks_activity(occurred_at);
 CREATE UNIQUE INDEX IF NOT EXISTS ks_activity_menu_bucket ON ks_activity(actor_id,event,bucket) WHERE bucket IS NOT NULL;
 CREATE INDEX IF NOT EXISTS ks_products_user_active ON ks_products(user_id) WHERE NOT archived;
 CREATE INDEX IF NOT EXISTS ks_customers_user_active ON ks_customers(user_id) WHERE NOT archived;`);
}
export async function pruneActivity(db){await db.query("DELETE FROM ks_activity WHERE occurred_at < now() - interval '90 days'")}
export async function recordActivity(db,record){
 if(!record)return;
 const {actor,event,dedupe}=record;
 await db.query(`INSERT INTO ks_activity(owner_id,actor_id,event,bucket)
 VALUES($1,$2,$3,CASE WHEN $4::boolean THEN floor(extract(epoch FROM now())/300)::bigint END)
 ON CONFLICT DO NOTHING`,[actor.owner_id||actor.id,actor.id,event,dedupe]);
}
export const ADMIN_USERS_SQL=`WITH accounts AS (
 SELECT id,email,shop,whatsapp,suspended,pro_until,created_at
 FROM ks_users WHERE owner_id IS NULL ORDER BY id DESC LIMIT 1000
 ), summary AS (
 SELECT owner_id,
  max(occurred_at) FILTER (WHERE event <> 'register') AS last_activity,
  max(occurred_at) FILTER (WHERE event = 'login') AS last_login,
  count(*) FILTER (WHERE occurred_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date - 6)::timestamp AT TIME ZONE 'Asia/Jakarta') AND event NOT IN ('register','logout')) AS events7,
  count(DISTINCT (occurred_at AT TIME ZONE 'Asia/Jakarta')::date) FILTER (WHERE occurred_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date - 6)::timestamp AT TIME ZONE 'Asia/Jakarta') AND event NOT IN ('register','logout')) AS active_days7,
  count(*) FILTER (WHERE event='login' AND occurred_at >= now()-interval '30 days') AS logins30,
  count(*) FILTER (WHERE event='sale_create') AS recorded_sales,
  count(*) FILTER (WHERE event IN ('product_create','customer_create','products_import')) AS recorded_setup,
  count(*) FILTER (WHERE event NOT IN ('register','logout')) AS usage_events
 FROM ks_activity WHERE owner_id IN (SELECT id FROM accounts) AND occurred_at >= now()-interval '90 days' GROUP BY owner_id
 )
 SELECT a.*,s.last_activity,s.last_login,
  coalesce(s.events7,0) AS events7,coalesce(s.active_days7,0) AS active_days7,coalesce(s.logins30,0) AS logins30,
  coalesce(s.recorded_sales,0) AS recorded_sales,coalesce(s.recorded_setup,0) AS recorded_setup,coalesce(s.usage_events,0) AS usage_events,
  (SELECT count(*) FROM ks_products WHERE user_id=a.id AND NOT archived) AS products_count,
  (SELECT count(*) FROM ks_customers WHERE user_id=a.id AND NOT archived) AS customers_count,
  (SELECT count(*) FROM ks_sales WHERE user_id=a.id) AS sales_count,
  (SELECT max(created_at) FROM ks_sales WHERE user_id=a.id) AS last_sale,
  (SELECT min(created_at) FROM ks_sales WHERE user_id=a.id) AS first_sale,
  recent.event AS last_event, (a.created_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date - 6)::timestamp AT TIME ZONE 'Asia/Jakarta')) AS registered7
 FROM accounts a LEFT JOIN summary s ON s.owner_id=a.id
 LEFT JOIN LATERAL (SELECT event FROM ks_activity WHERE owner_id=a.id AND event <> 'register' AND occurred_at>=now()-interval '90 days' ORDER BY occurred_at DESC,id DESC LIMIT 1) recent ON true
 ORDER BY a.id DESC`;
export function adminAccount(row,publicUser){
 const n=k=>Number(row[k]||0);
 return {...publicUser(row),whatsapp:row.whatsapp||null,created_at:row.created_at,last_activity:row.last_activity,last_login:row.last_login,last_event:row.last_event,
  products_count:n('products_count'),customers_count:n('customers_count'),sales_count:n('sales_count'),first_sale:row.first_sale,last_sale:row.last_sale,
  events7:n('events7'),active_days7:n('active_days7'),logins30:n('logins30'),registered7:row.registered7===true,
  stage:n('sales_count')||n('recorded_sales')?'selling':n('products_count')||n('customers_count')||n('recorded_setup')?'setup':n('usage_events')?'explore':'unknown'};
}
export const ADMIN_ACTIVITY_SQL=`SELECT event,occurred_at,CASE WHEN actor_id=owner_id THEN 'owner' ELSE 'operator' END AS role
 FROM ks_activity WHERE owner_id=$1 AND occurred_at >= now()-interval '90 days'
 ORDER BY occurred_at DESC,id DESC LIMIT 100`;
