// Contact number is separate from the optional phone printed on store receipts.
// Normalize format only; this does not prove ownership of a WhatsApp account.
export function normalizeWhatsapp(value){
 if(typeof value!=='string'||value.length>40)return null;
 const raw=value.trim();
 if(!/^\+?[\d\s().-]+$/.test(raw))return null;
 let n=raw.replace(/[\s().-]/g,'');
 if(n.startsWith('08'))n='+62'+n.slice(1);
 else if(n.startsWith('628'))n='+'+n;
 if(!/^\+[1-9]\d{7,14}$/.test(n))return null;
 if(n.startsWith('+62')&&!/^\+628\d{7,11}$/.test(n))return null;
 return n;
}
export const PRO_REPORTS=new Set(['loyalty','debts']);
export function canReadReport(type,isPro){return isPro===true||!PRO_REPORTS.has(type)}
export const V121_MIGRATION=`ALTER TABLE ks_users ADD COLUMN IF NOT EXISTS whatsapp text;`;
