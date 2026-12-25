'use client';
import {useState} from 'react';
import type {ReactNode} from 'react';
import {institutionBrand,transactionArt,type InstitutionBrand,type TransactionArtKey} from '../lib/institution-brand';
type Account={name:string;type:string};
const cells:Record<TransactionArtKey,number>={food:0,shopping:1,transfer:2,income:3,expense:4,transport:5,bill:6,health:7,entertainment:8,education:9,cash:10,wallet:11};
function ClayArt({kind}:{kind:TransactionArtKey}){
 const i=cells[kind];return <span className="finora-clay" aria-hidden="true" style={{backgroundPosition:`${(i%4)*100/3}% ${Math.floor(i/4)*50}%`}}/>;
}
function BrandImage({brand,fallback}:{brand:InstitutionBrand;fallback?:ReactNode}){
 const [failed,setFailed]=useState(false);
 if(failed)return <>{fallback}</>;
 return <span className="finora-brand-mark" title={brand.label}><img src={'/brand/institutions/'+brand.id+'.svg'} alt={brand.label} width={48} height={28} loading="lazy" decoding="async" onError={()=>setFailed(true)}/></span>;
}
export function AccountArt({account}:{account:Account}){
 const brand=institutionBrand(account);const kind=account.type.toLowerCase()==='cash'?'cash':'wallet';
 return <span className="finora-account-art">{brand?<BrandImage key={brand.id} brand={brand} fallback={<ClayArt kind={kind}/>}/>:<ClayArt kind={kind}/>}</span>;
}
export function TransactionArt({type,category,name,account}:{type:string;category:string;name:string;account?:Account}){
 const brand=institutionBrand(account),kind=transactionArt(type,category);
 const primary=!!brand&&(type==='transfer'||/^dana awal\b/i.test(name));
 return <span className={'finora-transaction-art '+type+(primary?' institution-primary':'')}>
  {primary&&brand?<BrandImage key={brand.id} brand={brand} fallback={<ClayArt kind={kind}/>}/>:<ClayArt kind={kind}/>}
  {brand&&<span className="finora-art-badge">{primary?<ClayArt kind={kind}/>:<BrandImage key={brand.id} brand={brand}/>}</span>}
 </span>;
}
