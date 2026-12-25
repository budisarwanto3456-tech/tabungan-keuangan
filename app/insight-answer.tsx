import React from 'react';
function inline(text:string){
 return text.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g).filter(Boolean).map((part,i)=>{
  if(part.startsWith('**')&&part.endsWith('**')||part.startsWith('__')&&part.endsWith('__'))return <strong key={i}>{part.slice(2,-2)}</strong>;
  if(part.startsWith('*')&&part.endsWith('*'))return <em key={i}>{part.slice(1,-1)}</em>;
  return <React.Fragment key={i}>{part.replace(/\*+/g,'')}</React.Fragment>;
 });
}
export default function InsightAnswer({text}:{text:string}){
 return <div className="insight-rich">{text.split(/\r?\n/).map((raw,i)=>{
  const line=raw.trim();if(!line)return null;
  const heading=line.match(/^#{1,6}\s+(.+)$/)||line.match(/^\*\*(.+?)\*\*\s*:?$/);
  if(heading)return <h4 key={i}>{inline(heading[1])}</h4>;
  const item=line.match(/^(\d+)[.)]\s+(.+)$/)||line.match(/^[-*•]\s+(.+)$/);
  if(item)return <div className="insight-list-row" key={i}><span aria-hidden="true">{item.length===3?item[1]+'.':'•'}</span><p>{inline(item.length===3?item[2]:item[1])}</p></div>;
  return <p key={i}>{inline(line)}</p>;
 })}</div>
}
