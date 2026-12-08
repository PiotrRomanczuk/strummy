// lesson-say-list.jsx — <SayList/> "Na głos": the fixed list of sentences that must be said
// out loud in every lesson so the transcript-to-lesson draft comes out right. Same for every
// lesson — no song content, only the phrases with gaps. Uses T/Icon (strummy-ui.jsx) and
// lcPalette (lesson-card-parts.jsx).
// layout: 'full' (1180x820) | 'side' (420x820, next to tabs) | 'portrait' (1080x1920, vertical PC monitor).
const { useState:useStateSL } = React;

// parts: plain strings, {slot:'label'} = gap to fill, {opts:[...]} = say one of these
const SL_GROUPS=[
  {id:'start',n:'01',title:'Na początku',items:[
    {id:'song',must:true,parts:['„Dzisiaj gramy ',{slot:'tytuł'},' – ',{slot:'wykonawca'},'.”'],why:'piosenki w lekcji'},
    {id:'review',parts:['„Od ostatniej lekcji ćwiczyłeś ',{slot:'piosenka'},'?”'],why:'powtórka'},
  ]},
  {id:'song',n:'02',title:'Przy każdej piosence',repeat:true,items:[
    {id:'facts',parts:['„Akordy: ',{slot:'akordy'},', bicie: ',{slot:'bicie'},', capo: ',{slot:'próg'},'.”'],why:'fakty o piosence'},
    {id:'fix',parts:['„Do poprawy: ',{slot:'co'},'.”'],why:'notatki ucznia'},
    {id:'status',must:true,parts:['„',{slot:'tytuł'},' jest ',{opts:['rozpoczęta','na wolnym tempie','z pamięci','z nagraniem','opanowana']},'.”'],why:'status w repertuarze'},
  ]},
  {id:'end',n:'03',title:'Na koniec',items:[
    {id:'homework',must:true,parts:['„Praca domowa: ',{slot:'co i ile minut'},'.”'],alt:'„Bez pracy domowej.”',why:'zadanie — albo żadnego'},
    {id:'next',parts:['„Następnym razem: ',{slot:'co'},'.”'],why:'plan lekcji'},
    {id:'send',parts:['„Wysyłam ci: ',{slot:'co'},'.”'],why:'Twoje zobowiązania'},
  ]},
];
const SL_ALL=SL_GROUPS.flatMap(g=>g.items);
const SL_MUST=SL_ALL.filter(i=>i.must);

// Sizes per layout: phrase text, meta (mono) text, check circle.
const SL_SCALE={
  side:{text:18,meta:11,circle:28,pad:'12px 14px',gap:22,kicker:12,body:'18px'},
  full:{text:23,meta:11,circle:28,pad:'16px 18px',gap:24,kicker:12,body:'26px 28px'},
  portrait:{text:34,meta:15,circle:44,pad:'22px 28px',gap:34,kicker:17,body:'40px 56px'},
};

function SlSlot({p,label,size}){
  return <span style={{display:'inline-block',minWidth:size*3.2,padding:'0 8px',margin:'0 2px',borderBottom:`2px dashed ${p.goldLine}`,
    color:p.gold,fontFamily:T.mono,fontSize:size*0.62,letterSpacing:'0.04em',verticalAlign:'baseline',textAlign:'center'}}>{label}</span>;
}

function SlPhrase({p,parts,size,dim}){
  return <span style={{fontSize:size,lineHeight:1.45,color:dim?p.ink3:p.ink,textWrap:'pretty'}}>
    {parts.map((part,i)=>typeof part==='string'?<span key={i}>{part}</span>:
      part.slot?<SlSlot key={i} p={p} label={part.slot} size={size}/>:
      <span key={i}>{part.opts.map((o,j)=><span key={o}>{j>0&&<span style={{color:p.ink4}}> / </span>}
        <span style={{fontWeight:600}}>{o}</span></span>)}</span>)}
  </span>;
}

