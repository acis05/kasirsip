const $=id=>document.getElementById(id);
let token='',users=[],page=1,detailRequest=0;
const PAGE_SIZE=20;
const dateTime=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const dateOnly=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',year:'numeric'});
function date(v,time=true){const d=v?new Date(v):null;return !d||Number.isNaN(d.getTime())?'Belum tercatat':(time?dateTime:dateOnly).format(d)+(time?' WIB':'')}
const stageNames={selling:'Sudah transaksi',setup:'Sudah setup data',explore:'Login / eksplorasi',unknown:'Belum terlihat penggunaan'};
const menuNames={dashboard:'Dashboard',cash:'Kasir',products:'Produk & stok',history:'Daftar transaksi',customers:'Pelanggan',stockroom:'Stok masuk',debts:'Buku utang',expenses:'Pengeluaran',reports:'Laporan',receiptSettings:'Setting struk',account:'Akun & langganan',team:'Hak akses',loyalty:'Loyalitas pelanggan',returns:'Retur penjualan',cashBalance:'Saldo kas'};
const labels={register:'Daftar akun baru',login:'Login',logout:'Keluar',sale_create:'Simpan transaksi kasir',sale_edit:'Edit transaksi kasir',sale_delete:'Hapus transaksi kasir',product_create:'Tambah produk',product_edit:'Edit produk',product_archive:'Arsipkan produk',customer_create:'Tambah pelanggan',customer_edit:'Edit pelanggan',customer_archive:'Arsipkan pelanggan',stockin_create:'Catat stok masuk',stockin_edit:'Edit stok masuk',stockin_delete:'Hapus stok masuk',expense_create:'Catat pengeluaran',expense_edit:'Edit pengeluaran',expense_delete:'Hapus pengeluaran',debt_create:'Catat utang',debt_edit:'Edit utang',debt_delete:'Hapus utang',debtpay_create:'Catat pelunasan',debtpay_edit:'Edit pelunasan',debtpay_delete:'Hapus pelunasan',profile_update:'Perbarui profil toko',receipt_update:'Simpan pengaturan struk',products_import:'Import produk',team_update:'Perbarui hak akses',password_update:'Ganti password',loyalty_settings:'Atur poin loyalitas',loyalty_adjust:'Kelola poin pelanggan',hold_save:'Simpan hold transaksi',hold_delete:'Hapus hold transaksi',sale_return:'Retur penjualan',cash_movement:'Catat mutasi kas'};
function eventLabel(event){if(!event)return 'Belum tercatat';if(event.startsWith('menu_'))return 'Buka menu '+(menuNames[event.slice(5)]||'');return labels[event]||'Aktivitas fitur'}
function el(tag,txt,cls){const n=document.createElement(tag);if(txt!=null)n.textContent=String(txt);if(cls)n.className=cls;return n}
function message(txt='',isError=false){const n=$('msg');n.textContent=txt;n.hidden=!txt;n.classList.toggle('error',isError);}
async function api(path,body){const r=await fetch('/v1/admin/'+path,{method:body===undefined?'GET':'POST',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});let d;try{d=await r.json()}catch{throw Error('Respons server tidak valid')}if(!r.ok)throw Error(d.error||'Gagal');return d}
function stats(){const active=users.filter(u=>u.events7>0).length,selling=users.filter(u=>u.stage==='selling').length,newUsers=users.filter(u=>u.registered7).length,pro=users.filter(u=>u.pro).length;
 $('stats').replaceChildren();for(const [label,value,cl] of [['Total akun',users.length,'primary'],['Pendaftar 7 hari',newUsers,''],['Aktif 7 hari',active,''],['Sudah transaksi',selling,'']]){const card=el('div',null,'stat '+cl);card.append(el('span',label),el('strong',value.toLocaleString('id-ID')));$('stats').append(card)}
 const percent=newUsers?Math.round(users.filter(u=>u.registered7&&u.stage==='selling').length/newUsers*100):0;
 $('summary-note').textContent=pro+' akun Pro • '+users.filter(u=>u.suspended).length+' suspend • '+(newUsers?percent+'% pendaftar 7 hari sudah mencatat transaksi':'Belum ada pendaftar 7 hari')+' • Aktif = login, buka menu atau aksi tercatat (bukan sekadar daftar).';
}
async function load(){const result=await api('users');if(!Array.isArray(result))throw Error('Format daftar pengguna tidak valid');users=result;stats();draw()}
function pair(parent,label,value,tag='b'){const d=el('div');d.append(el('small',label),el(tag,value));parent.append(d)}
function badge(parent,text,cl=''){parent.append(el('span',text,'badge '+cl))}
function draw(){
 const term=$('search').value.trim().toLowerCase(),stage=$('stage').value,active=$('active').value;
 const filtered=users.filter(u=>((u.email+' '+u.shop+' '+(u.whatsapp||'')).toLowerCase().includes(term)||(/^\+?[0-9][0-9 ()-]*$/.test(term)&&String(u.whatsapp||'').replace(/\D/g,'').includes(term.replace(/^0/,'62').replace(/\D/g,''))))&&(!stage||u.stage===stage)&&(!active||(active==='new'?u.registered7:active==='active'?u.events7>0:!(u.events7>0))));
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));page=Math.min(page,pages);
 $('result-count').textContent=filtered.length+' akun ditemukan';$('users').replaceChildren();
 if(!filtered.length)$('users').append(el('p','Tidak ada akun yang cocok.','empty'));
 for(const u of filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE))$('users').append(userCard(u));
 $('page-label').textContent=page+' / '+pages;$('prev').disabled=page<=1;$('next').disabled=page>=pages;
}
function userCard(u){
 const card=el('article',null,'user-card'),head=el('div',null,'user-head'),name=el('div'),badges=el('div',null,'badges');
 name.append(el('h3',u.shop),el('p',u.email));const wa=el('p',u.whatsapp?'WhatsApp: '+u.whatsapp:'WhatsApp: Belum diisi (akun lama)','wa-contact');name.append(wa);badge(badges,u.pro?'PRO sampai '+date(u.pro_until,false):'FREE',u.pro?'good':'');if(u.suspended)badge(badges,'Suspend','blocked');badge(badges,stageNames[u.stage]||stageNames.unknown,u.stage==='selling'?'good':u.stage==='setup'?'warn':'');head.append(name,badges);card.append(head);
 const usage=el('div',null,'usage');for(const [l,v] of [['Produk aktif',u.products_count],['Pelanggan aktif',u.customers_count],['Transaksi tersimpan',u.sales_count],['Aktivitas 7 hari',u.events7],['Login 30 hari',u.logins30]])pair(usage,l,Number(v||0).toLocaleString('id-ID'));card.append(usage);
 const times=el('div',null,'times');pair(times,'Tanggal & jam daftar',date(u.created_at));pair(times,'Login terakhir',date(u.last_login));pair(times,'Aktivitas terakhir',date(u.last_activity));pair(times,'Transaksi pertama',date(u.first_sale));pair(times,'Transaksi terakhir',date(u.last_sale));pair(times,'Hari aktif (7 hari)',String(u.active_days7||0)+' hari');card.append(times);
 card.append(el('p','Aktivitas terakhir: '+eventLabel(u.last_event),'last-action'));
 const actions=el('div',null,'actions');const detail=el('button','Lihat aktivitas');detail.onclick=()=>showActivity(u);actions.append(detail);
 for(const [action,label] of [['pro',u.pro?'Perpanjang 1 tahun':'Aktifkan Pro 1 tahun'],['free','Ubah Gratis'],['reset','Reset password'],[u.suspended?'unsuspend':'suspend',u.suspended?'Aktifkan akun':'Suspend']]){
  const b=el('button',label,action==='suspend'?'danger':'secondary');b.onclick=async()=>{if(!confirm(label+' untuk '+u.email+'?'))return;b.disabled=true;try{const result=await api('users/'+encodeURIComponent(u.id),{action});message(result.temporary?'Password sementara (bagikan secara pribadi, minta pengguna segera mengganti): '+result.temporary:'Perubahan berhasil');await load()}catch(e){message(e.message,true)}finally{b.disabled=false}};actions.append(b)
 }card.append(actions);return card
}
async function showActivity(u){
 const request=++detailRequest,dialog=$('activity-dialog'),timeline=$('timeline');$('dialog-user').textContent=u.shop+' · Daftar '+date(u.created_at);timeline.replaceChildren(el('p','Memuat riwayat…','empty'));if(!dialog.open)dialog.showModal();
 try{const rows=await api('users/'+encodeURIComponent(u.id)+'/activity');if(request!==detailRequest||!dialog.open)return;timeline.replaceChildren();if(!rows.length)timeline.append(el('p','Belum ada aktivitas yang tercatat sejak pembaruan.','empty'));
 for(const e of rows){const item=el('div',null,'event'),left=el('div');left.append(el('strong',eventLabel(e.event)),el('small',e.role==='operator'?'Operator':'Owner'));item.append(left,el('small',date(e.occurred_at)));timeline.append(item)}
 }catch(e){if(request===detailRequest&&dialog.open)timeline.replaceChildren(el('p',e.message,'empty'))}
}
for(const id of ['search','stage','active'])$(id).addEventListener(id==='search'?'input':'change',()=>{page=1;draw()});
$('prev').onclick=()=>{page--;draw()};$('next').onclick=()=>{page++;draw()};
$('auth').onsubmit=async e=>{e.preventDefault();token=$('token').value;$('login-submit').disabled=true;message();try{await load();$('token').value='';$('login-card').hidden=true;$('panel').hidden=false}catch(e){token='';message(e.message,true)}finally{$('login-submit').disabled=false}};
$('refresh').onclick=async()=>{$('refresh').disabled=true;try{await load();message('Data diperbarui')}catch(e){message(e.message,true)}finally{$('refresh').disabled=false}};
$('close-dialog').onclick=()=>$('activity-dialog').close();$('activity-dialog').addEventListener('close',()=>{detailRequest++;$('timeline').replaceChildren()});
$('exit').onclick=()=>{token='';users=[];location.reload()};
