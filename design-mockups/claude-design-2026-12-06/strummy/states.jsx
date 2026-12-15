// states.jsx — <EmptyTeacherDash /> + <LoadingTeacherDash /> — 1440x1024

function EmptyTeacherDash({width=1440,height=1024}){
  const steps=[
    {ic:'users',t:'Invite your students',s:'Send a link — they set up their own portal.',done:false,primary:true},
    {ic:'music',t:'Build your repertoire',s:'Import songs from Spotify to assign.',done:false},
    {ic:'calendar',t:'Connect your calendar',s:'Sync lessons and share availability.',done:false},
    {ic:'creditCard',t:'Set up billing',s:'Automate tuition with Stripe.',done:false},
  ];
  return <div style={{width,height,display:'flex',background:T.ivory,fontFamily:T.sans,
    color:T.ink,overflow:'hidden'}}>
    <NavRail active="home"/>
    <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'auto'}}>
      <div style={{height:56,flexShrink:0,borderBottom:`1px solid ${T.rule}`,background:T.paper,
        display:'flex',alignItems:'center',padding:'0 28px'}}>
        <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Dashboard</span>
        <div style={{flex:1}}/><Avatar name="Dana Ross" size={34}/>
      </div>
      <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',
        justifyContent:'center',padding:'48px 24px',textAlign:'center'}}>
        {/* friendly mark */}
        <div style={{width:104,height:104,borderRadius:26,background:T.ink,color:T.gold,
          display:'flex',alignItems:'center',justifyContent:'center',marginBottom:28,
          boxShadow:'0 12px 32px rgba(26,22,19,0.14)',position:'relative'}}>
          <Icon name="guitar" size={52} stroke={1.6}/>
          <div style={{position:'absolute',top:-8,right:-8,width:34,height:34,borderRadius:'50%',
            background:T.gold,color:'#fff',display:'flex',alignItems:'center',justifyContent:'center',
            border:`3px solid ${T.ivory}`}}><Icon name="sparkles" size={17} stroke={2}/></div>
        </div>
        <SectionLabel style={{marginBottom:12}}>Welcome to Strummy</SectionLabel>
        <h1 style={{fontFamily:T.serif,fontSize:40,fontWeight:500,letterSpacing:'-0.02em',
          margin:'0 0 12px',maxWidth:560,textWrap:'balance'}}>Your studio is tuned up and ready</h1>
        <p style={{fontSize:16,color:T.ink3,lineHeight:1.6,maxWidth:480,margin:'0 0 28px'}}>
          Add your first student and Strummy starts tracking practice, repertoire,
          and payments automatically — no spreadsheets required.</p>
        <div style={{display:'flex',gap:12,marginBottom:44}}>
          <Btn variant="gold" size="lg" icon="plus">Invite first student</Btn>
          <Btn variant="outline" size="lg" icon="play">Watch 2-min tour</Btn>
        </div>
        {/* checklist */}
        <div style={{width:'100%',maxWidth:760,textAlign:'left'}}>
          <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14}}>
            <span style={{fontSize:14,fontWeight:600}}>Get set up</span>
            <div style={{flex:1,height:1,background:T.rule}}/>
            <span style={{fontFamily:T.mono,fontSize:12,color:T.ink4}}>0 / 4</span>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
            {steps.map((s,i)=>(
              <div key={i} style={{display:'flex',gap:14,alignItems:'flex-start',background:T.card,
                border:`1px solid ${s.primary?T.goldDim:T.rule}`,borderRadius:12,padding:'16px 18px',
                boxShadow:s.primary?'0 2px 8px rgba(200,149,35,0.12)':'none'}}>
                <div style={{width:40,height:40,borderRadius:10,flexShrink:0,
                  background:s.primary?T.goldTint:T.ivory,color:s.primary?T.gold2:T.ink3,
                  display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name={s.ic} size={20}/></div>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,fontWeight:600,marginBottom:2}}>{s.t}</div>
                  <div style={{fontSize:13,color:T.ink4,lineHeight:1.45}}>{s.s}</div>
                </div>
                <Icon name="chevronRight" size={18} style={{color:T.ink5,marginTop:10}}/>
              </div>))}
          </div>
        </div>
      </div>
    </div>
  </div>;
}

// ── skeleton primitives ──
function Sk({w='100%',h=14,r=6,style}){
  return <div className="sk-pulse" style={{width:w,height:h,borderRadius:r,
    background:'linear-gradient(90deg,#ece5d8 25%,#f4efe4 50%,#ece5d8 75%)',
    backgroundSize:'200% 100%',...style}}/>;
}

function LoadingTeacherDash({width=1440,height=1024}){
  return <div style={{width,height,display:'flex',background:T.ivory,fontFamily:T.sans,
    color:T.ink,overflow:'hidden'}}>
    <style>{`@keyframes skpulse{0%{background-position:200% 0}100%{background-position:-200% 0}}
      .sk-pulse{animation:skpulse 1.4s ease-in-out infinite}`}</style>
    <NavRail active="home"/>
    <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
      <div style={{height:56,flexShrink:0,borderBottom:`1px solid ${T.rule}`,background:T.paper,
        display:'flex',alignItems:'center',gap:10,padding:'0 28px'}}>
        <Icon name="music" size={18} style={{color:T.gold2}}/>
        <span style={{fontFamily:T.serif,fontSize:16,fontWeight:500,color:T.ink3}}>Tuning up…</span>
        <div style={{flex:1}}/>
        <Sk w={34} h={34} r={17}/>
      </div>
      <div style={{flex:1,overflow:'hidden',padding:'28px 32px'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:24}}>
          <div><Sk w={220} h={30} r={8} style={{marginBottom:10}}/><Sk w={160} h={14}/></div>
          <Sk w={150} h={40} r={9}/>
        </div>
        {/* KPI row */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:16,marginBottom:24}}>
          {[0,1,2,3].map(i=>(
            <div key={i} style={{background:T.card,border:`1px solid ${T.rule}`,borderRadius:12,padding:18}}>
              <Sk w={90} h={12} style={{marginBottom:16}}/>
              <Sk w={70} h={30} r={8} style={{marginBottom:10}}/>
              <Sk w={50} h={12}/>
            </div>))}
        </div>
        {/* main grid */}
        <div style={{display:'grid',gridTemplateColumns:'1.7fr 1fr',gap:20}}>
          <div style={{background:T.card,border:`1px solid ${T.rule}`,borderRadius:12,padding:20,height:300}}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:24}}>
              <Sk w={180} h={18}/><Sk w={100} h={28} r={999}/></div>
            <div style={{display:'flex',alignItems:'flex-end',gap:14,height:200}}>
              {[60,80,45,90,70,100,55,85,65,95,50,75].map((h,i)=>(
                <Sk key={i} w="100%" h={`${h}%`} r={6}/>))}
            </div>
          </div>
          <div style={{background:T.card,border:`1px solid ${T.rule}`,borderRadius:12,padding:20,height:300}}>
            <Sk w={140} h={18} style={{marginBottom:20}}/>
            {[0,1,2,3,4].map(i=>(
              <div key={i} style={{display:'flex',alignItems:'center',gap:12,marginBottom:16}}>
                <Sk w={36} h={36} r={18}/>
                <div style={{flex:1}}><Sk w="70%" h={13} style={{marginBottom:7}}/><Sk w="45%" h={11}/></div>
                <Sk w={40} h={11}/>
              </div>))}
          </div>
        </div>
      </div>
    </div>
  </div>;
}

Object.assign(window,{EmptyTeacherDash,LoadingTeacherDash});
