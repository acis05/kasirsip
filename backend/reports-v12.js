// All monetary values are integer Rupiah. Reports recognize returns on the return date.
export const V12_MIGRATION = `
CREATE TABLE IF NOT EXISTS ks_returns(
 id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES ks_users(id),sale_id bigint NOT NULL REFERENCES ks_sales(id),
 request_key text NOT NULL,items jsonb NOT NULL,amount bigint NOT NULL CHECK(amount>=0),
 payment_parts jsonb NOT NULL DEFAULT '[]',points_reversed bigint NOT NULL DEFAULT 0,
 reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,request_key)
);
CREATE INDEX IF NOT EXISTS ks_returns_user_date ON ks_returns(user_id,created_at);
CREATE INDEX IF NOT EXISTS ks_returns_sale ON ks_returns(user_id,sale_id);
CREATE TABLE IF NOT EXISTS ks_stock_events(
 id bigserial PRIMARY KEY,user_id bigint NOT NULL,product_id bigint NOT NULL,name text NOT NULL,
 before_qty integer,after_qty integer,delta integer,kind text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ks_stock_events_user_date ON ks_stock_events(user_id,created_at);
CREATE TABLE IF NOT EXISTS ks_v12_meta(key text PRIMARY KEY,started_at timestamptz NOT NULL DEFAULT now());
INSERT INTO ks_v12_meta(key) VALUES('stock_ledger') ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION ks_v12_stock_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous integer; event_kind text;
BEGIN
 IF TG_OP='INSERT' THEN previous:=NULL;
 ELSE previous:=OLD.stock;
 END IF;
 IF previous IS NOT DISTINCT FROM NEW.stock THEN RETURN NEW; END IF;
 event_kind:=coalesce(nullif(current_setting('ks.stock_reason',true),''),'Penyesuaian / stok awal');
 INSERT INTO ks_stock_events(user_id,product_id,name,before_qty,after_qty,delta,kind)
 VALUES(NEW.user_id,NEW.id,NEW.name,previous,NEW.stock,
 CASE WHEN NEW.stock IS NULL THEN NULL ELSE NEW.stock-coalesce(previous,0) END,event_kind);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ks_v12_stock_trigger ON ks_products;
CREATE TRIGGER ks_v12_stock_trigger AFTER INSERT OR UPDATE OF stock ON ks_products
 FOR EACH ROW EXECUTE FUNCTION ks_v12_stock_event();
`;
export function period(from,to){
 const valid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 if(!valid(from)||!valid(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>365)throw Error('Pilih periode maksimal 366 hari.');
 return [from,to];
}
export function allocation(weights,total){
 if(!Array.isArray(weights)||weights.some(x=>!Number.isSafeInteger(x)||x<0)||!Number.isSafeInteger(total)||total<0)throw Error('Nominal tidak valid');
 const sum=weights.reduce((a,b)=>a+BigInt(b),0n);if(sum===0n){if(total!==0)throw Error('Nominal tidak sesuai');return weights.map(()=>0)}
 let cursor=0n,previous=0n;return weights.map(w=>{cursor+=BigInt(w);const next=cursor*BigInt(total)/sum,part=Number(next-previous);previous=next;return part});
}
export function saleUnits(sale){
 const items=sale.items,net=Number(sale.total);const allocated=allocation(items.map(i=>Number(i.price)),net);
 return items.map((i,index)=>({...i,index,amount:allocated[index]}));
}
export function prepareReturn(sale,previous,selected){
 const units=saleUnits(sale),used=new Set(previous.flatMap(r=>r.items.map(i=>i.index)));
 if(!Array.isArray(selected)||!selected.length||selected.length>100)throw Error('Pilih barang yang diretur');
 const ids=new Set();
 const items=selected.map(x=>{if(!x||!Number.isInteger(x.index)||!units[x.index]||used.has(x.index)||ids.has(x.index)||typeof x.restock!=='boolean')throw Error('Barang sudah diretur atau pilihan tidak valid');ids.add(x.index);return {...units[x.index],restock:!!units[x.index].id&&x.restock}});
 const amount=items.reduce((a,b)=>a+b.amount,0),priorAmount=previous.reduce((a,b)=>a+Number(b.amount),0);
 if(priorAmount+amount>Number(sale.total))throw Error('Retur melebihi transaksi');
 let paymentParts;
 if(sale.method==='Split'){
  const remaining=sale.payment_parts.map(p=>({method:p.method,amount:Number(p.amount)-previous.reduce((a,r)=>a+(r.payment_parts||[]).filter(x=>x.method===p.method).reduce((n,x)=>n+Number(x.amount),0),0)}));
  if(remaining.some(p=>p.amount<0)||remaining.reduce((a,b)=>a+b.amount,0)<amount)throw Error('Saldo refund tidak valid');
  const split=allocation(remaining.map(p=>p.amount),amount);paymentParts=remaining.map((p,i)=>({method:p.method,amount:split[i]})).filter(p=>p.amount);
 }else paymentParts=[{method:sale.method,amount}];
 const priorPoints=previous.reduce((a,r)=>a+Number(r.points_reversed||0),0);
 const earned=Number(sale.loyalty_earned||0),rate=Number(sale.loyalty_rate||0);
 const target=rate>0?Math.max(0,Math.min(earned,Math.floor((Number(sale.total)-priorAmount-amount)/rate))):0;
 return {items,amount,paymentParts,points:Math.max(0,earned-priorPoints-target)};
}
const qdate=alias=>`${alias}.created_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Jakarta') AND ${alias}.created_at < (($3::date+1)::timestamp AT TIME ZONE 'Asia/Jakarta')`;
const n=v=>Number(v||0);
const cap=10000;
async function bounded(c,sql,args){const {rows}=await c.query(sql+' LIMIT '+(cap+1),args);if(rows.length>cap)throw Error('Data lebih dari 10.000 baris. Pilih periode lebih pendek.');return rows}
const cols=(...v)=>v;
const col=(label,type='text')=>({label,type});
const result=(title,columns,rows,note='',totals=[])=>({title,columns,rows,note,totals});
const sum=(rows,i)=>rows.reduce((a,r)=>a+n(r[i]),0);
const productNote='Penjualan bersih setelah diskon dan retur pada tanggal kejadian. Kategori transaksi lama memakai kategori master saat ini bila belum tersimpan.';
export const REPORT_KEYS=['overview','items','categories','methods','profit','debts','expenses','best','slow','stock','mutations','loyalty'];
export async function makeReport(c,owner,type,from,to){
 if(!REPORT_KEYS.includes(type))throw Error('Jenis laporan tidak valid');
 period(from,to);const a=[owner,from,to];
 const read=(sql,args=a)=>bounded(c,sql,args);
 if(type==='debts'){
  const rows=await read(`SELECT d.created_at,d.id,c.name,d.note,d.amount,d.paid,d.amount-d.paid AS remaining FROM ks_debts d JOIN ks_customers c ON c.user_id=d.user_id AND c.id=d.customer_id WHERE d.user_id=$1 AND ${qdate('d')} ORDER BY d.created_at,d.id`);
  const data=rows.map(r=>[r.created_at,'#'+r.id,r.name,r.note||'',n(r.amount),n(r.paid),n(r.remaining)]);
  return result('Buku utang pelanggan',cols(col('Tanggal','date'),col('ID'),col('Pelanggan'),col('Catatan'),col('Tagihan saat ini','money'),col('Pelunasan saat ini','money'),col('Sisa saat ini','money')),data,'Periode berdasarkan tanggal utang dibuat. Saldo dan pelunasan adalah posisi terkini, termasuk pelunasan setelah periode.',[['Tagihan',sum(data,4),'money'],['Sisa utang',sum(data,6),'money']]);
 }
 if(type==='expenses'){
  const rows=await read(`SELECT e.created_at,e.name,e.amount FROM ks_expenses e WHERE e.user_id=$1 AND ${qdate('e')} ORDER BY e.created_at,e.id`);
  const data=rows.map(r=>[r.created_at,r.name,n(r.amount)]);
  return result('Pengeluaran operasional',cols(col('Tanggal','date'),col('Pengeluaran'),col('Nominal','money')),data,'Pengeluaran yang tercatat.',[['Total pengeluaran',sum(data,2),'money']]);
 }
 if(type==='stock'){
  const rows=await read('SELECT name,category,unit,stock,cost FROM ks_products WHERE user_id=$1 AND NOT archived ORDER BY name,id',[owner]);
  const data=rows.map(r=>[r.name,r.category||'Tanpa kategori',r.unit||'pcs',r.stock===null?'Tidak dilacak':n(r.stock),r.stock===null?'—':n(r.stock)*n(r.cost)]);
  return result('Posisi stok',cols(col('Barang'),col('Kategori'),col('Satuan'),col('Stok saat ini'),col('Nilai modal','money')),data,'Posisi stok saat laporan dibuka; filter tanggal tidak berlaku.',[['Nilai persediaan tercatat',sum(data.filter(r=>typeof r[4]==='number'),4),'money']]);
 }
 if(type==='mutations'){
  const rows=await read(`SELECT * FROM (
   SELECT e.created_at,e.name,e.kind,e.before_qty,e.after_qty,e.delta FROM ks_stock_events e WHERE e.user_id=$1 AND ${qdate('e')}
   UNION ALL
   SELECT l.created_at,p.name,'Stok masuk (riwayat lama)',NULL::integer,NULL::integer,l.qty
   FROM ks_stocklog l JOIN ks_products p ON p.id=l.product_id AND p.user_id=l.user_id
   WHERE l.user_id=$1 AND ${qdate('l')} AND l.created_at<(SELECT started_at FROM ks_v12_meta WHERE key='stock_ledger')
   UNION ALL
   SELECT s.created_at,i->>'name','Penjualan (riwayat lama; estimasi)',NULL::integer,NULL::integer,-count(*)::integer
   FROM ks_sales s CROSS JOIN LATERAL jsonb_array_elements(s.items) i
   WHERE s.user_id=$1 AND ${qdate('s')} AND s.created_at<(SELECT started_at FROM ks_v12_meta WHERE key='stock_ledger') AND i->>'id' IS NOT NULL
   GROUP BY s.id,s.created_at,i->>'name',i->>'id'
  ) m ORDER BY created_at,name`);
  const data=rows.map(r=>[r.created_at,r.name,r.kind,r.before_qty??'—',r.delta??'—',r.after_qty??'—']);
  return result('Rincian mutasi stok',cols(col('Tanggal','date'),col('Barang'),col('Mutasi'),col('Sebelum'),col('Perubahan'),col('Sesudah')),data,'Mutasi akurat mulai v1.2. Riwayat lama direkonstruksi dari transaksi dan stok masuk yang masih tersimpan; stok awal, koreksi lama, dan status pelacakan historis tidak diketahui.');
 }
 if(type==='loyalty'){
  const rows=await read(`SELECT m.created_at,c.name,m.kind,m.delta,m.note,m.sale_ref FROM ks_point_movements m JOIN ks_customers c ON c.id=m.customer_id AND c.user_id=m.user_id WHERE m.user_id=$1 AND ${qdate('m')} ORDER BY m.created_at,m.id`);
  const balance=(await c.query('SELECT coalesce(sum(reward_points),0) AS balance FROM ks_customers WHERE user_id=$1',[owner])).rows[0];
  const kinds={earn:'Poin transaksi',adjust:'Tambah manual',redeem:'Tukar poin',sale_edit:'Koreksi transaksi',sale_delete:'Hapus transaksi',sale_return:'Retur'};
  const data=rows.map(r=>[r.created_at,r.name,kinds[r.kind]||r.kind,n(r.delta),r.note||'',r.sale_ref?'#'+r.sale_ref:'—']);
  return result('Loyalitas dan reward',cols(col('Tanggal','date'),col('Pelanggan'),col('Aktivitas'),col('Perubahan poin','number'),col('Catatan'),col('Transaksi')),data,'Riwayat selama periode; saldo adalah total posisi terkini. Pencatatan program loyalitas tetap khusus Pro.',[['Poin masuk',sum(data.filter(r=>r[3]>0),3),'number'],['Poin keluar',-sum(data.filter(r=>r[3]<0),3),'number'],['Saldo saat ini',n(balance.balance),'number']]);
 }
 const sales=await read(`SELECT s.id,s.items,s.total,s.method,s.payment_parts,s.discount FROM ks_sales s WHERE s.user_id=$1 AND ${qdate('s')} ORDER BY s.id`);
 const returns=await read(`SELECT r.items,r.amount,r.payment_parts FROM ks_returns r WHERE r.user_id=$1 AND ${qdate('r')} ORDER BY r.id`);
 const sold=sales.reduce((a,s)=>a+n(s.total),0),refunded=returns.reduce((a,r)=>a+n(r.amount),0),net=sold-refunded;
 if(type==='methods'){
  const m=new Map(['Tunai','QRIS','Transfer','Utang'].map(k=>[k,[0,0]]));
  function add(parts,index){for(const p of parts){if(!m.has(p.method))m.set(p.method,[0,0]);m.get(p.method)[index]+=n(p.amount)}}
  for(const s of sales)add(s.method==='Split'?s.payment_parts:[{method:s.method,amount:s.total}],0);
  for(const r of returns)add(r.payment_parts,1);
  return result('Penjualan per metode pembayaran',cols(col('Metode'),col('Penjualan','money'),col('Retur','money'),col('Bersih','money')),[...m].map(([k,v])=>[k,...v,v[0]-v[1]]),'Split dipecah ke setiap metode. Utang berarti nilai penjualan kredit, bukan kas yang diterima.',[['Penjualan bersih',net,'money']]);
 }
 if(type==='profit'||type==='overview'){
  const expense=n((await c.query(`SELECT coalesce(sum(e.amount),0) AS amount FROM ks_expenses e WHERE e.user_id=$1 AND ${qdate('e')}`,a)).rows[0].amount);
  let cost=0,unknown=0;
  for(const s of sales)for(const i of s.items){if(i.cost==null)unknown++;else cost+=n(i.cost)}
  // Returned goods put back into stock reverse COGS; damaged goods remain a cost.
  for(const r of returns)for(const i of r.items)if(i.restocked){if(i.cost==null)unknown++;else cost-=n(i.cost)}
  const data=type==='overview'?[['Penjualan setelah diskon',sold],['Retur',-refunded],['Penjualan bersih',net],['Pengeluaran',-expense]]:[['Penjualan setelah diskon',sold],['Retur',-refunded],['Penjualan bersih',net],['HPP bersih tercatat',cost],['Laba kotor estimasi',net-cost],['Pengeluaran operasional',expense],['Laba bersih estimasi',net-cost-expense]];
  return result(type==='overview'?'Ringkasan penjualan':'Laporan laba rugi',cols(col('Komponen'),col('Nilai','money')),data,type==='profit'?'Estimasi berbasis transaksi, bukan laporan akuntansi lengkap. Pastikan harga modal produk telah diisi; HPP nol tetap dihitung nol. '+unknown+' item terkait tidak memiliki HPP tercatat. Barang retur yang tidak kembali ke stok tetap menjadi biaya.':'Penjualan dan retur dicatat pada tanggal masing-masing.',type==='overview'?[['Transaksi',sales.length,'number'],['Retur',refunded,'money'],['Omzet bersih',net,'money']]:[['Laba bersih estimasi',net-cost-expense,'money']]);
 }
 const products=await read('SELECT id,name,category,archived FROM ks_products WHERE user_id=$1 ORDER BY id',[owner]);
 const byId=new Map(products.map(p=>[String(p.id),p])),groups=new Map();
 function add(i,returned){
  const p=byId.get(String(i.id)),category=i.category??p?.category??'',name=p?.name||i.name||'Penjualan manual';
  const key=type==='categories'?(category||'Tanpa kategori'):i.id?'id:'+i.id:'manual:'+name;
  if(!groups.has(key))groups.set(key,{name:type==='categories'?key:name,qty:0,returned:0,sold:0,refund:0,category:category||'Tanpa kategori',product:!!i.id});
  const g=groups.get(key);if(returned){g.returned++;g.refund+=n(i.amount)}else{g.qty++;g.sold+=n(i.amount)}
 }
 for(const s of sales)for(const i of saleUnits(s))add(i,false);
 for(const r of returns)for(const i of r.items)add(i,true);
 if(type==='slow')for(const p of products)if(!p.archived&&!groups.has('id:'+p.id))groups.set('id:'+p.id,{name:p.name,qty:0,returned:0,sold:0,refund:0,category:p.category||'Tanpa kategori',product:true});
 let values=[...groups.values()];
 if(type==='best'||type==='slow')values=values.filter(g=>g.product&&(type!=='best'||g.qty-g.returned>0));
 if(type==='slow'){const active=new Set(products.filter(p=>!p.archived).map(p=>groups.get('id:'+p.id)));values=values.filter(g=>active.has(g))}
 values.sort((a,b)=>(type==='slow'?(a.qty-a.returned)-(b.qty-b.returned):(b.qty-b.returned)-(a.qty-a.returned))||a.name.localeCompare(b.name,'id'));
 const data=values.map(g=>[g.name,g.qty,g.returned,g.qty-g.returned,g.sold,g.refund,g.sold-g.refund]);
 return result({items:'Penjualan per barang',categories:'Penjualan per kategori',best:'Produk terlaris',slow:'Produk kurang laku'}[type],cols(col(type==='categories'?'Kategori':'Barang'),col('Terjual','number'),col('Retur','number'),col('Unit bersih','number'),col('Penjualan','money'),col('Retur Rp','money'),col('Bersih','money')),data,productNote+(type==='slow'?' Produk aktif, termasuk yang tidak terjual. Urut unit bersih terendah.':type==='best'?' Urut unit bersih tertinggi.':''),[['Unit bersih',sum(data,3),'number'],['Penjualan bersih',sum(data,6),'money']]);
}
