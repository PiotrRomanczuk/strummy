// tablet.jsx — <TabletLiveLesson /> — landscape iPad music-stand view (1180x820)
const { useState:useStateT, useEffect:useEffectT, useRef:useRefT } = React;

// Big, legible chord diagram (dark-stage friendly).
function ChordDiagram({name,dots,mute=[],open=[],base=0,size='lg',active}){
  const W=size==='lg'?150:96, top=size==='lg'?40:28, gap=size==='lg'?26:17;
  const strings=6, frets=4;
  const sx=W/(strings-1), h=gap*frets;
  const dotR=size==='lg'?12:8;
  const fg=active?T.paper:'#c7bdaf';
  const grid=active?'#6a5c46':'#3a3128';
  return <div style={{textAlign:'center'}}>
    <svg width={W+40} height={top+h+18} style={{overflow:'visible'}}>
      {/* nut / base fret label */}
      {base>0&&<text x={-2} y={top+gap-6} fill={T.gold} fontFamily={T.mono}
        fontSize={size==='lg'?15:11}>{base}fr</text>}
      <g transform="translate(20,0)">
        {base===0&&<rect x={0} y={top-4} width={W} height={4} rx={2} fill={fg}/>}
        {[...Array(frets+1)].map((_,i)=>(
          <line key={'h'+i} x1={0} y1={top+i*gap} x2={W} y2={top+i*gap} stroke={grid} strokeWidth={2}/>))}
        {[...Array(strings)].map((_,i)=>(
          <line key={'v'+i} x1={i*sx} y1={top} x2={i*sx} y2={top+h} stroke={grid} strokeWidth={2}/>))}
        {/* open / muted markers */}
        {[...Array(strings)].map((_,i)=>{
          if(mute.includes(i))return <text key={'m'+i} x={i*sx} y={top-12} fill="#8a7e70"
            fontSize={size==='lg'?18:13} textAnchor="middle" fontFamily={T.sans}>×</text>;
          if(open.includes(i))return <circle key={'o'+i} cx={i*sx} cy={top-14} r={dotR*0.5}
            fill="none" stroke={fg} strokeWidth={2}/>;
          return null;})}
        {/* finger dots */}
        {dots.map((d,i)=>(
          <g key={i}><circle cx={d.s*sx} cy={top+(d.f-0.5)*gap} r={dotR}
            fill={active?T.gold:'#8a7e70'}/>
            {d.finger&&<text x={d.s*sx} y={top+(d.f-0.5)*gap+dotR*0.42} fill={active?'#1a1613':'#15110e'}
              fontSize={dotR*1.1} textAnchor="middle" fontFamily={T.sans} fontWeight="700">{d.finger}</text>}
          </g>))}
      </g>
    </svg>
    <div style={{fontFamily:T.serif,fontWeight:600,color:active?T.paper:'#8a7e70',
      fontSize:size==='lg'?52:26,lineHeight:1,marginTop:size==='lg'?4:2}}>{name}</div>
  </div>;
}

const SHAPES={
  Em7:{dots:[{s:1,f:2,finger:2}],open:[0,2,3,4,5],mute:[]},
  G:{dots:[{s:0,f:3,finger:2},{s:1,f:2,finger:1},{s:5,f:3,finger:3}],open:[2,3,4],mute:[]},
  Dsus4:{dots:[{s:3,f:2,finger:1},{s:4,f:3,finger:3},{s:5,f:3,finger:4}],open:[2],mute:[0,1]},
  A7sus4:{dots:[{s:2,f:2,finger:2},{s:4,f:3,finger:3}],open:[1,5],mute:[0]},
  Cadd9:{dots:[{s:1,f:3,finger:2},{s:2,f:2,finger:1},{s:4,f:3,finger:3},{s:5,f:3,finger:4}],open:[3],mute:[0]},
};
const PROG=['Em7','G','Dsus4','A7sus4'];

