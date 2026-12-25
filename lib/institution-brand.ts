export const bankBrands=[
 ['blu','blu',/\bblu\b|\bbca\s+digital\b/],
 ['bca','BCA',/\bbca\b|\bmybca\b|\bbank central asia\b/],
 ['bri','BRI',/\bbri\b|\bbrimo\b|\bbank rakyat indonesia\b/],
 ['bni','BNI',/\bbni\b|\bbank negara indonesia\b|\bwondr\b/],
 ['mandiri','Mandiri',/\bmandiri\b|\blivin\b/],
 ['jago','Bank Jago',/\bjago\b/],
 ['seabank','SeaBank',/\bsea\s*bank\b/],
 ['bsi','BSI',/\bbsi\b|\bbank syariah indonesia\b|\bbyond\b/],
 ['cimb','CIMB Niaga',/\bcimb\b/],
 ['permata','PermataBank',/\bpermata(?:bank)?\b/],
 ['danamon','Danamon',/\bdanamon\b/],
 ['btn','BTN',/\bbtn\b|\bbale\b/],
 ['superbank','Superbank',/\bsuper\s*bank\b/],
 ['smbc','SMBC',/\bsmbc\b/],
 ['mega','Bank Mega',/\bbank mega\b|^mega(?:\s|$)/],
 ['ocbc','OCBC',/\bocbc\b/],
] as const;
export const walletBrands=[
 ['gopay','GoPay',/\bgo\s*pay\b/],
 ['dana','DANA',/\bdana\b/],
 ['ovo','OVO',/\bovo\b/],
 ['shopeepay','ShopeePay',/\bshopee\s*pay\b|\bshopee\b/],
 ['linkaja','LinkAja',/\blink\s*aja\b/],
] as const;
export type InstitutionBrand={id:string;label:string};
export function institutionBrand(account?:{name:string;type:string}):InstitutionBrand|undefined{
 if(!account)return;
 const type=account.type.toLowerCase().replace(/[^a-z]/g,'');
 const name=account.name.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const catalog=type==='bank'?bankBrands:type==='ewallet'?walletBrands:undefined;
 if(!catalog)return;
 const matches=catalog.filter(([, ,pattern])=>pattern.test(name));
 // blu is BCA Digital, not BCA; the account is not inferred from transaction notes.
 const exact=matches.some(([id])=>id==='blu')&&/\bbca\s+digital\b/.test(name)?matches.filter(([id])=>id!=='bca'):matches;
 if(exact.length!==1)return;
 const [id,label]=exact[0];return {id,label};
}
export type TransactionArtKey='food'|'shopping'|'transfer'|'income'|'expense'|'transport'|'bill'|'health'|'entertainment'|'education'|'cash'|'wallet';
export function transactionArt(type:string,category:string):TransactionArtKey{
 if(type==='transfer')return 'transfer';if(type==='income')return 'income';
 const c=category.toLowerCase();
 if(c.includes('makanan')||c.includes('minuman'))return 'food';
 if(c.includes('belanja'))return 'shopping';
 if(c.includes('transport'))return 'transport';
 if(c.includes('tagihan'))return 'bill';
 if(c.includes('kesehatan'))return 'health';
 if(c.includes('hiburan'))return 'entertainment';
 if(c.includes('pendidikan'))return 'education';
 return type==='expense'?'expense':'wallet';
}
