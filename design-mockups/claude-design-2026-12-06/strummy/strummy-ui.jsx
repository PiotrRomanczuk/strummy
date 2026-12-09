// strummy-ui.jsx — shared tokens, icon set, and primitives for the Strummy
// "Editorial Light" screens. Exposed on window for the other babel scripts.
const T = {
  ivory:'#f6f2ea', paper:'#fbf8f1', card:'#ffffff',
  ink:'#1a1613', ink2:'#2a2420', ink3:'#4a4037', ink4:'#8a7e70', ink5:'#c7bdaf',
  rule:'#e6dccb', rule2:'#efe7d6',
  gold:'#c89523', gold2:'#b17f12', goldDim:'#e9c874', goldTint:'#fbf1d3',
  success:'#3a7d3a', warn:'#c89523', danger:'#b84a3a', info:'#3a5a7d',
  successTint:'#e8f0e5', dangerTint:'#f7e7e3', infoTint:'#e6ecf2',
  serif:"'Fraunces','Iowan Old Style',Georgia,serif",
  sans:"'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif",
  mono:"'Geist Mono',ui-monospace,'SF Mono',Menlo,monospace",
};

const ICONS = {
  music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M5.5 21a6.5 6.5 0 0 1 13 0"/>',
  users:'<circle cx="9" cy="7" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 3.5a3.5 3.5 0 0 1 0 7"/><path d="M22 21a7 7 0 0 0-5-6.7"/>',
  calendar:'<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9h18M8 2.5v4M16 2.5v4"/>',
  creditCard:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  bell:'<path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  check:'<path d="M4 12l5 5L20 6"/>',
  checkCircle:'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-5"/>',
  alertTriangle:'<path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5M12 17.5v.5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevronRight:'<path d="M9 6l6 6-6 6"/>',
  chevronDown:'<path d="M6 9l6 6 6-6"/>',
  chevronLeft:'<path d="M15 6l-6 6 6 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  phone:'<path d="M5 3h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2Z"/>',
  play:'<path d="M6 4l14 8-14 8Z"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  trendingUp:'<path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/>',
  trendingDown:'<path d="M3 7l6 6 4-4 8 8"/><path d="M17 17h4v-4"/>',
  dollar:'<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  fileText:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  sparkles:'<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8Z"/><path d="M19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9Z"/>',
  moreH:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
  arrowUpRight:'<path d="M7 17L17 7M7 7h10v10"/>',
  flame:'<path d="M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-1.5.5-2.5 1.5-3.5C9 10 10 8 12 3Z"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  bookOpen:'<path d="M12 6C10 4.5 7 4 4 4.5v14C7 18 10 18.5 12 20M12 6c2-1.5 5-2 8-1.5v14c-3-.5-6 0-8 1.5M12 6v14"/>',
  star:'<path d="M12 3l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8L6.6 19.6l1-6L3.3 9.4l6-.9Z"/>',
  download:'<path d="M12 3v12M7 11l5 4 5-4"/><path d="M4 20h16"/>',
  zap:'<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-.5-1.5.5-2.5S18 15 19 15a3 3 0 0 0 3-3 9 9 0 0 0-10-9Z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16.5" cy="10.5" r="1"/>',
  plug:'<path d="M9 2v6M15 2v6M7 8h10v3a5 5 0 0 1-10 0V8Z"/><path d="M12 16v6"/>',
  shield:'<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6Z"/>',
  logout:'<path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4M19 12H9"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4-2v-4Z"/>',
  activity:'<path d="M3 12h4l2-7 4 14 2-7h6"/>',
  timer:'<circle cx="12" cy="13" r="8"/><path d="M12 13V9M9 2h6M18 6l1.5-1.5"/>',
  volume:'<path d="M4 9v6h4l5 4V5L8 9Z"/><path d="M17 8a5 5 0 0 1 0 8"/>',
  home:'<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/>',
  inbox:'<path d="M3 12h5l2 3h4l2-3h5"/><path d="M4 12l2-7h12l2 7v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/>',
  edit:'<path d="M4 20h4L18 10l-4-4L4 16Z"/><path d="M13 5l4 4"/>',
  upload:'<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 20h16"/>',
  link:'<path d="M9 15l6-6"/><path d="M8 12l-2 2a3 3 0 0 0 4 4l2-2M16 12l2-2a3 3 0 0 0-4-4l-2 2"/>',
  guitar:'<path d="M11.9 12.1 15 9M13 7l4 4M18 6l-1-1 1.5-2.5L21 4l1.5 2.5L20 8l-1-1M11 13a4 4 0 1 1-1 1l-4 4a3 3 0 1 1-1-1l4-4"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  logo:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
};

function Icon({name,size=20,stroke=1.8,style,className}){
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round"
    strokeLinejoin="round" style={style}
    dangerouslySetInnerHTML={{__html:ICONS[name]||ICONS.music}}/>;
}

const AV_TINTS = ['#c89523','#3a5a7d','#3a7d3a','#8a5a3a','#6a4a8a','#b84a3a'];
function Avatar({name='',size=40,tint,ring,src}){
  const initials=name.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const c=tint||AV_TINTS[(name.charCodeAt(0)||0)%AV_TINTS.length];
  return <div style={{width:size,height:size,borderRadius:'50%',flexShrink:0,
    background:src?`center/cover url(${src})`:`${c}1f`,color:c,display:'flex',
    alignItems:'center',justifyContent:'center',fontWeight:600,fontFamily:T.sans,
    fontSize:size*0.36,letterSpacing:'-0.01em',
    boxShadow:ring?`0 0 0 3px ${ring}`:'none'}}>{!src&&initials}</div>;
}

