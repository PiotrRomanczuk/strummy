// lesson-card-parts.jsx — building blocks for <LessonCard/> ("Karta lekcji").
// A lesson is recorded and transcribed; the card lists what has to be SAID out
// loud so the AI draft (songs, status, homework) is right. Uses T/Icon from strummy-ui.jsx.

function lcPalette(dark){
  return dark ? {
    bg:'#15110e', panel:'#1a1612', card:'#221c17', rule:'#2e2620', rule2:'#3a3128',
    ink:T.paper, ink2:'#e5ddd0', ink3:'#b5a995', ink4:'#8a7e70', gold:T.gold, goldInk:'#1a1613',
    goldTint:'#2c2416', goldLine:'#6a5226', ok:'#7fb07a', okTint:'#1f2a1d', warnTint:'#2c2416', dark:true,
  } : {
    bg:T.ivory, panel:T.paper, card:T.card, rule:T.rule, rule2:T.rule2,
    ink:T.ink, ink2:T.ink2, ink3:T.ink3, ink4:T.ink4, gold:T.gold, goldInk:'#fff',
    goldTint:T.goldTint, goldLine:'#f0e2b8', ok:T.success, okTint:T.successTint, warnTint:T.goldTint, dark:false,
  };
}

function Kicker({p,children,n}){
  return <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}>
    {n&&<span style={{fontFamily:T.mono,fontSize:12,color:p.gold,letterSpacing:'0.08em'}}>{n}</span>}
    <span style={{fontFamily:T.mono,fontSize:12,letterSpacing:'0.16em',textTransform:'uppercase',color:p.ink4,fontWeight:500}}>{children}</span>
    <div style={{flex:1,height:1,background:p.rule}}/>
  </div>;
}

// One thing to say out loud. state: 'todo' | 'said' | 'auto'
function SayItem({p,state,onToggle,cue,text,detectedAt,big,children}){
  const done=state!=='todo';
  return <div onClick={onToggle} style={{display:'flex',gap:14,padding:'14px 16px',borderRadius:12,cursor:'pointer',
    background:done?p.card:'transparent',border:`1px ${done?'solid':'dashed'} ${done?p.rule:p.rule2}`,transition:'all .15s'}}>
    <div style={{width:30,height:30,flexShrink:0,borderRadius:'50%',marginTop:2,display:'flex',alignItems:'center',justifyContent:'center',
      background:done?(state==='auto'?p.okTint:p.gold):'transparent',border:done?'none':`2px solid ${p.rule2}`,
      color:state==='auto'?p.ok:p.goldInk}}>
      {state==='said'&&<Icon name="check" size={18} stroke={2.6}/>}
      {state==='auto'&&<Icon name="activity" size={17} stroke={2.2}/>}
    </div>
    <div style={{flex:1,minWidth:0}}>
      <div style={{display:'flex',alignItems:'baseline',gap:8,marginBottom:4}}>
        <span style={{fontFamily:T.mono,fontSize:11,letterSpacing:'0.12em',textTransform:'uppercase',color:done?p.ink4:p.gold}}>{cue}</span>
        {state==='auto'&&<span style={{fontFamily:T.mono,fontSize:11,color:p.ok}}>wykryto {detectedAt}</span>}
      </div>
      <div style={{fontSize:big?22:20,lineHeight:1.35,color:done?p.ink3:p.ink,textWrap:'pretty'}}>{text}</div>
      {children}
    </div>
  </div>;
}

function ChordChips({p,chords}){
  return <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
    {chords.map(c=><div key={c.name} style={{display:'flex',flexDirection:'column',gap:2,padding:'8px 14px',borderRadius:10,
      background:p.card,border:`1px solid ${p.rule}`}}>
      <span style={{fontFamily:T.mono,fontSize:30,fontWeight:500,lineHeight:1.1,color:p.ink}}>{c.name}</span>
      {c.hint&&<span style={{fontSize:12,color:p.ink4,maxWidth:170}}>{c.hint}</span>}
    </div>)}
  </div>;
}

function Strum({p,pattern}){
  return <div style={{display:'flex',gap:6}}>
    {pattern.map((s,i)=><div key={i} style={{width:44,height:52,borderRadius:8,display:'flex',flexDirection:'column',
      alignItems:'center',justifyContent:'center',background:s==='D'?p.goldTint:p.card,border:`1px solid ${s==='D'?p.goldLine:p.rule}`}}>
      <span style={{fontSize:20,lineHeight:1,color:s==='D'?p.gold:p.ink3}}>{s==='D'?'↓':'↑'}</span>
      <span style={{fontFamily:T.mono,fontSize:12,color:p.ink4}}>{s}</span>
    </div>)}
  </div>;
}

const LC_STATUSES=[
  {id:'to_learn',label:'do nauki',say:'Na następny raz: zaczniemy tę piosenkę.'},
  {id:'started',label:'rozpoczęta',say:'Dziś pierwszy raz ją rozbieramy.'},
  {id:'slow_tempo',label:'wolne tempo',say:'Grasz ją wolno, z zatrzymaniami.'},
  {id:'remembered',label:'z pamięci',say:'Zagrałeś ją z pamięci, bez podpowiedzi.'},
  {id:'with_author',label:'z nagraniem',say:'Grasz razem z nagraniem, w tempie.'},
  {id:'mastered',label:'opanowana',say:'Ta piosenka jest skończona.'},
];

function StatusPicker({p,value,onChange}){
  const cur=LC_STATUSES.find(s=>s.id===value);
  return <div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:6}}>
      {LC_STATUSES.map(s=>{const on=s.id===value;return <button key={s.id} onClick={e=>{e.stopPropagation();onChange(s.id);}}
        style={{padding:'10px 6px',borderRadius:8,cursor:'pointer',fontFamily:T.sans,fontSize:14,fontWeight:on?600:500,
          background:on?p.gold:p.card,color:on?p.goldInk:p.ink2,border:`1px solid ${on?p.gold:p.rule}`}}>{s.label}</button>;})}
    </div>
    <div style={{marginTop:10,fontSize:18,lineHeight:1.35,color:cur?p.ink:p.ink4,fontStyle:cur?'normal':'italic'}}>
      {cur?`„${cur.say}”`:'Wybierz etap — i powiedz go na głos.'}
    </div>
  </div>;
}

Object.assign(window,{lcPalette,Kicker,SayItem,ChordChips,Strum,StatusPicker,LC_STATUSES});