function SlItem({p,item,state,onClick,sc}){
  const done=state!=='todo';
  const c=sc.circle;
  return <div onClick={onClick} style={{display:'flex',gap:c*0.5,padding:sc.pad,borderRadius:c*0.4,cursor:'pointer',
    background:done?p.card:'transparent',border:`${c>30?2:1}px ${done?'solid':'dashed'} ${done?p.rule:p.rule2}`}}>
    <div style={{width:c,height:c,flexShrink:0,marginTop:(sc.text*1.45-c)/2,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',
      background:done?(state==='auto'?p.okTint:p.gold):'transparent',border:done?'none':`${c>30?3:2}px solid ${item.must?p.gold:p.rule2}`,
      color:state==='auto'?p.ok:p.goldInk}}>
      {state==='said'&&<Icon name="check" size={c*0.6} stroke={2.6}/>}
      {state==='auto'&&<Icon name="activity" size={c*0.56} stroke={2.2}/>}
    </div>
    <div style={{flex:1,minWidth:0}}>
      <SlPhrase p={p} parts={item.parts} size={sc.text} dim={done}/>
      {item.alt&&<div style={{fontSize:sc.text*0.82,lineHeight:1.4,color:done?p.ink3:p.ink,marginTop:4}}>
        <span style={{fontFamily:T.mono,fontSize:sc.meta,letterSpacing:'0.12em',color:p.ink4,marginRight:8}}>ALBO</span>{item.alt}</div>}
      <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',columnGap:8,rowGap:2,marginTop:6,fontFamily:T.mono,fontSize:sc.meta,letterSpacing:'0.06em',color:p.ink4}}>
        {item.must&&<span style={{color:p.gold,letterSpacing:'0.12em',whiteSpace:'nowrap'}}>OBOWIĄZKOWE</span>}
        <span style={{whiteSpace:'nowrap'}}>→ {item.why}</span>
        {state==='auto'&&<span style={{color:p.ok,whiteSpace:'nowrap'}}>· wykryto w nagraniu</span>}
      </div>
    </div>
  </div>;
}

function SongTabs({p,songs,fs}){
  return <div style={{display:'flex',flexWrap:'wrap',gap:fs*0.5,margin:'-4px 0 10px'}}>
    {songs.map(s=><span key={s.t} style={{display:'inline-flex',alignItems:'center',gap:6,padding:`${fs*0.3}px ${fs*0.8}px`,borderRadius:999,fontSize:fs,
      background:s.on?p.goldTint:'transparent',border:`1px solid ${s.on?p.goldLine:p.rule}`,color:s.on?p.ink:p.ink3}}>
      {s.done&&<Icon name="check" size={fs} stroke={2.4} style={{color:p.ok}}/>}{s.t}</span>)}
    <span style={{padding:`${fs*0.3}px ${fs*0.8}px`,borderRadius:999,fontSize:fs,border:`1px dashed ${p.rule2}`,color:p.ink4}}>+ piosenka</span>
  </div>;
}

const SL_PRESETS={
  start:{},
  mid:{song:'said',review:'auto',facts:'auto',fix:'said'},
  done:{song:'said',review:'auto',facts:'auto',fix:'said',status:'said',homework:'auto',next:'said',send:'said'},
};

