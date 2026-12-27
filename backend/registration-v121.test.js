import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWhatsapp,canReadReport,V121_MIGRATION} from './registration-v121.js';
import {adminAccount,ADMIN_USERS_SQL} from './activity.js';
import {REPORT_KEYS} from './reports-v12.js';
test('WhatsApp mandatory, recognizes local and international formats',()=>{
 for(const n of ['0812 3456 7890','6281234567890','+62 812-3456-7890','(0812) 3456 7890'])assert.equal(normalizeWhatsapp(n),'+6281234567890');
 assert.equal(normalizeWhatsapp('+1 415 555 2671'),'+14155552671');
 for(const n of [undefined,null,'',' ','0812','81234567890','+62215551234','abc','081234567890ext3','++6281234567890',1234,'0'.repeat(100)])assert.equal(normalizeWhatsapp(n),null);
});
test('only exactly two report types are Pro-only; other 9 and overview available on both plans',()=>{
 assert.equal(REPORT_KEYS.length,12);
 for(const key of REPORT_KEYS){assert.equal(canReadReport(key,false),!['debts','loyalty'].includes(key),key);assert.equal(canReadReport(key,true),true,key)}
});
test('admin contact is read from account, preexisting account remains nullable',()=>{
 assert.match(ADMIN_USERS_SQL,/SELECT id,email,shop,whatsapp/);
 const publicUser=u=>({id:u.id});
 assert.equal(adminAccount({id:'1',whatsapp:'+6281234567890'},publicUser).whatsapp,'+6281234567890');
 assert.equal(adminAccount({id:'2'},publicUser).whatsapp,null);
 assert.match(V121_MIGRATION,/ADD COLUMN IF NOT EXISTS whatsapp text/);
 assert.doesNotMatch(V121_MIGRATION,/NOT NULL/);
});
