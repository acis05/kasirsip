from pathlib import Path
base=Path(__file__).parent/'backend'
p=base/'server.js';s=p.read_text()
s="import {normalizeWhatsapp,canReadReport,V121_MIGRATION} from './registration-v121.js';\n"+s
# early migration alongside users base tables, before app starts
needle="const permissionKeys="
s=s.replace(needle,"await db.query(V121_MIGRATION);\n"+needle,1)
a=s.index("app.post('/v1/register',");b=s.index("\n",a)
s=s[:a]+'''app.post('/v1/register',async(q,r)=>{
 const {email,password,shop,whatsapp}=q.body||{};
 const wa=normalizeWhatsapp(whatsapp);
 if(!wa)return fail(r,400,'Nomor WhatsApp wajib diisi dengan format yang valid (contoh: 081234567890)');
 if(typeof email!=='string'||email.length>254||!/^\\S+@\\S+\\.\\S+$/.test(email)||!valid(password)||typeof shop!=='string'||!shop.trim()||shop.length>100)return fail(r,400,'Isi email, toko dan password minimal 10 karakter');
 try{const {rows}=await db.query('INSERT INTO ks_users(email,shop,password,whatsapp) VALUES($1,$2,$3,$4) RETURNING *',[email.trim().toLowerCase(),shop.trim(),pw(password),wa]);const result=await session(rows[0]);q.activityActor=rows[0];return result}catch(e){if(e.code==='23505')return fail(r,409,'Email sudah terdaftar');throw e}
});'''+s[b:]
s=s.replace("const {type,from,to}=q.query||{};\n // A report", "const {type,from,to}=q.query||{};\n if(!canReadReport(type,publicUser(q.user).pro))return fail(r,403,'Laporan buku utang dan loyalitas khusus Pro. Upgrade Rp99.000/tahun');\n // A report",1)
p.write_text(s)
p=base/'activity.js';s=p.read_text().replace("SELECT id,email,shop,suspended,pro_until,created_at","SELECT id,email,shop,whatsapp,suspended,pro_until,created_at",1)
s=s.replace("return {...publicUser(row),created_at:row.created_at","return {...publicUser(row),whatsapp:row.whatsapp||null,created_at:row.created_at",1)
p.write_text(s)
p=base/'public/index.html';s=p.read_text().replace('?v=120','?v=121')
s=s.replace('<label id="shoplabel" hidden>Nama toko<input id="shop" maxlength="100"></label>', '''<label id="shoplabel" hidden>Nama toko<input id="shop" maxlength="100" disabled autocomplete="organization"></label><label id="whatsappLabel" hidden>Nomor WhatsApp <span class="requiredMark">*</span><input id="whatsapp" type="tel" inputmode="tel" autocomplete="tel" maxlength="40" placeholder="Contoh: 081234567890" disabled><small class="muted">Untuk kontak dan dukungan akun oleh pengelola KasirSip.</small></label>''',1)
s=s.replace('Semua laporan tersedia untuk Free dan Pro.','Laporan buku utang dan loyalitas/reward khusus Pro. Laporan lainnya tersedia untuk Free dan Pro.')
p.write_text(s)
p=base/'public/web.js';s=p.read_text()
s=s.replace("$('shoplabel').hidden=!v;$('submit').textContent", "$('shoplabel').hidden=!v;$('shop').disabled=!v;$('shop').required=v;$('whatsappLabel').hidden=!v;$('whatsapp').disabled=!v;$('whatsapp').required=v;$('submit').textContent",1)
s=s.replace("shop:$('shop').value});token=d.token","shop:$('shop').value,...(register?{whatsapp:$('whatsapp').value}:{})});token=d.token",1)
s=s.replace("let reportType='overview',lastReport=null,reportGeneration=0;", "let reportType='overview',lastReport=null,reportGeneration=0;const proReportIds=new Set(['debts','loyalty']);function reportAvailable(id){return !proReportIds.has(id)||!!currentUser?.pro}",1)
s=s.replace("const area=$('reportChoices');area.replaceChildren();for(const group of [...new Set(reportList.map(i=>i[2]))])", "const area=$('reportChoices');area.replaceChildren();const available=reportList.filter(i=>reportAvailable(i[0]));for(const group of [...new Set(available.map(i=>i[2]))])",1)
s=s.replace("reportList.filter(i=>i[2]===group)","available.filter(i=>i[2]===group)",1)
s=s.replace("async function report(){const generation=", "async function report(){if(!reportAvailable(reportType))reportType='overview';const generation=",1)
s=s.replace("reports:'Semua laporan (termasuk HPP, utang dan poin)'","reports:'Laporan (termasuk HPP, utang dan poin untuk Pro)'",1)
p.write_text(s)
p=base/'public/admin.js';s=p.read_text()
s=s.replace("(u.email+' '+u.shop).toLowerCase().includes(term)","((u.email+' '+u.shop+' '+(u.whatsapp||'')).toLowerCase().includes(term)||(/^\\+?[0-9][0-9 ()-]*$/.test(term)&&String(u.whatsapp||'').replace(/\\D/g,'').includes(term.replace(/^0/,'62').replace(/\\D/g,''))))",1)
s=s.replace("name.append(el('h3',u.shop),el('p',u.email));", "name.append(el('h3',u.shop),el('p',u.email));const wa=el('p',u.whatsapp?'WhatsApp: '+u.whatsapp:'WhatsApp: Belum diisi (akun lama)','wa-contact');name.append(wa);",1)
p.write_text(s)
p=base/'public/admin.html';s=p.read_text().replace('/admin.js?v=120','/admin.js?v=121').replace('placeholder="Nama toko atau email"','placeholder="Nama toko, email atau WhatsApp"')
s=s.replace('</style>','.wa-contact{font-weight:650;color:#11764b}.wa-contact:empty{display:none}\n</style>',1);p.write_text(s)
p=base/'package.json';p.write_text(p.read_text().replace('"version":"1.2.0"','"version":"1.2.1"'))
