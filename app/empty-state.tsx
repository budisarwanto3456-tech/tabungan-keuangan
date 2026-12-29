'use client';
import {FeatureIcon,type FeatureIconName} from './feature-icons';
import {Bell,Search} from 'lucide-react';
type Props={icon:FeatureIconName|'bell'|'search';title:string;description:string;action?:{label:string;run:()=>void};compact?:boolean};
export default function EmptyState({icon,title,description,action,compact=false}:Props){
 return <div className={'finora-empty '+(compact?'finora-empty-compact':'')}>
  <span className="finora-empty-art" aria-hidden="true">{icon==='bell'?<Bell size={38}/>:icon==='search'?<Search size={38}/>:<FeatureIcon name={icon}/>}</span>
  <h3>{title}</h3><p>{description}</p>
  {action&&<button type="button" className="btn primary" onClick={action.run}>{action.label}</button>}
 </div>
}
