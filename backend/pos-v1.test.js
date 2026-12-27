import test from 'node:test';
import assert from 'node:assert/strict';
import {paymentDetails,earnedPoints,normalizeHold,movePoints,V1_MIGRATION,TOP_PRODUCTS_SQL,BUSY_HOURS_SQL} from './pos-v1.js';
const validParts=[{method:'Tunai',amount:20000},{method:'QRIS',amount:30000}];
test('split exact payment, no change; split is Pro',()=>{
 assert.deepEqual(paymentDetails({method:'Split',total:50000,parts:validParts,allowSplit:true}),{paid:50000,parts:validParts,change:0});
 assert.throws(()=>paymentDetails({method:'Split',total:50000,parts:validParts,allowSplit:false}),/Pro/);
 assert.throws(()=>paymentDetails({method:'Split',total:60000,parts:validParts,allowSplit:true}),/sama/);
 assert.throws(()=>paymentDetails({method:'Split',total:50000,parts:[{method:'QRIS',amount:20000},{method:'QRIS',amount:30000}],allowSplit:true}),/berbeda/);
 assert.throws(()=>paymentDetails({method:'Split',total:50000,parts:[{method:'Tunai',amount:-10},{method:'QRIS',amount:50010}],allowSplit:true}));
 assert.throws(()=>paymentDetails({method:'Split',total:50000,parts:[{method:'Tunai',amount:20000},{method:'Utang',amount:30000}],allowSplit:true}));
});
test('existing payment modes remain compatible',()=>{
 assert.deepEqual(paymentDetails({method:'Tunai',total:25000,paid:50000}),{paid:50000,parts:[],change:25000});
 assert.deepEqual(paymentDetails({method:'QRIS',total:25000}),{paid:25000,parts:[],change:0});
 assert.deepEqual(paymentDetails({method:'Utang',total:25000}),{paid:0,parts:[],change:0});
 assert.throws(()=>paymentDetails({method:'Tunai',total:25000,paid:10000}));
 assert.throws(()=>paymentDetails({method:'QRIS',total:-1}));
});
test('points calculated from final total, no automatic reward for debt',()=>{
 assert.equal(earnedPoints(57000,10000,'Tunai'),5);
 assert.equal(earnedPoints(57000,10000,'Split'),5);
 assert.equal(earnedPoints(57000,10000,'Utang'),0);
 assert.equal(earnedPoints(57000,0,'Tunai'),0);
});
test('hold normalizes permitted fields and rejects invalid input',()=>{
 const h=normalizeHold({label:' Meja 2 ',items:[{id:1,name:'Kopi',price:10000,cost:2000}],discount:0,customer:2});
 assert.deepEqual(h,{label:'Meja 2',items:[{id:'1',name:'Kopi',price:10000}],discount:0,customer:'2',holdId:null});
 assert.throws(()=>normalizeHold({label:'X',items:[]}));
 assert.throws(()=>normalizeHold({label:'X',items:[{name:'X',price:-1}]}));
 assert.throws(()=>normalizeHold({label:'X',items:[{id:'bad',name:'X',price:10}]}));
});
test('point balance update tenant scoped, cannot go negative, ledger created only on success',async()=>{
 const calls=[];let enough=true;const c={query:async(...args)=>{calls.push(args);return enough?{rowCount:1,rows:[{reward_points:'5'}]}:{rowCount:0,rows:[]}}};
 assert.equal(await movePoints(c,{owner:'10',customer:'9',delta:-3,kind:'redeem',note:'Reward'}),5);
 assert.deepEqual(calls[0][1],['10','9',-3,false]);assert.match(calls[0][0],/reward_points\+\$3>=0/);
 assert.deepEqual(calls[1][1],['10','9',-3,'redeem','Reward',null]);
 enough=false;await assert.rejects(movePoints(c,{owner:'10',customer:'9',delta:-999,kind:'redeem'}),/saldo poin/);assert.equal(calls.length,3);
});
test('additive migration and dashboard timezone/tenant filters',()=>{
 assert.match(V1_MIGRATION,/ADD COLUMN IF NOT EXISTS payment_parts/);
 assert.match(V1_MIGRATION,/CREATE TABLE IF NOT EXISTS ks_holds/);
 assert.ok(!/DROP|TRUNCATE/.test(V1_MIGRATION));
 assert.match(TOP_PRODUCTS_SQL,/s.user_id=\$1/);assert.match(TOP_PRODUCTS_SQL,/jsonb_array_elements/);assert.match(TOP_PRODUCTS_SQL,/Asia\/Jakarta/);
 assert.match(BUSY_HOURS_SQL,/user_id=\$1/);assert.match(BUSY_HOURS_SQL,/Asia\/Jakarta/);
});