function TabletLiveLesson({width=1180,height=820}){
  const [playing,setPlaying]=useStateT(true);
  const [beat,setBeat]=useStateT(0);
  const [idx,setIdx]=useStateT(0);
  const [bpm,setBpm]=useStateT(88);
  const [elapsed,setElapsed]=useStateT(742);
  useEffectT(()=>{if(!playing)return;const ms=60000/bpm;
    const t=setInterval(()=>setBeat(b=>{const nb=(b+1)%4;if(nb===0)setIdx(i=>(i+1)%PROG.length);return nb;}),ms);
    return()=>clearInterval(t);},[playing,bpm]);
  useEffectT(()=>{const t=setInterval(()=>setElapsed(e=>e+1),1000);return()=>clearInterval(t);},[]);
  const mmss=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  const cur=PROG[idx], nxt=PROG.map((c,i)=>PROG[(idx+i)%PROG.length]);
  const bg='#15110e';
  return <div style={{width,height,background:bg,fontFamily:T.sans,color:T.paper,
    display:'flex',flexDirection:'column',overflow:'hidden',position:'relative'}}>
    {/* minimal top strip */}
    <div style={{height:56,flexShrink:0,display:'flex',alignItems:'center',gap:16,
      padding:'0 24px',borderBottom:'1px solid #2e2620'}}>
      <div style={{width:34,height:34,borderRadius:8,background:'#221c17',color:T.gold,
        display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name="logo" size={18}/></div>
      <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Wonderwall</span>
      <span style={{color:'#8a7e70',fontSize:14}}>· Oasis · Capo 2</span>
      <div style={{flex:1}}/>
      <div style={{display:'flex',alignItems:'center',gap:8,color:'#b5a995'}}>
        <Avatar name="Maya Chen" size={30} tint={T.gold}/>
        <span style={{fontSize:14}}>Maya Chen</span></div>
      <div style={{display:'flex',alignItems:'center',gap:7,fontFamily:T.mono,fontSize:15,color:'#b5a995',
        borderLeft:'1px solid #2e2620',paddingLeft:16,marginLeft:8}}>
        <Icon name="clock" size={16}/>{mmss(elapsed)}</div>
      <div style={{width:34,height:34,borderRadius:8,background:'#221c17',display:'flex',
        alignItems:'center',justifyContent:'center',color:'#b5a995'}}><Icon name="x" size={18}/></div>
    </div>

    {/* stage */}
    <div style={{flex:1,display:'flex',minHeight:0}}>
      <div style={{flex:1,display:'flex',flexDirection:'column',padding:'28px 32px',minWidth:0}}>
        <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:18}}>
          <span style={{fontFamily:T.mono,fontSize:12,letterSpacing:'0.14em',color:'#8a7e70'}}>NOW PLAYING · CHORUS</span>
          <div style={{flex:1,height:1,background:'#2e2620'}}/>
          <span style={{fontFamily:T.mono,fontSize:12,color:'#8a7e70'}}>{idx+1} / {PROG.length}</span>
        </div>
        {/* huge current chord + upcoming */}
        <div style={{flex:1,display:'flex',alignItems:'center',gap:36,minHeight:0}}>
          <div style={{background:'#221c17',border:`2px solid ${T.gold}`,borderRadius:20,
            padding:'24px 40px',boxShadow:'0 16px 40px rgba(0,0,0,0.4)'}}>
            <ChordDiagram name={cur} {...SHAPES[cur]} size="lg" active/></div>
          <div style={{display:'flex',flexDirection:'column',gap:8}}>
            <span style={{fontFamily:T.mono,fontSize:12,letterSpacing:'0.14em',color:'#8a7e70',marginBottom:4}}>UP NEXT</span>
            <div style={{display:'flex',gap:24}}>
              {nxt.slice(1,4).map((c,i)=>(
                <div key={i} style={{opacity:1-i*0.22}}>
                  <ChordDiagram name={c} {...SHAPES[c]} size="sm"/></div>))}
            </div>
          </div>
        </div>
      </div>

      {/* metronome side panel */}
      <div style={{width:288,flexShrink:0,borderLeft:'1px solid #2e2620',background:'#1a1612',
        display:'flex',flexDirection:'column',padding:'28px 24px'}}>
        <span style={{fontFamily:T.mono,fontSize:12,letterSpacing:'0.14em',color:'#8a7e70',
          textAlign:'center'}}>METRONOME · 4/4</span>
        <div style={{textAlign:'center',margin:'14px 0 8px'}}>
          <div style={{fontFamily:T.serif,fontSize:88,fontWeight:600,color:T.paper,lineHeight:1}}>{bpm}</div>
          <div style={{fontFamily:T.mono,fontSize:13,color:'#8a7e70',letterSpacing:'0.1em'}}>BPM</div>
        </div>
        {/* beat dots */}
        <div style={{display:'flex',justifyContent:'center',gap:14,margin:'8px 0 22px'}}>
          {[0,1,2,3].map(b=>(
            <div key={b} style={{width:b===0?22:18,height:b===0?22:18,borderRadius:'50%',
              transition:'all .08s',
              background:playing&&beat===b?T.gold:'#2e2620',
              boxShadow:playing&&beat===b?`0 0 20px ${T.gold}`:'none',
              border:b===0?`2px solid ${playing&&beat===b?T.gold:'#4a4037'}`:'none'}}/>))}
        </div>
        {/* bpm control */}
        <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:16,marginBottom:20}}>
          <button onClick={()=>setBpm(b=>Math.max(40,b-4))} style={{width:48,height:48,borderRadius:12,
            border:'1px solid #3a3128',background:'#221c17',color:T.paper,fontSize:24,cursor:'pointer'}}>−</button>
          <button onClick={()=>setPlaying(p=>!p)} style={{width:76,height:76,borderRadius:'50%',
            border:'none',background:T.gold,color:'#1a1613',display:'flex',alignItems:'center',
            justifyContent:'center',cursor:'pointer',boxShadow:`0 8px 24px rgba(200,149,35,0.4)`}}>
            <Icon name={playing?'pause':'play'} size={34} stroke={2.4}/></button>
          <button onClick={()=>setBpm(b=>Math.min(220,b+4))} style={{width:48,height:48,borderRadius:12,
            border:'1px solid #3a3128',background:'#221c17',color:T.paper,fontSize:24,cursor:'pointer'}}>+</button>
        </div>
        <div style={{flex:1}}/>
        <div style={{display:'flex',gap:10}}>
          {[['Tempo','75%'],['Accuracy','92%']].map(([l,v])=>(
            <div key={l} style={{flex:1,background:'#221c17',borderRadius:12,padding:'12px 14px',textAlign:'center'}}>
              <div style={{fontFamily:T.serif,fontSize:24,fontWeight:600,color:T.gold}}>{v}</div>
              <div style={{fontFamily:T.mono,fontSize:10,color:'#8a7e70',letterSpacing:'0.06em'}}>{l.toUpperCase()}</div>
            </div>))}
        </div>
      </div>
    </div>

    {/* next-song agenda strip */}
    <div style={{height:88,flexShrink:0,borderTop:'1px solid #2e2620',background:'#1a1612',
      display:'flex',alignItems:'center',gap:20,padding:'0 32px'}}>
      <div style={{display:'flex',alignItems:'center',gap:12}}>
        <span style={{fontFamily:T.mono,fontSize:12,letterSpacing:'0.14em',color:'#8a7e70'}}>NEXT IN AGENDA</span>
      </div>
      <div style={{flex:1,display:'flex',gap:14}}>
        {[{t:'Landslide',a:'Fleetwood Mac',m:'8 min',now:true},
          {t:'Blackbird',a:'The Beatles',m:'10 min'},
          {t:'Cool-down · scales',a:'C major pentatonic',m:'5 min'}].map((s,i)=>(
          <div key={i} style={{display:'flex',alignItems:'center',gap:14,padding:'12px 18px',
            borderRadius:12,background:s.now?'#221c17':'transparent',
            border:`1px solid ${s.now?T.gold:'#2e2620'}`,minWidth:220}}>
            <div style={{width:40,height:40,borderRadius:9,flexShrink:0,
              background:s.now?T.gold:'#2e2620',color:s.now?'#1a1613':'#8a7e70',
              display:'flex',alignItems:'center',justifyContent:'center'}}>
              <Icon name={i===2?'target':'music'} size={20}/></div>
            <div style={{flex:1}}>
              <div style={{fontSize:16,fontWeight:600,color:T.paper}}>{s.t}</div>
              <div style={{fontSize:13,color:'#8a7e70'}}>{s.a}</div></div>
            <span style={{fontFamily:T.mono,fontSize:13,color:'#b5a995'}}>{s.m}</span>
          </div>))}
      </div>
      <Btn variant="gold" icon="chevronRight" style={{flexDirection:'row-reverse'}}>Next song</Btn>
    </div>
  </div>;
}

Object.assign(window,{TabletLiveLesson});
