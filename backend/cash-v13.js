import {period} from './reports-v12.js';
export const V13_MIGRATION=`
ALTER TABLE ks_sales ADD COLUMN IF NOT EXISTS cash_drawer_recorded boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS ks_cash_movements(
 id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES ks_users(id),actor_id bigint REFERENCES ks_users(id),
 kind text NOT NULL,delta bigint NOT NULL CHECK(delta<>0),note text NOT NULL DEFAULT '',
 sale_ref bigint,request_key text,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,request_key)
);
CREATE INDEX IF NOT EXISTS ks_cash_movements_user_date ON ks_cash_movements(user_id,created_at,id);
`;
export const CASH_KIND={opening:'Saldo awal / modal kas',deposit:'Tambah saldo kas',withdraw:'Tarik saldo kas',sale:'Penjualan tunai',sale_edit:'Koreksi penjualan',sale_delete:'Hapus penjualan',sale_return:'Retur tunai'};
export function cashPortion(method,total,parts=[]){
 if(method==='Tunai')return Number(total||0);
 if(method==='Split')return (Array.isArray(parts)?parts:[]).filter(p=>p.method==='Tunai').reduce((n,p)=>n+Number(p.amount||0),0);
 return 0;
}
export function cashRefund(parts=[]){return (Array.isArray(parts)?parts:[]).filter(p=>p.method==='Tunai').reduce((n,p)=>n+Number(p.amount||0),0)}
export function manualMovement(b){
 const {kind,amount,note,requestKey}=b||{};
 if(!['opening','deposit','withdraw'].includes(kind)||!Number.isSafeInteger(amount)||amount<1||amount>1e9||typeof note!=='string'||note.length>300||(kind==='withdraw'&&!note.trim())||typeof requestKey!=='string'||!/^[a-zA-Z0-9_-]{16,80}$/.test(requestKey))throw Error('Isi nominal, jenis mutasi, dan alasan penarikan dengan benar.');
 return {kind,delta:kind==='withdraw'?-amount:amount,note:note.trim(),requestKey};
}
export async function cashBalance(c,u){
 return Number((await c.query('SELECT coalesce(sum(delta),0) AS balance FROM ks_cash_movements WHERE user_id=$1',[u])).rows[0].balance);
}
// Caller must hold the same owner row lock as checkout/correction. Automatic
// changes may create a negative difference; manual withdrawals cannot.
export async function cashMove(c,{owner,actor,kind,delta,note='',saleRef=null,requestKey=null}){
 if(!delta)return;
 if(!Number.isSafeInteger(delta)||Math.abs(delta)>1e11||!Object.hasOwn(CASH_KIND,kind))throw Object.assign(Error('Mutasi kas tidak valid'),{business:true});
 await c.query('INSERT INTO ks_cash_movements(user_id,actor_id,kind,delta,note,sale_ref,request_key) VALUES($1,$2,$3,$4,$5,$6,$7)',[owner,actor,kind,delta,note,saleRef,requestKey]);
}
export async function manualCashMove(c,owner,actor,b){
 const move=manualMovement(b);
 const old=await c.query('SELECT kind,delta,note FROM ks_cash_movements WHERE user_id=$1 AND request_key=$2',[owner,move.requestKey]);
 if(old.rowCount){const x=old.rows[0];if(x.kind!==move.kind||Number(x.delta)!==move.delta||x.note!==move.note)throw Object.assign(Error('Permintaan mutasi sudah digunakan'),{business:true});return}
 if(move.kind==='withdraw'&&await cashBalance(c,owner)<-move.delta)throw Object.assign(Error('Saldo kas tidak mencukupi untuk penarikan'),{business:true});
 await cashMove(c,{owner,actor,...move});
}
export async function cashReport(c,u,from,to){
 period(from,to);
 const a=[u,from,to];
 const opening=Number((await c.query(`SELECT coalesce(sum(delta),0) AS balance FROM ks_cash_movements WHERE user_id=$1 AND created_at<($2::date::timestamp AT TIME ZONE 'Asia/Jakarta')`,a.slice(0,2))).rows[0].balance);
 const {rows}=await c.query(`SELECT id,created_at,kind,delta,note,sale_ref FROM ks_cash_movements WHERE user_id=$1 AND created_at>=($2::date::timestamp AT TIME ZONE 'Asia/Jakarta') AND created_at<(($3::date+1)::timestamp AT TIME ZONE 'Asia/Jakarta') ORDER BY created_at,id LIMIT 10001`,a);
 if(rows.length>10000)throw Error('Mutasi lebih dari 10.000 baris. Pilih periode lebih pendek.');
 let balance=opening,incoming=0,outgoing=0;
 const data=rows.map(x=>{const amount=Number(x.delta);balance+=amount;if(amount>0)incoming+=amount;else outgoing-=amount;return [x.created_at,CASH_KIND[x.kind]||x.kind,x.note||'',x.sale_ref?'#'+x.sale_ref:'—',Math.max(0,amount),Math.max(0,-amount),balance]});
 return {title:'Laporan mutasi kas',columns:[{label:'Tanggal',type:'date'},{label:'Mutasi'},{label:'Catatan'},{label:'Struk'},{label:'Masuk',type:'money'},{label:'Keluar',type:'money'},{label:'Saldo',type:'money'}],rows:data,totals:[['Saldo sebelum periode',opening,'money'],['Kas masuk',incoming,'money'],['Kas keluar',outgoing,'money'],['Saldo akhir',balance,'money']],note:'Saldo kas fisik tercatat, bukan saldo bank. Penjualan/refund tunai dan porsi tunai split tercatat otomatis sejak v1.3. Pengeluaran dan pelunasan utang tunai dicatat sebagai mutasi manual bila memengaruhi kas. Saldo awal menambah saldo, bukan meresetnya.'};
}
