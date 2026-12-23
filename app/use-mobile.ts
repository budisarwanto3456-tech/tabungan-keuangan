'use client';
import {useSyncExternalStore} from 'react';
const query='(max-width: 760px)';
const subscribe=(callback:()=>void)=>{const m=window.matchMedia(query);m.addEventListener('change',callback);return()=>m.removeEventListener('change',callback)};
const get=()=>window.matchMedia(query).matches;
const server=()=>false;
export function useMobile(){return useSyncExternalStore(subscribe,get,server)}