const TONES={
  neutral:{bg:T.ivory,fg:T.ink3,bd:T.rule},
  gold:{bg:T.goldTint,fg:T.gold2,bd:'#f0e2b8'},
  success:{bg:T.successTint,fg:T.success,bd:'#cfe3c8'},
  danger:{bg:T.dangerTint,fg:T.danger,bd:'#eccbc4'},
  warn:{bg:T.goldTint,fg:T.gold2,bd:'#f0e2b8'},
  info:{bg:T.infoTint,fg:T.info,bd:'#cdd8e4'},
};
function Badge({tone='neutral',children,icon,style}){
  const t=TONES[tone]||TONES.neutral;
  return <span style={{display:'inline-flex',alignItems:'center',gap:5,
    background:t.bg,color:t.fg,border:`1px solid ${t.bd}`,borderRadius:999,
    padding:'3px 9px',fontSize:12,fontWeight:500,fontFamily:T.sans,lineHeight:1.4,...style}}>
    {icon&&<Icon name={icon} size={12} stroke={2}/>}{children}</span>;
}

function Btn({variant='primary',icon,children,style,onClick,size='md'}){
  const pad=size==='sm'?'7px 12px':size==='lg'?'12px 22px':'9px 16px';
  const fs=size==='lg'?15:14;
  const base={display:'inline-flex',alignItems:'center',justifyContent:'center',gap:8,
    padding:pad,fontSize:fs,fontWeight:500,fontFamily:T.sans,borderRadius:8,
    cursor:'pointer',border:'1px solid transparent',lineHeight:1,transition:'all .15s',
    whiteSpace:'nowrap',...style};
  const v={
    primary:{background:T.ink,color:T.paper,borderColor:T.ink},
    gold:{background:T.gold,color:'#fff',borderColor:T.gold2},
    ghost:{background:'transparent',color:T.ink2,borderColor:'transparent'},
    outline:{background:T.card,color:T.ink2,borderColor:T.rule},
    danger:{background:T.danger,color:'#fff',borderColor:T.danger},
  }[variant];
  return <button onClick={onClick} style={{...base,...v}}>
    {icon&&<Icon name={icon} size={size==='sm'?15:17} stroke={2}/>}{children}</button>;
}

function Card({children,style,pad=20}){
  return <div style={{background:T.card,border:`1px solid ${T.rule}`,borderRadius:12,
    padding:pad,boxShadow:'0 1px 2px rgba(26,22,19,.04)',...style}}>{children}</div>;
}

function SectionLabel({children,style}){
  return <div style={{fontFamily:T.mono,fontSize:11,letterSpacing:'0.14em',
    textTransform:'uppercase',color:T.ink4,fontWeight:500,...style}}>{children}</div>;
}

function Tabs({tabs,active,onChange}){
  return <div style={{display:'flex',gap:2,borderBottom:`1px solid ${T.rule}`}}>
    {tabs.map(t=>{const on=t.id===active;return(
      <button key={t.id} onClick={()=>onChange(t.id)} style={{background:'none',border:'none',
        cursor:'pointer',padding:'0 4px 12px',margin:'0 14px 0 0',fontFamily:T.sans,fontSize:14,
        fontWeight:on?600:500,color:on?T.ink:T.ink4,borderBottom:`2px solid ${on?T.gold:'transparent'}`,
        marginBottom:-1,display:'flex',alignItems:'center',gap:7}}>
        {t.label}{t.count!=null&&<span style={{fontFamily:T.mono,fontSize:11,color:on?T.gold2:T.ink5,
          background:on?T.goldTint:T.ivory,borderRadius:999,padding:'1px 6px'}}>{t.count}</span>}
      </button>);})}
  </div>;
}

function Progress({value,tone='gold',height=6}){
  const col=tone==='danger'?T.danger:tone==='success'?T.success:T.gold;
  return <div style={{height,background:T.rule2,borderRadius:999,overflow:'hidden'}}>
    <div style={{width:`${value}%`,height:'100%',background:col,borderRadius:999}}/></div>;
}

// Mini bar chart for practice minutes
function BarChart({data,tone='gold',height=120,goal}){
  const max=Math.max(...data.map(d=>d.v),goal||0,1);
  return <div style={{display:'flex',alignItems:'flex-end',gap:8,height,position:'relative'}}>
    {goal&&<div style={{position:'absolute',left:0,right:0,bottom:`${(goal/max)*100}%`,
      borderTop:`1px dashed ${T.ink5}`,zIndex:1}}/>}
    {data.map((d,i)=>{const on=d.v>0;const col=d.danger?T.danger:tone==='danger'?T.danger:T.gold;
      return <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:6}}>
      <div style={{width:'100%',height:height-24,display:'flex',alignItems:'flex-end'}}>
        <div style={{width:'100%',height:`${(d.v/max)*100}%`,minHeight:on?4:0,
          background:on?col:'transparent',border:on?'none':`1px dashed ${T.rule}`,
          borderRadius:'4px 4px 0 0',opacity:d.dim?0.4:1}}/>
      </div>
      <span style={{fontFamily:T.mono,fontSize:10,color:T.ink4}}>{d.l}</span>
    </div>;})}
  </div>;
}

function Spark({data,color=T.gold,w=120,h=36}){
  const max=Math.max(...data),min=Math.min(...data);
  const pts=data.map((v,i)=>`${(i/(data.length-1))*w},${h-((v-min)/(max-min||1))*(h-6)-3}`).join(' ');
  return <svg width={w} height={h} style={{display:'block'}}>
    <polyline points={pts} fill="none" stroke={color} strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round"/></svg>;
}

Object.assign(window,{T,Icon,Avatar,Badge,Btn,Card,SectionLabel,Tabs,Progress,BarChart,Spark});
