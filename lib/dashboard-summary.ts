// One pass per statement period. Transfers are intentionally excluded from cash flow.
export type SummaryTransaction={type:'income'|'expense'|'transfer';date:string;category:string;amount:number};
export function summarizeMonth(rows:readonly SummaryTransaction[],month:string,asOf?:string){
 let income=0,expense=0;
 const amounts=new Map<string,number>();
 const bars=Array.from({length:6},()=>({inc:0,out:0}));
 for(const t of rows){
  if(!t.date.startsWith(month)||t.type==='transfer'||(asOf&&t.date>asOf))continue;
  const day=Number(t.date.slice(-2));
  const bucket=bars[Math.min(5,Math.max(0,Math.floor((day-1)/5)))];
  if(t.type==='income'){income+=t.amount;if(bucket)bucket.inc+=t.amount}
  else if(t.type==='expense'){expense+=t.amount;amounts.set(t.category,(amounts.get(t.category)||0)+t.amount);if(bucket)bucket.out+=t.amount}
 }
 return {income,expense,amounts,bars};
}
export const TRANSACTION_PAGE_SIZE=30;
export function pageOf<T>(rows:readonly T[],requested:number,size=TRANSACTION_PAGE_SIZE){
 const pages=Math.max(1,Math.ceil(rows.length/size));
 const page=Math.min(pages-1,Math.max(0,Math.floor(requested)));
 return {page,pages,rows:rows.slice(page*size,(page+1)*size),start:rows.length?page*size+1:0,end:Math.min((page+1)*size,rows.length),total:rows.length};
}

