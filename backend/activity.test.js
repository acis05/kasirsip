import test from 'node:test';
import assert from 'node:assert/strict';
import {eventFor,canRecordMenu,recordActivity,adminAccount,initActivity,pruneActivity,ADMIN_USERS_SQL,ADMIN_ACTIVITY_SQL} from './activity.js';
const owner={id:'10',owner_id:null,permissions:{}};
const operator={id:'11',owner_id:'10',permissions:{history:true}};
const q=(url,actor=owner,body={})=>({method:'POST',routeOptions:{url},actor,body});
test('successful auth only; no rejected, unauthenticated, admin or background reads',()=>{
 assert.equal(eventFor({...q('/v1/login'),activityActor:owner},200).event,'login');
 assert.equal(eventFor({...q('/v1/register'),activityActor:owner},201).event,'register');
 assert.equal(eventFor(q('/v1/login'),401),null);
 assert.equal(eventFor(q('/v1/register'),200),null);
 assert.equal(eventFor(q('/v1/sales'),400),null);
 assert.equal(eventFor(q('/v1/sales',null),200),null);
 assert.equal(eventFor(q('/v1/admin/users/10'),200),null);
 assert.equal(eventFor({...q('/v1/products'),method:'GET'},200),null);
});
test('business writes classify create/edit/delete',()=>{
 const cases=[['/v1/sales',{},'sale_create'],['/v1/products',{id:'1'},'product_edit'],['/v1/products',{},'product_create'],['/v1/customers/edit',{},'customer_edit'],['/v1/stockin',{},'stockin_create'],['/v1/debts',{},'debt_create'],['/v1/sales/:id/correct',{action:'delete'},'sale_delete'],['/v1/expenses/:id/correct',{action:'edit'},'expense_edit']];
 for(const [path,body,expected] of cases)assert.equal(eventFor(q(path,owner,body),200).event,expected);
 assert.equal(eventFor(q('/v1/sales/:id/correct',owner,{action:'other'}),200),null);
});
test('explicit menu events are allowlisted and permissions enforced',()=>{
 assert.ok(canRecordMenu(owner,owner,'cash',false));
 assert.ok(!canRecordMenu(owner,owner,'expenses',false));
 assert.ok(!canRecordMenu(owner,owner,'constructor',true));
 assert.ok(canRecordMenu(operator,owner,'cash',true));
 assert.ok(canRecordMenu(operator,owner,'history',true));
 assert.ok(!canRecordMenu(operator,owner,'account',true));
 assert.ok(!canRecordMenu(operator,owner,'products',true));
 assert.equal(eventFor(q('/v1/activity'),200),null);
 assert.deepEqual(eventFor({...q('/v1/activity',operator),activityMenu:'cash'},200),{actor:operator,event:'menu_cash',dedupe:true});
});
test('write event parameters only, account attribution and dedupe',async()=>{
 const calls=[];const db={query:async(...args)=>calls.push(args)};
 await recordActivity(db,{actor:operator,event:'sale_create',dedupe:false});
 await recordActivity(db,{actor:owner,event:'menu_cash',dedupe:true});
 await recordActivity(db,null);
 assert.equal(calls.length,2);
 assert.deepEqual(calls[0][1],['10','11','sale_create',false]);
 assert.deepEqual(calls[1][1],['10','10','menu_cash',true]);
 assert.match(calls[0][0],/ON CONFLICT DO NOTHING/);
 assert.match(calls[0][0],/\/300/);
});
test('existing counts and recorded progress drive stages without personal content',()=>{
 const safe=u=>({id:u.id,email:u.email,shop:u.shop});
 assert.equal(adminAccount({id:'10'},safe).stage,'unknown');
 assert.equal(adminAccount({usage_events:'1'},safe).stage,'explore');
 assert.equal(adminAccount({products_count:'2'},safe).stage,'setup');
 assert.equal(adminAccount({recorded_setup:'1'},safe).stage,'setup');
 assert.equal(adminAccount({sales_count:'1'},safe).stage,'selling');
 assert.equal(adminAccount({recorded_sales:'1'},safe).stage,'selling');
 const a=adminAccount({password:'secret',events7:'5',registered7:true},safe);
 assert.equal(a.events7,5);assert.equal(a.registered7,true);assert.ok(!('password' in a));
});
test('additive migration, bounded history and retention',async()=>{
 const sql=[];const db={query:async s=>sql.push(s)};
 await initActivity(db);await pruneActivity(db);
 assert.match(sql[0],/CREATE TABLE IF NOT EXISTS ks_activity/);
 assert.ok(!/DROP|TRUNCATE/i.test(sql[0]));
 assert.match(sql[1],/interval '90 days'/);
 assert.match(ADMIN_USERS_SQL,/LIMIT 1000/);
 assert.match(ADMIN_ACTIVITY_SQL,/WHERE owner_id=\$1/);
 assert.match(ADMIN_ACTIVITY_SQL,/LIMIT 100/);
});
