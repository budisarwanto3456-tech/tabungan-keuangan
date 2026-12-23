'use client';

import {useEffect, useId, useRef, useState} from 'react';

export type FeatureIconName =
  | 'budget' | 'debt' | 'assets' | 'calendar' | 'report' | 'calculator'
  | 'insight' | 'wishlist' | 'savings' | 'income' | 'expense' | 'transfer'
  | 'scan' | 'wallet';

type FeatureShortcutProps = {
  icon: FeatureIconName;
  label: string;
  onSelect: () => void;
  desktopOnly?: boolean;
};

export function FeatureShortcut({icon, label, onSelect, desktopOnly}: FeatureShortcutProps) {
  const [activating, setActivating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  function select() {
    if (timer.current !== null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onSelect();
      return;
    }
    // Give the release motion time to finish before changing the view.
    setActivating(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setActivating(false);
      onSelect();
    }, 240);
  }

  return (
    <button
      type="button"
      className={['feature-shortcut', desktopOnly && 'desktop-feature', activating && 'feature-triggered'].filter(Boolean).join(' ')}
      onClick={select}
    >
      <span className="feature-art"><FeatureIcon name={icon}/></span>
      <span className="feature-label">{label}</span>
    </button>
  );
}

export function FeatureIcon({name}: {name: FeatureIconName}) {
  // Per-instance IDs keep gradients isolated even with several icon grids.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const paint = (key: string) => 'url(#feature-' + id + '-' + key + ')';
  const lime = paint('lime'), green = paint('green'), dark = paint('dark'),
    cream = paint('cream'), gold = paint('gold'), goldFace = paint('goldFace');
  const edge = 'var(--feature-edge)', ink = 'var(--feature-ink)';
  const round = {strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
  const highlight = 'var(--feature-highlight)';
  const coin = (cx: number, cy: number, r = 10) => <g>
    <circle cx={cx} cy={cy+1.7} r={r} fill={gold} stroke="#a96b00" strokeWidth=".8"/>
    <circle cx={cx} cy={cy} r={r} fill={goldFace} stroke="#ffdc58" strokeWidth="1"/>
    <circle cx={cx} cy={cy} r={r*.75} fill="none" stroke="#b57900" strokeWidth=".8"/>
    <path d={'M'+(cx-r*.45)+' '+(cy-r*.63)+'q'+(r*.45)+' '+(-r*.26)+' '+(r*.9)+' 0'} fill="none" stroke="#fff0a0" strokeWidth="1.1" strokeLinecap="round"/>
  </g>;
  const stack = (x: number, y: number, w = 18, count = 3) => <g>
    {Array.from({length: count}, (_, i) => {
      const yy = y-i*4.5;
      return <g key={i}>
        <path d={'M'+x+' '+yy+'v4c0 5 '+w+' 5 '+w+' 0v-4Z'} fill={gold} stroke="#c17e00" strokeWidth=".55"/>
        <ellipse cx={x+w/2} cy={yy} rx={w/2} ry="3.4" fill={goldFace} stroke="#ffd955" strokeWidth=".8"/>
        <ellipse cx={x+w/2} cy={yy} rx={w*.35} ry="2" fill="none" stroke="#d18d06" strokeWidth=".65"/>
      </g>;
    })}
  </g>;
  const arrow = (direction: 'left' | 'right', color: string) => direction === 'right'
    ? <path d="M7 7h25V2a2.4 2.4 0 0 1 4-1.8l13 11.5a3.1 3.1 0 0 1 0 4.6L36 27.8a2.4 2.4 0 0 1-4-1.8v-5H7A5 5 0 0 1 2 16v-4a5 5 0 0 1 5-5Z" fill={color} stroke={edge} strokeWidth=".7" {...round}/>
    : <path d="M19 7h25a5 5 0 0 1 5 5v4a5 5 0 0 1-5 5H19v5a2.4 2.4 0 0 1-4 1.8L2 16.3a3.1 3.1 0 0 1 0-4.6L15 .2a2.4 2.4 0 0 1 4 1.8Z" fill={color} stroke={edge} strokeWidth=".7" {...round}/>;

  let art;
  switch (name) {
    case 'budget':
      art = <>
        <path d="M30 8A24 24 0 1 0 54 32H30Z" fill={green} stroke={edge} strokeWidth=".8" {...round}/>
        <path d="M11 29a19 19 0 0 1 15-17" fill="none" stroke={highlight} strokeWidth="1.6" strokeLinecap="round" opacity=".75"/>
        <g className="feature-part feature-wedge"><path d="M35 4c13 1 24 12 25 25H35Z" fill={lime} stroke={edge} strokeWidth=".75" {...round}/><path d="M39 8c8 2 15 9 17 17" fill="none" stroke={highlight} strokeWidth="1.5" strokeLinecap="round" opacity=".75"/></g>
      </>;
      break;
    case 'debt':
      art = <>
        <g transform="translate(16 5) scale(.86)"><g className="feature-part feature-arrow-right">{arrow('right',green)}</g></g>
        <g transform="translate(3 31) scale(.76)"><g className="feature-part feature-arrow-left">{arrow('left',lime)}</g></g>
        <g className="feature-coin-stack">{stack(40,52,20,3)}</g>
      </>;
      break;
    case 'assets':
      art = <>
        <path d="M18 24 36 10 54 24v29H18Z" fill={cream} stroke={edge} strokeWidth=".8" {...round}/>
        <rect x="47" y="8" width="8" height="18" rx="2.4" fill={green}/>
        <path d="M11 26 34 7q2-2 4 0l23 19a4 4 0 0 1-5 6L36 15 16 32a4 4 0 0 1-5-6Z" fill={green} stroke={edge} strokeWidth=".65" {...round}/>
        <path d="M15 25 35.5 8.5 54 23" fill="none" stroke={highlight} strokeWidth="1.6" {...round}/>
        {[0,1,2,3].map(i=><rect key={i} x={29+(i%2)*7} y={26+Math.floor(i/2)*7} width="5.6" height="5.6" rx="1.2" fill={green}/>)}
        <g className="feature-part feature-asset-car"><path d="M4 48q1-4 6-5l5-9q2-3 6-3h7q3 0 6 4l7 8q6 1 6 7v3H3v-2q0-2 1-3Z" fill={lime} stroke={edge} strokeWidth=".7" {...round}/><path d="M17 35h9q3 0 5 3l3 5H12l4-7Z" fill={cream} stroke={edge} strokeWidth=".55"/><path d="M24 35v8" stroke={edge} strokeWidth=".8"/><circle cx="12" cy="53" r="5.3" fill={dark}/><circle cx="12" cy="53" r="2.6" fill={cream}/><circle cx="38" cy="53" r="5.3" fill={dark}/><circle cx="38" cy="53" r="2.6" fill={cream}/></g>
        <g>{stack(47,53,15,3)}{stack(41,56,15,2)}</g>
      </>;
      break;
    case 'calendar':
      art = <>
        <rect x="7" y="12" width="50" height="45" rx="9" fill={cream} stroke={edge} strokeWidth=".9"/>
        <path d="M7 21a9 9 0 0 1 9-9h32a9 9 0 0 1 9 9v8H7Z" fill={green} stroke={edge} strokeWidth=".65"/>
        <path d="M11 21a6 6 0 0 1 6-5h30" fill="none" stroke={highlight} strokeWidth="1.5" {...round}/>
        <path d="M19 7v11M45 7v11" stroke={lime} strokeWidth="6.5" strokeLinecap="round"/>
        {Array.from({length: 12},(_,i)=><rect key={i} className={i===7?'feature-part feature-date':undefined} x={14+i%4*9.5} y={33+Math.floor(i/4)*6.8} width="6.4" height="5.1" rx="1.8" fill={i===7?lime:'var(--feature-muted)'} stroke={i===7?edge:'none'} strokeWidth=".55"/>)}
      </>;
      break;
    case 'report':
      art = <>
        <g className="feature-part feature-bar-one"><rect x="6" y="43" width="10" height="15" rx="3" fill={lime} stroke={edge} strokeWidth=".6"/></g>
        <g className="feature-part feature-bar-two"><rect x="20" y="37" width="10" height="21" rx="3" fill={lime} stroke={edge} strokeWidth=".6"/></g>
        <g className="feature-part feature-bar-three"><rect x="34" y="29" width="10" height="29" rx="3" fill={green} stroke={edge} strokeWidth=".6"/></g>
        <g className="feature-part feature-bar-four"><rect x="48" y="22" width="10" height="36" rx="3" fill={green} stroke={edge} strokeWidth=".6"/></g>
        <g className="feature-part feature-trend"><path d="M8 34q9-13 19-11t24-14" fill="none" stroke={lime} strokeWidth="6" strokeLinecap="round"/><path d="m45 8 12-3-2 12" fill="none" stroke={lime} strokeWidth="6" {...round}/><path d="M8 32q10-13 19-11t20-10" fill="none" stroke={highlight} strokeWidth="1.2" strokeLinecap="round" opacity=".75"/></g>
      </>;
      break;
    case 'calculator':
      art = <>
        <rect x="8" y="5" width="43" height="53" rx="9" fill={green} stroke={edge} strokeWidth=".9"/>
        <path d="M12 17q0-8 8-8h20" fill="none" stroke={highlight} strokeWidth="1.4" {...round}/>
        <rect x="14" y="12" width="31" height="12" rx="3" fill={cream} stroke={edge} strokeWidth=".8"/>
        {Array.from({length: 9},(_,i)=><rect key={i} className={i===4?'feature-part feature-key':undefined} x={14+i%3*10.8} y={29+Math.floor(i/3)*8.7} width="8.2" height="6.3" rx="2.3" fill={cream} stroke={edge} strokeWidth=".5"/>)}
        <g className="feature-part feature-calculator-chart"><rect x="35" y="33" width="25" height="26" rx="6" fill={lime} stroke={edge} strokeWidth=".7"/><rect x="40" y="46" width="3.8" height="9" rx="1.3" fill={green}/><rect x="46" y="42" width="3.8" height="13" rx="1.3" fill={green}/><rect x="52" y="38" width="3.8" height="17" rx="1.3" fill={dark}/></g>
      </>;
      break;
    case 'insight':
      art = <>
        <g className="feature-part feature-rays" stroke={lime} strokeWidth="4.1" strokeLinecap="round">
          <path d="M30 3v6M12 9l5 5M4 25l7 2M48 9l-5 5" fill="none"/>
        </g>
        <path d="M30 13a18 18 0 0 1 13 30q-4 4-5 9H22q-1-5-5-9a18 18 0 0 1 13-30Z" fill={lime} stroke={edge} strokeWidth=".7"/>
        <path d="M18 27a13 13 0 0 1 10-10" fill="none" stroke={highlight} strokeWidth="2.1" strokeLinecap="round"/>
        <path d="m27 48-3-15q-3-5-5-2-1 3 6 3h10q7 0 6-3-3-3-6 2l-3 15" fill="none" stroke={cream} strokeWidth="1.8" {...round}/>
        <rect x="21" y="48" width="18" height="6" rx="3" fill={green}/><rect x="23" y="53" width="14" height="5" rx="2.5" fill={dark}/><path d="M27 58h6" stroke={dark} strokeWidth="3" strokeLinecap="round"/>
        <path className="feature-part feature-spark" d="M54 25q1 7 8 8-7 1-8 8-1-7-8-8 7-1 8-8Z" fill={lime} stroke={edge} strokeWidth=".6" {...round}/>
      </>;
      break;
    case 'wishlist':
      art = <>
        <path d="M13 20h38q5 0 6 6l3 28q.5 5-5 5H9q-5 0-5-5l3-28q1-6 6-6Z" fill={green} stroke={edge} strokeWidth=".75"/>
        <path d="M15 23h34q4 0 5 6l3 23q.4 4-4 4H11q-4 0-4-4l3-23q1-6 5-6Z" fill={cream} stroke={edge} strokeWidth=".55"/>
        <path d="M21 26v-9a11 11 0 0 1 22 0v9" fill="none" stroke={dark} strokeWidth="5.8" strokeLinecap="round"/>
        <path d="M22 15a10 10 0 0 1 17-5" fill="none" stroke={highlight} strokeOpacity=".65" strokeWidth="1.5" strokeLinecap="round"/>
        <path className="feature-part feature-heart" d="M32 49c-3-2-14-9-14-15a7.3 7.3 0 0 1 14-3 7.3 7.3 0 0 1 14 3c0 6-11 13-14 15Z" fill={lime} stroke={edge} strokeWidth=".65" {...round}/>
      </>;
      break;
    case 'savings':
      art = <>
        <path d="M15 24q-4-10 5-9l10 6" fill={green} stroke={edge} strokeWidth=".7" {...round}/>
        <path d="M53 30q7-3 7 3 0 4-4 4" stroke={green} strokeWidth="3.1" fill="none" strokeLinecap="round"/>
        <path d="M11 31a24 22 0 0 1 42-3q7 7 3 19-2 6-7 8v4H40l-1-5H26l-1 5h-9v-7Q9 48 8 43H4q-3 0-3-3v-7q0-3 3-3Z" fill={lime} stroke={edge} strokeWidth=".8" {...round}/>
        <path d="M14 28q10-10 25-6" fill="none" stroke={highlight} strokeWidth="1.7" strokeLinecap="round" opacity=".8"/>
        <circle cx="15" cy="34" r="2.25" fill={ink}/>
        <path d="M30 23h13" stroke={dark} strokeWidth="3" strokeLinecap="round"/>
        <g className="feature-part feature-saving-coin">{coin(36,13,11)}<text x="36" y="17" textAnchor="middle" fontSize="9" fontWeight="800" fill="#9b5900" fontFamily="Arial, sans-serif">Rp</text></g>
        <path d="m53 9 2-4m3 9 4-2" stroke={lime} strokeWidth="2.9" strokeLinecap="round"/>
      </>;
      break;
    case 'income':
    case 'expense':
      art = <>
        <rect x="8" y="23" width="48" height="34" rx="8" fill={green} stroke={edge} strokeWidth=".8"/>
        <path d="M12 29h40" stroke={highlight} strokeWidth="1.5" strokeLinecap="round"/>
        <rect x="37" y="34" width="20" height="13" rx="4" fill={cream} stroke={edge} strokeWidth=".8"/><circle cx="43" cy="40.5" r="2" fill={green}/>
        <g className="feature-part feature-flow">
          {name==='income'?<path d="M23 5h8v12h7L27 29 16 17h7Z" fill={lime} stroke={edge} strokeWidth=".8" {...round}/>:<path d="M23 28h8V16h7L27 4 16 16h7Z" fill={lime} stroke={edge} strokeWidth=".8" {...round}/>}
        </g>
      </>;
      break;
    case 'transfer':
      art = <>
        <g transform="translate(8 6) scale(.98)"><g className="feature-part feature-arrow-right">{arrow('right',green)}</g></g>
        <g transform="translate(6 35) scale(.98)"><g className="feature-part feature-arrow-left">{arrow('left',lime)}</g></g>
      </>;
      break;
    case 'scan':
      art = <>
        <path d="M13 9h35v48l-5-4-5 4-5-4-5 4-5-4-5 4-5-4Z" fill={cream} stroke={edge} strokeWidth=".8" {...round}/>
        <path d="M20 18h20M20 25h14M20 38h20M20 45h15" stroke={ink} strokeWidth="2.3" strokeLinecap="round" opacity=".75"/>
        <path d="M4 19V9a4 4 0 0 1 4-4h9M47 5h9a4 4 0 0 1 4 4v10M4 45v10a4 4 0 0 0 4 4h9m30 0h9a4 4 0 0 0 4-4V45" fill="none" stroke={green} strokeWidth="4.2" {...round}/>
        <path className="feature-part feature-scanline" d="M7 31h50" stroke={lime} strokeWidth="4" strokeLinecap="round"/>
      </>;
      break;
    case 'wallet':
      art = <>
        <g className="feature-part feature-wallet-card"><rect x="12" y="12" width="36" height="26" rx="4" transform="rotate(-12 30 25)" fill={lime} stroke={edge} strokeWidth=".8"/><path d="m18 21 23-5" stroke={highlight} strokeWidth="3" strokeLinecap="round"/></g>
        <rect x="5" y="22" width="52" height="34" rx="8.5" fill={green} stroke={edge} strokeWidth=".8"/>
        <path d="M10 30q0-4 5-4h38" fill="none" stroke={highlight} strokeWidth="1.6" {...round}/>
        <rect x="37" y="33" width="23" height="13" rx="4" fill={cream} stroke={edge} strokeWidth=".8"/><circle cx="43" cy="39.5" r="2.4" fill={green}/>
      </>;
      break;
  }

  return <svg className={'feature-icon-svg feature-'+name} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={'feature-'+id+'-lime'} x1="0" y1="0" x2=".75" y2="1">
        <stop stopColor="var(--feature-lime-top)"/><stop offset=".53" stopColor="var(--lime, #a6f300)"/><stop offset="1" stopColor="var(--feature-lime-bottom)"/>
      </linearGradient>
      <linearGradient id={'feature-'+id+'-green'} x1="0" y1="0" x2=".75" y2="1">
        <stop stopColor="var(--feature-green-top)"/><stop offset=".55" stopColor="var(--feature-green-mid)"/><stop offset="1" stopColor="var(--feature-green-bottom)"/>
      </linearGradient>
      <linearGradient id={'feature-'+id+'-dark'} x1="0" y1="0" x2=".7" y2="1">
        <stop stopColor="var(--feature-green-mid)"/><stop offset="1" stopColor="var(--feature-ink)"/>
      </linearGradient>
      <linearGradient id={'feature-'+id+'-cream'} x1="0" y1="0" x2=".6" y2="1">
        <stop stopColor="var(--feature-cream-top)"/><stop offset="1" stopColor="var(--feature-cream-bottom)"/>
      </linearGradient>
      <linearGradient id={'feature-'+id+'-gold'} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffd457"/><stop offset="1" stopColor="#e4a006"/></linearGradient>
      <linearGradient id={'feature-'+id+'-goldFace'} x1="0" y1="0" x2=".7" y2="1"><stop stopColor="#fff08d"/><stop offset=".65" stopColor="#ffcd35"/><stop offset="1" stopColor="#f2a90a"/></linearGradient>
    </defs>
    {art}
  </svg>;
}
