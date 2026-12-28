'use client';

import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {Check,Layers,Sparkles} from 'lucide-react';

type Theme='classic'|'liquid-glass';
const STORAGE_KEY='finora-theme-v1';
const THEME_ATTRIBUTE='data-finora-theme';
const ThemeContext=createContext<{theme:Theme;choose:(theme:Theme)=>void}>({theme:'classic',choose:()=>{}});

function applyTheme(theme:Theme){
  if(theme==='liquid-glass')document.documentElement.setAttribute(THEME_ATTRIBUTE,theme);
  else document.documentElement.removeAttribute(THEME_ATTRIBUTE);
}

export function ThemeProvider({children}:{children:ReactNode}){
  const [theme,setTheme]=useState<Theme>('classic');
  useEffect(()=>{
    const read=()=>{let value:Theme='classic';try{if(localStorage.getItem(STORAGE_KEY)==='liquid-glass')value='liquid-glass'}catch{}setTheme(value);applyTheme(value)};
    read();
    const sync=(event:StorageEvent)=>{if(event.key===STORAGE_KEY||event.key===null)read()};
    window.addEventListener('storage',sync);
    return()=>window.removeEventListener('storage',sync);
  },[]);
  const choose=(value:Theme)=>{
    setTheme(value);
    applyTheme(value);
    try{localStorage.setItem(STORAGE_KEY,value)}catch{}
  };
  return <ThemeContext.Provider value={{theme,choose}}>{children}</ThemeContext.Provider>;
}

const options=[
  {value:'classic',label:'Finora Classic',description:'Tampilan Finora yang sekarang',Icon:Layers},
  {value:'liquid-glass',label:'Liquid Glass',description:'Kaca transparan dan pantulan lembut',Icon:Sparkles}
] as const;

export function useFinoraTheme(){return useContext(ThemeContext)}

export function ThemePicker(){
  const {theme,choose}=useFinoraTheme();
  return <fieldset className="theme-picker">
    <legend>Tema aplikasi</legend>
    <div className="theme-options">
      {options.map(({value,label,description,Icon})=><label key={value} className={'theme-option '+(theme===value?'is-selected':'')}>
        <input type="radio" name="finora-theme" value={value} checked={theme===value} onChange={()=>choose(value)}/>
        <span className={'theme-preview theme-preview--'+value} aria-hidden="true">
          <span className="theme-preview-bar"><i/><i/><i/></span>
          <span className="theme-preview-balance"><i/><b/></span>
          <span className="theme-preview-cards"><i/><i/></span>
          <span className="theme-preview-dock"><i/><i/><i/></span>
        </span>
        <span className="theme-option-title"><Icon size={15}/><strong>{label}</strong>{theme===value&&<Check className="theme-selected-check" size={16} aria-hidden="true"/>}</span>
        <small>{description}</small>
      </label>)}
    </div>
    <p className="theme-picker-note">Tema berlaku di seluruh Finora dan disimpan di perangkat ini.</p>
  </fieldset>;
}
