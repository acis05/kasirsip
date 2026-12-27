import test from 'node:test';
import assert from 'node:assert/strict';
import {allocation,prepareReturn,saleUnits,makeReport,period,V12_MIGRATION,REPORT_KEYS} from './reports-v12.js';
import {eventFor,canRecordMenu} from './activity.js';
const sale={id:'1',items:[{id:'1',name:'Kopi',category:'Minuman',price:10001,cost:4000},{id:'2',name:'Roti',category:'Makanan',price:10000,cost:3000}],total:18000,method:'Split',payment_parts:[{method:'Tunai',amount:6000},{method:'QRIS',amount:12000}],loyalty_earned:1,loyalty_rate:10000};
test('allocation exact, deterministic, even with rounding and zero',()=>{assert.deepEqual(allocation([1,1,1],2),[0,1,1]);assert.deepEqual(allocation([0,0],0),[0,0]);assert.equal(saleUnits(sale).reduce((a,b)=>a+b.amount,0),18000);assert.deepEqual(allocation([1e9,1e9],1e9),[5e8,5e8])});
test('partial returns respect original unit and discount; split reconciles, points reversed once',()=>{
 const a=prepareReturn(sale,[],[{index:0,restock:true}]);
 const previous=[{...a,payment_parts:a.paymentParts,points_reversed:a.points}];
 const b=prepareReturn(sale,previous,[{index:1,restock:false}]);
 assert.equal(a.amount+b.amount,18000);assert.equal(a.points+b.points,1);
 for(const p of sale.payment_parts)assert.equal([...a.paymentParts,...b.paymentParts].filter(x=>x.method===p.method).reduce((n,x)=>n+x.amount,0),p.amount);
 assert.throws(()=>prepareReturn(sale,previous,[{index:0,restock:true}]),/diretur/);
 assert.throws(()=>prepareReturn(sale,[],[{index:0,restock:true},{index:0,restock:false}]));
 assert.throws(()=>prepareReturn(sale,[],[{index:99,restock:true}]));
});
test('period validated and stock migration additive',()=>{assert.deepEqual(period('2026-01-01','2026-12-31'),['2026-01-01','2026-12-31']);assert.throws(()=>period('2026-02-30','2026-03-01'));assert.throws(()=>period('2025-01-01','2026-12-31'));assert.match(V12_MIGRATION,/UNIQUE\(user_id,request_key\)/);assert.match(V12_MIGRATION,/AFTER INSERT OR UPDATE OF stock/)});
const ret=prepareReturn(sale,[],[{index:0,restock:true}]);
const savedRet={amount:ret.amount,items:ret.items.map(i=>({...i,restocked:true})),payment_parts:ret.paymentParts};
const prods=[{id:'1',name:'Kopi',category:'Minuman',stock:1,cost:4000},{id:'2',name:'Roti',category:'Makanan',stock:0,cost:3000},{id:'3',name:'Teh',category:'Minuman',stock:9,cost:1000}];
const c={query:async(sql,args)=>{
 assert.equal(args[0],'7');
 if(sql.includes('ks_stock_events'))return {rows:[{created_at:'2026-12-20',name:'Kopi',kind:'Retur penjualan',before_qty:0,after_qty:1,delta:1}]};
 if(sql.includes('ks_point_movements'))return {rows:[{created_at:'2026-12-20',name:'A',kind:'sale_return',delta:-1,note:'Retur',sale_ref:'1'}]};
 if(sql.includes('sum(reward_points)'))return {rows:[{balance:2}]};
 if(sql.includes('FROM ks_debts'))return {rows:[{created_at:'2026-12-20',id:1,name:'A',amount:1000,paid:200,remaining:800}]};
 if(sql.includes('sum(e.amount)'))return {rows:[{amount:1000}]};
 if(sql.includes('FROM ks_expenses'))return {rows:[{created_at:'2026-12-20',name:'Gas',amount:1000}]};
 if(sql.includes('FROM ks_sales'))return {rows:[sale]};
 if(sql.includes('FROM ks_returns'))return {rows:[savedRet]};
 if(sql.includes('FROM ks_products'))return {rows:prods};
 throw Error('Unexpected SQL '+sql);
}};
test('all reports return schema and rows, totals reconcile after refund',async()=>{
 const map={};for(const key of REPORT_KEYS){const d=await makeReport(c,'7',key,'2026-12-01','2026-12-27');map[key]=d;assert.ok(d.columns.length);assert.ok(d.rows.every(r=>r.length===d.columns.length));assert.ok(d.totals.every(t=>Number.isFinite(t[1])))}
 const net=18000-ret.amount;assert.equal(map.items.rows.reduce((n,r)=>n+r[6],0),net);assert.equal(map.categories.rows.reduce((n,r)=>n+r[6],0),net);assert.equal(map.methods.rows.reduce((n,r)=>n+r[3],0),net);
 assert.equal(map.profit.rows.at(-1)[1],net-3000-1000);
 assert.equal(map.slow.rows.find(r=>r[0]==='Teh')[3],0);assert.equal(map.best.rows.length,1);assert.equal(map.debts.totals[1][1],800);assert.equal(map.loyalty.totals[1][1],1);
});
test('retur analytics respects permissions and plan',()=>{assert.equal(canRecordMenu({id:1},{},'returns',false),false);assert.equal(canRecordMenu({id:2,owner_id:1,permissions:{returns:true}},{},'returns',true),true);assert.equal(eventFor({method:'POST',routeOptions:{url:'/v1/returns'},actor:{id:1}},200).event,'sale_return')});
