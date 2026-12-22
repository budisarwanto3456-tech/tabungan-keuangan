export const goalIcons=[
 ['emergency','Dana darurat'],['house','Rumah'],['car','Kendaraan'],['vacation','Liburan'],['education','Pendidikan'],['wedding','Pernikahan'],['gadget','Gadget'],['health','Kesehatan'],['travel','Perjalanan'],['business','Usaha'],['retirement','Pensiun'],['gift','Hadiah']
] as const;
const legacy:Record<string,string>={'🛡️':'emergency','🚗':'car','🏝️':'vacation','🏠':'house','🎓':'education','💍':'wedding','📱':'gadget','🏥':'health','✈️':'travel','💼':'business','🎁':'gift','🎯':'emergency'};
export function goalKey(value?:string){return goalIcons.some(([id])=>id===value)?value!:legacy[value||'']||'emergency'}
export function GoalArt({value}:{value?:string}){const key=goalKey(value);return <img className="goal-art" src={'/brand/goals/'+key+'.webp'} alt="" loading="lazy" width={48} height={48}/>}
export function GoalPicker({value,onChange}:{value?:string;onChange:(v:string)=>void}){return <fieldset className="goal-picker"><legend>Pilih ikon target</legend><div>{goalIcons.map(([id,label])=><button type="button" key={id} onClick={()=>onChange(id)} aria-pressed={goalKey(value)===id} className={goalKey(value)===id?'selected':''}><GoalArt value={id}/><span>{label}</span></button>)}</div></fieldset>}
