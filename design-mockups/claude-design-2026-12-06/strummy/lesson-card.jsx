// lesson-card.jsx — <LessonCard/> "Karta lekcji" — 1180x820 tablet/laptop, open for the whole lesson.
// preset: 'start' | 'mid' | 'done'; dark: evening theme.
const { useState:useStateLC } = React;

const LC_PRESETS={
  start:{said:{},status:null,homework:null},
  mid:{said:{song:'said',review:'auto',facts:'auto',fix:'said'},status:null,homework:null},
  done:{said:{song:'said',review:'auto',facts:'auto',fix:'said',status:'said',homework:'auto',next:'said'},status:'started',homework:'yes'},
};
const LC_KEYS=[
  {id:'song',label:'piosenka'},{id:'review',label:'powtórka'},{id:'facts',label:'akordy i bicie'},
  {id:'fix',label:'do poprawy'},{id:'status',label:'status',key:true},{id:'homework',label:'praca domowa',key:true},{id:'next',label:'następnym razem'},
];

function LessonCard({width=1180,height=820,preset='mid',dark=false}){
  const p=lcPalette(dark);
  const init=LC_PRESETS[preset];
  const [said,setSaid]=useStateLC(init.said);
  const [status,setStatus]=useStateLC(init.status);
  const [homework,setHomework]=useStateLC(init.homework);
  const st=k=>said[k]||'todo';
  const toggle=k=>()=>setSaid(s=>({...s,[k]:s[k]?undefined:'said'}));
  const mark=k=>setSaid(s=>({...s,[k]:s[k]||'said'}));
  const count=LC_KEYS.filter(k=>said[k.id]).length;
  const missing=LC_KEYS.filter(k=>!said[k.id]&&(k.key||k.id==='song'));
  const ready=['song','status','homework'].every(k=>said[k]);

  return <div data-screen-label={`Karta lekcji · ${preset}${dark?' · dark':''}`} style={{width,height,background:p.bg,color:p.ink,
    fontFamily:T.sans,display:'flex',flexDirection:'column',overflow:'hidden'}}>
    {/* top strip */}
    <div style={{height:64,flexShrink:0,display:'flex',alignItems:'center',gap:16,padding:'0 24px',borderBottom:`1px solid ${p.rule}`,background:p.panel}}>
      <div style={{width:34,height:34,borderRadius:8,background:p.dark?'#221c17':T.ink,color:T.gold,display:'flex',alignItems:'center',justifyContent:'center'}}>
        <Icon name="logo" size={18}/></div>
      <span style={{fontFamily:T.serif,fontSize:22,fontWeight:500}}>Karta lekcji</span>
      <span style={{display:'flex',alignItems:'center',gap:8,color:p.ink3,fontSize:15}}>
        <Avatar name="Ola" size={28} tint={T.gold}/>Ola · wt 21.10 · 17:30</span>
      <div style={{flex:1}}/>
      <div style={{display:'flex',alignItems:'center',gap:12,padding:'8px 14px',borderRadius:999,minWidth:360,
        background:ready?p.okTint:p.card,border:`1px solid ${ready?p.ok:p.rule}`}}>
        <Icon name={ready?'checkCircle':'activity'} size={18} style={{color:ready?p.ok:p.gold}}/>
        <div style={{flex:1}}>
          <div style={{fontSize:14,fontWeight:600,color:ready?p.ok:p.ink}}>
            {ready?'Transkrypcja gotowa do zapisu':`Transkrypcja: ${count}/${LC_KEYS.length}`}</div>
          <div style={{fontSize:12,color:p.ink4}}>{ready?'Szkic z nagrania będzie kompletny':
            missing.length?`brakuje: ${missing.map(m=>m.label).join(', ')}`:'zostały punkty opcjonalne'}</div>
        </div>
        <div style={{width:70,height:6,borderRadius:999,background:p.rule2,overflow:'hidden'}}>
          <div style={{width:`${(count/LC_KEYS.length)*100}%`,height:'100%',background:ready?p.ok:p.gold}}/></div>
      </div>
      <span style={{display:'flex',alignItems:'center',gap:6,fontFamily:T.mono,fontSize:15,color:p.ink3}}>
        <Icon name="clock" size={16}/>{preset==='start'?'0:12':preset==='mid'?'23:40':'54:05'}</span>
    </div>

    {/* three phases */}
    <div style={{flex:1,minHeight:0,display:'grid',gridTemplateColumns:'300px minmax(0,1fr) 380px'}}>
      <div style={{padding:'24px 22px',borderRight:`1px solid ${p.rule}`,display:'flex',flexDirection:'column',gap:12,overflow:'auto'}}>
        <Kicker p={p} n="01">Start</Kicker>
        <SayItem p={p} state={st('song')} onToggle={toggle('song')} cue="Powiedz" big
          text={<span>„Dzisiaj gramy <b style={{fontFamily:T.serif}}>Don't Panic</b> – Coldplay.”</span>}/>
        <SayItem p={p} state={st('review')} onToggle={toggle('review')} cue="Zapytaj" detectedAt="17:33"
          text={<span>„Od ostatniej lekcji ćwiczyłeś <b>Zombie</b>?”</span>}>
          <div style={{marginTop:8}}><Badge tone="neutral">ostatnio: wolne tempo</Badge></div>
        </SayItem>
        <div style={{marginTop:'auto',fontSize:13,lineHeight:1.45,color:p.ink4}}>
          Kliknij punkt, gdy padnie na głos. Zielona fala = wykryte w transkrypcji na żywo.</div>
      </div>

      <div style={{padding:'24px 28px',display:'flex',flexDirection:'column',gap:18,overflow:'auto',background:p.panel}}>
        <Kicker p={p} n="02">W trakcie · piosenka 1 z 1</Kicker>
        <div>
          <div style={{fontFamily:T.serif,fontSize:40,fontWeight:500,lineHeight:1.05}}>Don't Panic</div>
          <div style={{fontSize:17,color:p.ink3,marginTop:4}}>Coldplay · bez capo</div>
        </div>
        <SayItem p={p} state={st('facts')} onToggle={toggle('facts')} cue="Akordy i bicie" detectedAt="17:41"
          text="„Zwrotka: Am, C, F dwa razy. Refren: Dm, Dm6, Am, C.”">
          <div style={{display:'flex',flexDirection:'column',gap:12,marginTop:12}}>
            <ChordChips p={p} chords={[{name:'Am'},{name:'C'},{name:'F',hint:'1. palec tylko na 2. strunie, kciuk tłumi 6.'},
              {name:'Fmaj7'},{name:'Dm'},{name:'Dm6',hint:'Dm z pustą 2. struną'}]}/>
            <Strum p={p} pattern={['D','D','G','G','D','G']}/>
          </div>
        </SayItem>
        <SayItem p={p} state={st('fix')} onToggle={toggle('fix')} cue="Do poprawy"
          text="„Przy F → Fmaj7 palec wraca dopiero na ‘raz’ — masz całe trzy uderzenia.”"/>
      </div>

      <div style={{padding:'24px 22px',borderLeft:`1px solid ${p.rule}`,display:'flex',flexDirection:'column',gap:12,overflow:'auto'}}>
        <Kicker p={p} n="03">Koniec</Kicker>
        <SayItem p={p} state={st('status')} onToggle={toggle('status')} cue="Status · Don't Panic" text="">
          <StatusPicker p={p} value={status} onChange={v=>{setStatus(v);mark('status');}}/>
        </SayItem>
        <div style={{borderRadius:14,padding:14,background:p.goldTint,border:`1px solid ${p.goldLine}`}}>
          <div style={{fontFamily:T.mono,fontSize:11,letterSpacing:'0.12em',textTransform:'uppercase',color:p.gold,marginBottom:10}}>
            Praca domowa · powiedz jedno z dwóch</div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
            {[['yes','Praca domowa: …'],['no','Bez pracy domowej']].map(([id,l])=>{const on=homework===id;return(
              <button key={id} onClick={()=>{setHomework(id);mark('homework');}} style={{padding:'12px 10px',borderRadius:10,cursor:'pointer',
                fontFamily:T.sans,fontSize:16,fontWeight:600,background:on?p.gold:p.card,color:on?p.goldInk:p.ink,
                border:`1px solid ${on?p.gold:p.rule}`}}>{l}</button>);})}
          </div>
          {homework==='yes'&&<div style={{marginTop:10,fontSize:17,lineHeight:1.4,color:p.ink}}>
            „Zwrotka na standardowym biciu z przejściem F → Fmaj7, 5 minut dziennie.”</div>}
          {homework==='no'&&<div style={{marginTop:10,fontSize:17,color:p.ink}}>„Na ten tydzień bez pracy domowej.”</div>}
          {said.homework==='auto'&&<div style={{marginTop:6,fontFamily:T.mono,fontSize:11,color:p.ok}}>wykryto 18:24</div>}
        </div>
        <SayItem p={p} state={st('next')} onToggle={toggle('next')} cue="Następnym razem · wysyłam ci"
          text="„Następnym razem refren z Dm6. Wysyłam ci nagranie zwrotki.”"/>
      </div>
    </div>
  </div>;
}

Object.assign(window,{LessonCard});