function SlProgress({p,ready,mustDone,allDone,missing,big,grow}){
  return <div style={{display:'flex',alignItems:'center',gap:big?16:12,padding:big?'16px 22px':'8px 14px',borderRadius:999,flex:grow?'1 1 100%':'0 0 auto',
    background:ready?p.okTint:p.card,border:`${big?2:1}px solid ${ready?p.ok:p.rule}`}}>
    <Icon name={ready?'checkCircle':'activity'} size={big?28:18} style={{color:ready?p.ok:p.gold}}/>
    <div style={{flex:1,minWidth:0}}>
      <div style={{fontSize:big?24:14,fontWeight:600,color:ready?p.ok:p.ink}}>
        {ready?'Nagranie kompletne':`Obowiązkowe ${mustDone}/${SL_MUST.length}`}
        <span style={{fontWeight:400,color:p.ink4}}> · wszystkie {allDone}/{SL_ALL.length}</span></div>
      <div style={{fontSize:big?18:12,color:p.ink4,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
        {ready?'Szkic z nagrania można zapisać':`brakuje: ${missing.join(', ')}`}</div>
    </div>
    {big&&<div style={{width:160,height:10,borderRadius:999,background:p.rule2,overflow:'hidden'}}>
      <div style={{width:`${(mustDone/SL_MUST.length)*100}%`,height:'100%',background:ready?p.ok:p.gold}}/></div>}
  </div>;
}

function SayList({width,height,layout='full',preset='mid',dark=false}){
  const p=lcPalette(dark);
  const side=layout==='side';
  const tall=layout==='portrait';
  const sc=SL_SCALE[layout]||SL_SCALE.full;
  const w=width||(side?420:tall?1080:1180);
  const h=height||(tall?1920:820);
  const [said,setSaid]=useStateSL(SL_PRESETS[preset]);
  const st=id=>said[id]||'todo';
  const toggle=id=>()=>setSaid(s=>({...s,[id]:s[id]?undefined:'said'}));
  const mustDone=SL_MUST.filter(i=>said[i.id]).length;
  const allDone=SL_ALL.filter(i=>said[i.id]).length;
  const ready=mustDone===SL_MUST.length;
  const missing=SL_MUST.filter(i=>!said[i.id]).map(i=>i.why.split(' —')[0]);
  const songs=[{t:"Don't Panic",on:true,done:!!said.status},{t:'Zombie',done:preset!=='start'}];
  const progress=<SlProgress p={p} ready={ready} mustDone={mustDone} allDone={allDone} missing={missing} big={tall} grow={side||tall}/>;

  const group=g=><div key={g.id} style={{display:'flex',flexDirection:'column',gap:tall?16:10,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',gap:10}}>
      <span style={{fontFamily:T.mono,fontSize:sc.kicker,color:p.gold}}>{g.n}</span>
      <span style={{fontFamily:T.mono,fontSize:sc.kicker,letterSpacing:'0.16em',textTransform:'uppercase',color:p.ink4}}>{g.title}</span>
      <div style={{flex:1,height:1,background:p.rule}}/>
    </div>
    {g.repeat&&<SongTabs p={p} songs={songs} fs={tall?20:13}/>}
    {g.items.map(it=><SlItem key={it.id} p={p} item={it} state={st(it.id)} onClick={toggle(it.id)} sc={sc}/>)}
  </div>;

  const header=tall
    ? <div style={{flexShrink:0,display:'flex',flexDirection:'column',gap:20,padding:'44px 56px 32px',borderBottom:`2px solid ${p.rule}`,background:p.panel}}>
        <div style={{display:'flex',alignItems:'baseline',gap:18}}>
          <span style={{fontFamily:T.serif,fontSize:64,fontWeight:500,lineHeight:1}}>Na głos</span>
          <span style={{fontSize:24,color:p.ink3}}>Ola · wt 21.10, 17:30</span>
        </div>
        <span style={{fontSize:22,color:p.ink4}}>Mów naturalnie — liczy się sens, nie dokładne słowa. Złote kółko = obowiązkowe.</span>
        {progress}
      </div>
    : <div style={{flexShrink:0,display:'flex',flexWrap:side?'wrap':'nowrap',alignItems:'center',gap:side?10:16,
        padding:side?'16px 18px':'0 28px',minHeight:side?0:72,borderBottom:`1px solid ${p.rule}`,background:p.panel}}>
        <div style={{display:'flex',alignItems:'baseline',gap:12,flex:side?'1 1 100%':'0 0 auto'}}>
          <span style={{fontFamily:T.serif,fontSize:side?24:30,fontWeight:500}}>Na głos</span>
          <span style={{fontSize:side?13:15,color:p.ink3}}>Ola · wt 21.10, 17:30</span>
        </div>
        {!side&&<span style={{fontSize:15,color:p.ink4,flex:1}}>Mów naturalnie — liczy się sens, nie dokładne słowa.</span>}
        {progress}
      </div>;

  return <div data-screen-label={`Na głos · ${layout} · ${preset}${dark?' · dark':''}`} style={{width:w,height:h,background:p.bg,color:p.ink,
    fontFamily:T.sans,display:'flex',flexDirection:'column',overflow:'hidden'}}>
    {header}
    <div style={{flex:1,minHeight:0,overflow:'auto',padding:sc.body,
      display:layout==='full'?'grid':'flex',flexDirection:'column',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:sc.gap,alignItems:'start'}}>
      {SL_GROUPS.map(group)}
    </div>
  </div>;
}

Object.assign(window,{SayList,SL_GROUPS});
