// parent.jsx — <ParentDash /> — 1440x1024, parent portal (Jenny J. checking on Lily P.)

function ParentDash({width=1440,height=1024}){
  const practice=[
    {d:'Today',min:35,song:'"Riptide" strumming',done:true},
    {d:'Yesterday',min:25,song:'Chord changes drill',done:true},
    {d:'Wed',min:40,song:'"Riptide" + scales',done:true},
    {d:'Tue',min:0,song:'No practice logged',done:false},
    {d:'Mon',min:30,song:'Warm-up + review',done:true},
  ];
  const week=[{l:'M',v:30},{l:'T',v:0},{l:'W',v:40},{l:'T',v:25},{l:'F',v:35},{l:'S',v:0},{l:'S',v:0}];
  const lessons=[
    {d:'Tue',n:'21',mo:'JUL',time:'4:00 PM',topic:'Fingerstyle intro',teach:'Dana R.',next:true},
    {d:'Tue',n:'28',mo:'JUL',time:'4:00 PM',topic:'Song workshop',teach:'Dana R.'},
    {d:'Tue',n:'04',mo:'AUG',time:'4:00 PM',topic:'Recital prep',teach:'Dana R.'},
  ];
  return <div style={{width,height,background:T.ivory,fontFamily:T.sans,color:T.ink,
    display:'flex',flexDirection:'column',overflow:'auto'}}>
    {/* top bar */}
    <div style={{height:60,flexShrink:0,borderBottom:`1px solid ${T.rule}`,background:T.paper,
      display:'flex',alignItems:'center',gap:14,padding:'0 32px'}}>
      <div style={{width:34,height:34,borderRadius:9,background:T.ink,color:T.gold,
        display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name="logo" size={18}/></div>
      <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Strummy Studio</span>
      <span style={{fontSize:13,color:T.ink4,border:`1px solid ${T.rule}`,borderRadius:999,
        padding:'3px 10px'}}>Family portal</span>
      <div style={{flex:1}}/>
      <Icon name="bell" size={19} style={{color:T.ink4}}/>
      <div style={{display:'flex',alignItems:'center',gap:9,paddingLeft:8}}>
        <Avatar name="Jenny J" size={34} tint="#6a4a8a"/>
        <div><div style={{fontSize:13,fontWeight:600,lineHeight:1.1}}>Jenny J.</div>
          <div style={{fontSize:11,color:T.ink4}}>Parent</div></div>
      </div>
    </div>

    <div style={{padding:'28px 32px',display:'flex',flexDirection:'column',gap:20}}>
      {/* hero */}
      <div style={{display:'flex',alignItems:'center',gap:20}}>
        <Avatar name="Lily Park" size={64} tint={T.gold} ring={T.card}/>
        <div style={{flex:1}}>
          <SectionLabel style={{marginBottom:6}}>Checking in on</SectionLabel>
          <h1 style={{fontFamily:T.serif,fontSize:32,fontWeight:500,letterSpacing:'-0.02em',margin:0}}>Lily Park</h1>
          <div style={{fontSize:14,color:T.ink3,marginTop:4}}>Acoustic Guitar · Beginner · with Dana Ross</div>
        </div>
        <div style={{display:'flex',gap:12}}>
          {[['flame','7','day streak',T.gold2],['music','5','songs',T.ink],['checkCircle','130','min this week',T.success]].map(([ic,v,l,c],i)=>(
            <div key={i} style={{background:T.card,border:`1px solid ${T.rule}`,borderRadius:12,
              padding:'14px 20px',textAlign:'center',minWidth:110}}>
              <Icon name={ic} size={18} style={{color:c,margin:'0 auto 6px'}}/>
              <div style={{fontFamily:T.serif,fontSize:26,fontWeight:500,lineHeight:1}}>{v}</div>
              <div style={{fontSize:11,color:T.ink4,marginTop:4}}>{l}</div>
            </div>))}
        </div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1.5fr 1fr',gap:20}}>
        {/* practice log */}
        <Card pad={0}>
          <div style={{padding:'18px 22px',borderBottom:`1px solid ${T.rule}`,display:'flex',
            justifyContent:'space-between',alignItems:'center'}}>
            <span style={{fontFamily:T.serif,fontSize:19,fontWeight:500}}>Recent practice</span>
            <Badge tone="success" icon="trendingUp">On track this week</Badge>
          </div>
          <div style={{padding:'18px 22px',borderBottom:`1px solid ${T.rule2}`}}>
            <BarChart data={week} height={120} goal={20}/>
            <div style={{display:'flex',justifyContent:'space-between',marginTop:10,fontSize:12,color:T.ink4}}>
              <span>130 min logged</span><span style={{fontFamily:T.mono}}>Goal · 20 min/day</span></div>
          </div>
          {practice.map((p,i)=>(
            <div key={i} style={{display:'flex',alignItems:'center',gap:14,padding:'13px 22px',
              borderBottom:i<practice.length-1?`1px solid ${T.rule2}`:'none'}}>
              <div style={{width:34,height:34,borderRadius:9,flexShrink:0,display:'flex',
                alignItems:'center',justifyContent:'center',
                background:p.done?T.successTint:T.ivory,color:p.done?T.success:T.ink5}}>
                <Icon name={p.done?'check':'x'} size={17} stroke={2}/></div>
              <div style={{flex:1}}>
                <div style={{fontSize:14,fontWeight:500,color:p.done?T.ink:T.ink4}}>{p.song}</div>
                <div style={{fontSize:12,color:T.ink4}}>{p.d}</div></div>
              <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500,
                color:p.done?T.ink:T.ink5}}>{p.min}<span style={{fontSize:12,color:T.ink4}}> min</span></span>
            </div>))}
        </Card>

        <div style={{display:'flex',flexDirection:'column',gap:20}}>
          {/* upcoming lessons */}
          <Card pad={0}>
            <div style={{padding:'18px 22px',borderBottom:`1px solid ${T.rule}`}}>
              <span style={{fontFamily:T.serif,fontSize:19,fontWeight:500}}>Upcoming lessons</span></div>
            {lessons.map((l,i)=>(
              <div key={i} style={{display:'flex',alignItems:'center',gap:14,padding:'14px 22px',
                borderBottom:i<lessons.length-1?`1px solid ${T.rule2}`:'none',
                background:l.next?'rgba(200,149,35,0.04)':'transparent'}}>
                <div style={{width:52,textAlign:'center',flexShrink:0}}>
                  <div style={{fontFamily:T.mono,fontSize:10,color:T.ink4,letterSpacing:'0.08em'}}>{l.mo}</div>
                  <div style={{fontFamily:T.serif,fontSize:24,fontWeight:500,lineHeight:1,
                    color:l.next?T.gold2:T.ink}}>{l.n}</div>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,fontWeight:500}}>{l.topic}</div>
                  <div style={{fontSize:12,color:T.ink4}}>{l.d} · {l.time} · {l.teach}</div></div>
                {l.next&&<Badge tone="gold">Next</Badge>}
              </div>))}
          </Card>

          {/* billing summary */}
          <Card>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
              <span style={{fontFamily:T.serif,fontSize:19,fontWeight:500}}>Billing</span>
              <Badge tone="success" icon="check">Paid up</Badge>
            </div>
            <div style={{display:'flex',alignItems:'baseline',gap:8,marginBottom:4}}>
              <span style={{fontFamily:T.serif,fontSize:30,fontWeight:500}}>$0.00</span>
              <span style={{fontSize:13,color:T.ink4}}>due now</span></div>
            <div style={{fontSize:13,color:T.ink3,marginBottom:16}}>Next invoice $180.00 on Aug 1 · auto-pay on</div>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',
              padding:'12px 0',borderTop:`1px solid ${T.rule2}`}}>
              <div style={{display:'flex',alignItems:'center',gap:10}}>
                <Icon name="fileText" size={16} style={{color:T.ink4}}/>
                <span style={{fontSize:13}}>Invoice #1051 · Jul 1</span></div>
              <span style={{fontFamily:T.mono,fontSize:13,color:T.success}}>Paid</span>
            </div>
            <Btn variant="outline" size="sm" icon="download" style={{width:'100%',marginTop:8}}>View invoices</Btn>
          </Card>
        </div>
      </div>

      {/* teacher notes full width */}
      <Card>
        <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:16}}>
          <Avatar name="Dana Ross" size={40} tint={T.gold}/>
          <div style={{flex:1}}>
            <div style={{fontFamily:T.serif,fontSize:19,fontWeight:500}}>Latest note from Dana</div>
            <div style={{fontSize:12,color:T.ink4}}>After Tuesday's lesson · Jul 14</div></div>
          <Badge tone="gold" icon="star">New</Badge>
        </div>
        <p style={{fontSize:16,color:T.ink2,lineHeight:1.65,margin:0,fontFamily:T.serif,fontWeight:400,
          maxWidth:820}}>"Lily's chord changes are really coming together — she nailed the G to C
          transition today without looking. For this week, 10 minutes of the finger-picking
          pattern from 'Riptide' each day will set her up beautifully for our next lesson.
          She's doing great, and clearly practicing at home. Keep it up!"</p>
        <div style={{display:'flex',gap:10,marginTop:18}}>
          <Btn variant="primary" size="sm" icon="mail">Reply to Dana</Btn>
          <Btn variant="ghost" size="sm" icon="fileText" style={{color:T.ink3}}>All notes</Btn>
        </div>
      </Card>
    </div>
  </div>;
}

Object.assign(window,{ParentDash});
