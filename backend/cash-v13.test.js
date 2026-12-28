import test from 'node:test';
import assert from 'node:assert/strict';
import {cashPortion,cashRefund,manualMovement,manualCashMove,cashReport,cashMove,V13_MIGRATION} from './cash-v13.js';
import {canRecordMenu,eventFor} from './activity.js';
import {canReadReport} from './registration-v121.js';
test('cash drawer records net tender, not received cash or QRIS / transfer',()=>{
 assert.equal(cashPortion('Tunai',17000),17000);
 assert.equal(cashPortion('QRIS',50000),0);
 assert.equal(cashPortion('Utang',50000),0);
 assert.equal(cashPortion('Transfer',50000),0);
 const parts=[{method:'Tunai',amount:10000},{method:'QRIS',amount:15000}];
 assert.equal(cashPortion('Split',25000,parts),10000);
 assert.equal(cashRefund(parts),10000);
 assert.equal(cashPortion('Tunai',3000)-cashPortion('Split',25000,parts),-7000);
});
const key='1234567890abcdef';
test('manual cash validates amounts, withdrawal reason and direction',()=>{
 assert.equal(manualMovement({kind:'opening',amount:100000,note:'Modal',requestKey:key}).delta,100000);
 assert.equal(manualMovement({kind:'withdraw',amount:5000,note:'Setor',requestKey:key}).delta,-5000);
 assert.throws(()=>manualMovement({kind:'withdraw',amount:5000,note:' ',requestKey:key}));
 assert.throws(()=>manualMovement({kind:'opening',amount:0,note:'',requestKey:key}));
 assert.throws(()=>manualMovement({kind:'deposit',amount:1.5,note:'',requestKey:key}));
 assert.throws(()=>manualMovement({kind:'sale',amount:1,note:'',requestKey:key}));
});
test('manual withdrawal cannot exceed balance; duplicate request only applied once',async()=>{
 const moves=[];const c={query:async(sql,args)=>{
  assert.equal(args[0],'7');
  if(sql.startsWith('SELECT kind,delta,note')){const row=moves.find(x=>x.request_key===args[1]);return {rowCount:row?1:0,rows:row?[row]:[]}}
  if(sql.includes('sum(delta)'))return {rows:[{balance:moves.reduce((n,x)=>n+x.delta,0)}]};
  if(sql.startsWith('INSERT')){moves.push({kind:args[2],delta:args[3],note:args[4],request_key:args[6]});return {rowCount:1}}
  throw Error(sql);
 }};
 const body={kind:'opening',amount:100000,note:'Awal',requestKey:key};
 await manualCashMove(c,'7','8',body);await manualCashMove(c,'7','8',body);
 assert.equal(moves.length,1);
 await assert.rejects(()=>manualCashMove(c,'7','8',{kind:'withdraw',amount:100001,note:'Tarik',requestKey:key+'1'}),/Saldo kas/);
 await manualCashMove(c,'7','8',{kind:'withdraw',amount:20000,note:'Tarik',requestKey:key+'2'});
 await cashMove(c,{owner:'7',actor:'8',kind:'sale_return',delta:-2000,saleRef:'1'});
 assert.equal(moves.reduce((n,x)=>n+x.delta,0),78000);
 await assert.rejects(()=>manualCashMove(c,'7','8',{...body,amount:123}),/sudah digunakan/);
});
test('period opening, incoming/outgoing and chronological closing balance reconcile',async()=>{
 const rows=[{created_at:'2026-12-28',kind:'sale',delta:20000,sale_ref:'1'},{created_at:'2026-12-28',kind:'withdraw',delta:-7000,note:'Setor'},{created_at:'2026-12-28',kind:'sale_return',delta:-4000,sale_ref:'1'}];
 const c={query:async(sql,args)=>{assert.equal(args[0],'7');if(sql.includes('sum(delta)'))return {rows:[{balance:10000}]};return {rows}}};
 const d=await cashReport(c,'7','2026-12-28','2026-12-28');
 assert.deepEqual(d.rows.map(r=>r[6]),[30000,23000,19000]);
 assert.deepEqual(d.totals.map(r=>r[1]),[10000,20000,11000,19000]);
 assert.equal(d.rows[2][1],'Retur tunai');
});
test('cash and return menus remain available Free, operator explicitly permitted',()=>{
 for(const menu of ['cashBalance','returns']){assert.equal(canRecordMenu({id:1},{},menu,false),true);assert.equal(canRecordMenu({id:2,owner_id:1,permissions:{}},{},menu,true),false);assert.equal(canRecordMenu({id:2,owner_id:1,permissions:{[menu]:true}},{},menu,true),true)}
 assert.equal(canReadReport('cashmutations',false),true);
 assert.equal(eventFor({method:'POST',routeOptions:{url:'/v1/cash-balance'},actor:{id:1}},200).event,'cash_movement');
 assert.match(V13_MIGRATION,/cash_drawer_recorded boolean NOT NULL DEFAULT false/);
 assert.match(V13_MIGRATION,/UNIQUE\(user_id,request_key\)/);
});
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('mobile Back closes overlay, leaves cart, walks navigation, and stops at root',()=>{
 const source=readFileSync(new URL('./public/web.js',import.meta.url),'utf8');
 const back=source.slice(source.lastIndexOf('window.kasirsipBack=function(){'));
 let openDialog=true,menu=true,cart=true,dest=null;
 const nodes={sidebar:{classList:{contains:()=>menu}},app:{hidden:false},cash:{classList:{contains:()=>cart}}};
 const context={window:{},document:{querySelectorAll:()=>openDialog?[{close:()=>{openDialog=false}}]:[]},$:id=>nodes[id],closeMenu:()=>{menu=false},register:false,activePage:'cash',pageTrail:['dashboard'],matchMedia:()=>({matches:true}),mobileCart:()=>{cart=false},canTab:()=>true,run:fn=>fn,tab:id=>{dest=id;context.activePage=id}};
 vm.createContext(context);vm.runInContext(back,context);
 const go=()=>context.window.kasirsipBack();
 assert.equal(go(),true);assert.equal(openDialog,false);
 assert.equal(go(),true);assert.equal(menu,false);
 assert.equal(go(),true);assert.equal(cart,false);
 assert.equal(go(),true);assert.equal(dest,'dashboard');
 assert.equal(go(),false);
});
