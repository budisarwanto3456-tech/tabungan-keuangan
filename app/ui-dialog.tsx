'use client';
import {useEffect,useRef,type ReactNode} from 'react';

/** Native dialog makes the rest of the app inert, traps keyboard focus and
 * exposes the dialog to assistive technology. No dismiss on outside tap. */
export default function UiDialog({children,titleId,onClose,busy=false,className=''}:{
 children:ReactNode;titleId:string;onClose:()=>void;busy?:boolean;className?:string;
}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const dialog=ref.current;if(!dialog)return;
  const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const previous=document.body.style.overflow;
  dialog.showModal();
  document.body.style.overflow='hidden';
  return()=>{
   if(dialog.open)dialog.close();
   document.body.style.overflow=previous;
   if(trigger?.isConnected)trigger.focus({preventScroll:true});
  };
 },[]);
 return <dialog ref={ref} className={'modal finora-dialog '+className} aria-labelledby={titleId} onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>{children}</dialog>;
}
