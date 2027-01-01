// student-detail.jsx — <StudentDetail studentId width height />
// Two states via studentId: 'healthy' (Maya Chen) and 'atrisk' (Marcus Reed).
const { useState:useStateSD } = React;

// Teacher app left icon rail — reused by settings / notifications / states.
function NavRail({active='students'}){
  const items=[['home','Home'],['users','Students'],['calendar','Schedule'],
    ['music','Repertoire'],['inbox','Notifications'],['chart','Reports']];
  const map={home:'home',students:'users',schedule:'calendar',repertoire:'music',
    notifications:'inbox',reports:'chart'};
  return <div style={{width:64,flexShrink:0,background:T.paper,borderRight:`1px solid ${T.rule}`,
    display:'flex',flexDirection:'column',alignItems:'center',padding:'16px 0',gap:4}}>
    <div style={{width:36,height:36,borderRadius:9,background:T.ink,color:T.gold,
      display:'flex',alignItems:'center',justifyContent:'center',marginBottom:14}}>
      <Icon name="logo" size={20} stroke={2}/></div>
    {items.map(([ic,lb])=>{const on=map[active]===ic;return(
      <div key={lb} title={lb} style={{width:44,height:44,borderRadius:10,display:'flex',
        alignItems:'center',justifyContent:'center',cursor:'pointer',
        color:on?T.ink:T.ink4,background:on?T.card:'transparent',
        border:on?`1px solid ${T.rule}`:'1px solid transparent',
        boxShadow:on?'0 1px 2px rgba(26,22,19,.04)':'none'}}>
        <Icon name={ic} size={20} stroke={on?2:1.7}/></div>);})}
    <div style={{flex:1}}/>
    <div style={{marginBottom:6}}><Avatar name="Dana Ross" size={34}/></div>
  </div>;
}

const SD={
  healthy:{name:'Maya Chen',instr:'Acoustic Guitar',level:'Intermediate',since:'Mar 2024',
    email:'maya.chen@gmail.com',phone:'(415) 555-0182',tint:'#3a7d3a',risk:false,
    stats:[{l:'Practice streak',v:'23',u:'days',ic:'flame',tone:'gold'},
      {l:'Attendance',v:'96%',u:'last 12',ic:'checkCircle',tone:'success'},
      {l:'Repertoire',v:'14',u:'songs',ic:'music',tone:'neutral'},
      {l:'Balance',v:'$0',u:'paid up',ic:'dollar',tone:'success'}],
    spark:[20,35,30,45,40,55,50,60,58,70,65,80],
    next:'Tue · Jul 21 · 4:00 PM'},
  atrisk:{name:'Marcus Reed',instr:'Electric Guitar',level:'Beginner',since:'Jan 2025',
    email:'m.reed@outlook.com',phone:'(415) 555-0447',tint:'#b84a3a',risk:true,
    stats:[{l:'Last practiced',v:'12',u:'days ago',ic:'flame',tone:'danger'},
      {l:'Attendance',v:'62%',u:'last 12',ic:'alertTriangle',tone:'danger'},
      {l:'Repertoire',v:'3',u:'songs',ic:'music',tone:'neutral'},
      {l:'Balance',v:'$180',u:'9d overdue',ic:'dollar',tone:'danger'}],
    spark:[40,30,35,20,25,10,8,5,4,0,0,0],
    next:'Not scheduled'},
};

function StatTile({s}){
  const dg=s.tone==='danger';
  return <div style={{flex:1,background:dg?T.dangerTint:T.card,
    border:`1px solid ${dg?'#eccbc4':T.rule}`,borderRadius:12,padding:'16px 18px'}}>
    <div style={{display:'flex',alignItems:'center',gap:8,color:dg?T.danger:T.ink4,marginBottom:10}}>
      <Icon name={s.ic} size={16} stroke={2}/>
      <span style={{fontFamily:T.mono,fontSize:11,letterSpacing:'0.1em',textTransform:'uppercase'}}>{s.l}</span>
    </div>
    <div style={{display:'flex',alignItems:'baseline',gap:6}}>
      <span style={{fontFamily:T.serif,fontSize:32,fontWeight:500,letterSpacing:'-0.02em',
        color:dg?T.danger:T.ink}}>{s.v}</span>
      <span style={{fontSize:13,color:dg?T.danger:T.ink4}}>{s.u}</span>
    </div>
  </div>;
}

function OverviewTab({d}){
  const notes=[
    {t:'Left-hand muting is much cleaner this week — keep it up.',w:'2 days ago',pin:true},
    {t:'Struggling with the F barre transition; assigned the 1-minute changes drill.',w:'1 week ago'},
    {t:'Wants to learn "Blackbird" next — great fingerstyle goal.',w:'2 weeks ago'},
  ];
  const acts=d.risk?[
    {ic:'alertTriangle',t:'No practice logged',s:'12 days of silence',w:'ongoing',tone:'danger'},
    {ic:'x',t:'Missed lesson',s:'Jul 8 · no-show',w:'10 days ago',tone:'danger'},
    {ic:'dollar',t:'Invoice overdue',s:'#1042 · $180',w:'9 days ago',tone:'danger'},
  ]:[
    {ic:'flame',t:'Logged 45 min practice',s:'Scales + "Landslide"',w:'today',tone:'gold'},
    {ic:'checkCircle',t:'Lesson completed',s:'Chord transitions',w:'2 days ago',tone:'success'},
    {ic:'star',t:'Marked "Wonderwall" polished',s:'Moved to performance-ready',w:'4 days ago',tone:'gold'},
    {ic:'dollar',t:'Invoice paid',s:'#1051 · $180',w:'1 week ago',tone:'success'},
  ];
  return <div style={{display:'grid',gridTemplateColumns:'1.6fr 1fr',gap:20}}>
    <div style={{display:'flex',flexDirection:'column',gap:20}}>
      <Card>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
          <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Practice minutes</span>
          <Badge tone={d.risk?'danger':'success'} icon={d.risk?'trendingDown':'trendingUp'}>
            {d.risk?'-84% vs prior':'+22% vs prior'}</Badge>
        </div>
        <div style={{display:'flex',alignItems:'flex-end',gap:20}}>
          <div>
            <div style={{fontFamily:T.serif,fontSize:40,fontWeight:500,lineHeight:1,
              color:d.risk?T.danger:T.ink}}>{d.risk?'0':'312'}</div>
            <div style={{fontSize:12,color:T.ink4,marginTop:4}}>min this week</div>
          </div>
          <div style={{flex:1}}><Spark data={d.spark} color={d.risk?T.danger:T.gold} w={340} h={64}/></div>
        </div>
      </Card>
      <Card pad={0}>
        <div style={{padding:'16px 20px',borderBottom:`1px solid ${T.rule}`}}>
          <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Recent activity</span></div>
        <div>{acts.map((a,i)=>(
          <div key={i} style={{display:'flex',gap:14,padding:'14px 20px',
            borderBottom:i<acts.length-1?`1px solid ${T.rule2}`:'none'}}>
            <div style={{width:34,height:34,borderRadius:9,flexShrink:0,display:'flex',
              alignItems:'center',justifyContent:'center',
              background:a.tone==='danger'?T.dangerTint:a.tone==='success'?T.successTint:T.goldTint,
              color:a.tone==='danger'?T.danger:a.tone==='success'?T.success:T.gold2}}>
              <Icon name={a.ic} size={17} stroke={2}/></div>
            <div style={{flex:1}}>
              <div style={{fontSize:14,fontWeight:500,color:T.ink}}>{a.t}</div>
              <div style={{fontSize:13,color:T.ink4}}>{a.s}</div>
            </div>
            <span style={{fontSize:12,color:T.ink4,fontFamily:T.mono}}>{a.w}</span>
          </div>))}</div>
      </Card>
    </div>
    <div style={{display:'flex',flexDirection:'column',gap:20}}>
      <Card style={{background:d.risk?T.dangerTint:T.goldTint,borderColor:d.risk?'#eccbc4':'#f0e2b8'}}>
        <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8,
          color:d.risk?T.danger:T.gold2}}>
          <Icon name="calendar" size={16} stroke={2}/>
          <SectionLabel style={{color:'inherit'}}>Next lesson</SectionLabel></div>
        <div style={{fontFamily:T.serif,fontSize:20,fontWeight:500,color:d.risk?T.danger:T.ink}}>{d.next}</div>
        {d.risk?<Btn variant="danger" size="sm" icon="calendar" style={{marginTop:14}}>Reschedule now</Btn>
          :<div style={{fontSize:13,color:T.ink3,marginTop:6}}>Weekly · 45 min · Studio A</div>}
      </Card>
      <Card pad={0}>
        <div style={{padding:'16px 20px',borderBottom:`1px solid ${T.rule}`,display:'flex',
          justifyContent:'space-between',alignItems:'center'}}>
          <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Teacher notes</span>
          <Icon name="edit" size={16} stroke={2} style={{color:T.ink4,cursor:'pointer'}}/></div>
        <div>{notes.map((n,i)=>(
          <div key={i} style={{padding:'14px 20px',borderBottom:i<notes.length-1?`1px solid ${T.rule2}`:'none'}}>
            {n.pin&&<Badge tone="gold" icon="star" style={{marginBottom:8}}>Pinned</Badge>}
            <div style={{fontSize:14,color:T.ink2,lineHeight:1.5}}>{n.t}</div>
            <div style={{fontSize:12,color:T.ink4,marginTop:6,fontFamily:T.mono}}>{n.w}</div>
          </div>))}</div>
      </Card>
    </div>
  </div>;
}

function LessonsTab({d}){
  const rows=d.risk?[
    {date:'Jul 21',time:'—',topic:'Unscheduled',st:'Needs booking',tone:'danger'},
    {date:'Jul 08',time:'4:00 PM',topic:'Power chords',st:'No-show',tone:'danger'},
    {date:'Jul 01',time:'4:00 PM',topic:'Open chords review',st:'Completed',tone:'success'},
    {date:'Jun 24',time:'4:00 PM',topic:'First lesson',st:'Completed',tone:'success'},
  ]:[
    {date:'Jul 21',time:'4:00 PM',topic:'Fingerstyle intro',st:'Upcoming',tone:'info'},
    {date:'Jul 14',time:'4:00 PM',topic:'Chord transitions',st:'Completed',tone:'success'},
    {date:'Jul 07',time:'4:00 PM',topic:'Barre chords',st:'Completed',tone:'success'},
    {date:'Jun 30',time:'4:00 PM',topic:'Strumming patterns',st:'Completed',tone:'success'},
    {date:'Jun 23',time:'4:00 PM',topic:'"Wonderwall" workup',st:'Completed',tone:'success'},
  ];
  return <Card pad={0}>
    <div style={{display:'grid',gridTemplateColumns:'120px 100px 1fr 140px',padding:'12px 20px',
      borderBottom:`1px solid ${T.rule}`,fontFamily:T.mono,fontSize:11,letterSpacing:'0.1em',
      textTransform:'uppercase',color:T.ink4}}>
      <span>Date</span><span>Time</span><span>Focus</span><span>Status</span></div>
    {rows.map((r,i)=>(
      <div key={i} style={{display:'grid',gridTemplateColumns:'120px 100px 1fr 140px',
        padding:'15px 20px',borderBottom:i<rows.length-1?`1px solid ${T.rule2}`:'none',
        alignItems:'center'}}>
        <span style={{fontFamily:T.serif,fontSize:15,fontWeight:500}}>{r.date}</span>
        <span style={{fontSize:13,color:T.ink3}}>{r.time}</span>
        <span style={{fontSize:14,color:T.ink2}}>{r.topic}</span>
        <span><Badge tone={r.tone}>{r.st}</Badge></span>
      </div>))}
  </Card>;
}

function RepertoireTab({d}){
  const songs=d.risk?[
    {t:'Smoke on the Water',a:'Deep Purple',p:70,st:'Learning'},
    {t:'Seven Nation Army',a:'The White Stripes',p:40,st:'Learning'},
    {t:'Come As You Are',a:'Nirvana',p:20,st:'Learning'},
  ]:[
    {t:'Wonderwall',a:'Oasis',p:100,st:'Performance'},
    {t:'Landslide',a:'Fleetwood Mac',p:85,st:'Polishing'},
    {t:'Blackbird',a:'The Beatles',p:45,st:'Learning'},
    {t:'Hotel California',a:'Eagles',p:60,st:'Polishing'},
    {t:'Tears in Heaven',a:'Eric Clapton',p:30,st:'Learning'},
    {t:'Dust in the Wind',a:'Kansas',p:100,st:'Performance'},
  ];
  return <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16}}>
    {songs.map((s,i)=>(
      <Card key={i}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:14}}>
          <div style={{width:40,height:40,borderRadius:9,background:T.ink,color:T.gold,
            display:'flex',alignItems:'center',justifyContent:'center'}}>
            <Icon name="music" size={19}/></div>
          <Badge tone={s.st==='Performance'?'success':s.st==='Polishing'?'gold':'neutral'}>{s.st}</Badge>
        </div>
        <div style={{fontFamily:T.serif,fontSize:17,fontWeight:500,marginBottom:2}}>{s.t}</div>
        <div style={{fontSize:13,color:T.ink4,marginBottom:14}}>{s.a}</div>
        <Progress value={s.p} tone={s.p===100?'success':'gold'}/>
        <div style={{fontFamily:T.mono,fontSize:11,color:T.ink4,marginTop:6}}>{s.p}% mastered</div>
      </Card>))}
  </div>;
}

function PracticeTab({d}){
  const days=d.risk
    ?[{l:'M',v:15},{l:'T',v:0,danger:true},{l:'W',v:0,danger:true},{l:'T',v:0,danger:true},
      {l:'F',v:0,danger:true},{l:'S',v:0,danger:true},{l:'S',v:0,danger:true},
      {l:'M',v:0,danger:true},{l:'T',v:0,danger:true},{l:'W',v:0,danger:true},
      {l:'T',v:0,danger:true},{l:'F',v:0,danger:true},{l:'S',v:0,danger:true},{l:'S',v:0,danger:true}]
    :[{l:'M',v:30},{l:'T',v:45},{l:'W',v:25},{l:'T',v:50},{l:'F',v:40},{l:'S',v:60},{l:'S',v:35},
      {l:'M',v:45},{l:'T',v:40},{l:'W',v:55},{l:'T',v:30},{l:'F',v:50},{l:'S',v:65},{l:'S',v:42}];
  const log=d.risk?[
    {t:'No practice logged',s:'—',w:'Jul 6 – 18',min:0},
    {t:'Scales warm-up',s:'C major pentatonic',w:'Jul 5',min:15},
  ]:[
    {t:'Full session',s:'Scales · "Landslide" · transitions',w:'Today',min:45},
    {t:'Song work',s:'"Blackbird" fingerpicking',w:'Yesterday',min:35},
    {t:'Technique',s:'1-minute changes drill',w:'Jul 16',min:25},
    {t:'Full session',s:'Warm-up · "Hotel California" solo',w:'Jul 15',min:50},
  ];
  return <div style={{display:'flex',flexDirection:'column',gap:20}}>
    <Card>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:18}}>
        <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Last 14 days</span>
        <Badge tone="neutral">Goal · 30 min/day</Badge>
      </div>
      <BarChart data={days} height={160} goal={30} tone={d.risk?'danger':'gold'}/>
    </Card>
    <Card pad={0}>
      {log.map((r,i)=>(
        <div key={i} style={{display:'flex',alignItems:'center',gap:14,padding:'15px 20px',
          borderBottom:i<log.length-1?`1px solid ${T.rule2}`:'none'}}>
          <div style={{width:52,textAlign:'center'}}>
            <div style={{fontFamily:T.serif,fontSize:22,fontWeight:500,
              color:r.min===0?T.ink5:T.ink}}>{r.min}</div>
            <div style={{fontFamily:T.mono,fontSize:9,color:T.ink4}}>MIN</div>
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:14,fontWeight:500,color:r.min===0?T.ink4:T.ink}}>{r.t}</div>
            <div style={{fontSize:13,color:T.ink4}}>{r.s}</div>
          </div>
          <span style={{fontSize:12,color:T.ink4,fontFamily:T.mono}}>{r.w}</span>
        </div>))}
    </Card>
  </div>;
}

function StudentDetail({studentId='healthy',width=1440,height=1400}){
  const d=SD[studentId]||SD.healthy;
  const [tab,setTab]=useStateSD('overview');
  const tabs=[{id:'overview',label:'Overview'},{id:'lessons',label:'Lessons'},
    {id:'repertoire',label:'Repertoire',count:d.risk?3:14},{id:'practice',label:'Practice Log'}];
  return <div style={{width,height,display:'flex',background:T.ivory,fontFamily:T.sans,
    color:T.ink,overflow:'hidden'}}>
    <NavRail active="students"/>
    <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'auto'}}>
      {/* topbar */}
      <div style={{height:56,flexShrink:0,borderBottom:`1px solid ${T.rule}`,background:T.paper,
        display:'flex',alignItems:'center',gap:8,padding:'0 24px'}}>
        <Icon name="chevronLeft" size={18} style={{color:T.ink4,cursor:'pointer'}}/>
        <span style={{fontSize:13,color:T.ink4}}>Students</span>
        <Icon name="chevronRight" size={14} style={{color:T.ink5}}/>
        <span style={{fontSize:13,fontWeight:500}}>{d.name}</span>
        <div style={{flex:1}}/>
        <Icon name="search" size={18} style={{color:T.ink4,cursor:'pointer'}}/>
        <Icon name="bell" size={18} style={{color:T.ink4,cursor:'pointer'}}/>
      </div>
      <div style={{padding:'28px 32px',display:'flex',flexDirection:'column',gap:24}}>
        {/* header */}
        <div style={{display:'flex',alignItems:'flex-start',gap:20}}>
          <Avatar name={d.name} size={72} tint={d.tint} ring={T.card}/>
          <div style={{flex:1}}>
            <div style={{display:'flex',alignItems:'center',gap:12}}>
              <h1 style={{fontFamily:T.serif,fontSize:34,fontWeight:500,letterSpacing:'-0.02em',margin:0}}>{d.name}</h1>
              {d.risk?<Badge tone="danger" icon="alertTriangle">At risk</Badge>
                :<Badge tone="success" icon="checkCircle">On track</Badge>}
            </div>
            <div style={{display:'flex',alignItems:'center',gap:16,marginTop:8,color:T.ink3,fontSize:14}}>
              <span style={{display:'flex',alignItems:'center',gap:6}}><Icon name="music" size={15}/>{d.instr} · {d.level}</span>
              <span style={{display:'flex',alignItems:'center',gap:6}}><Icon name="calendar" size={15}/>Since {d.since}</span>
              <span style={{display:'flex',alignItems:'center',gap:6}}><Icon name="mail" size={15}/>{d.email}</span>
              <span style={{display:'flex',alignItems:'center',gap:6}}><Icon name="phone" size={15}/>{d.phone}</span>
            </div>
          </div>
          <div style={{display:'flex',gap:10}}>
            <Btn variant="outline" icon="mail">Message</Btn>
            <Btn variant={d.risk?'danger':'primary'} icon="calendar">Schedule lesson</Btn>
          </div>
        </div>
        {d.risk&&<div style={{display:'flex',alignItems:'center',gap:12,background:T.dangerTint,
          border:`1px solid #eccbc4`,borderRadius:12,padding:'14px 18px'}}>
          <Icon name="alertTriangle" size={20} stroke={2} style={{color:T.danger}}/>
          <div style={{flex:1}}>
            <span style={{fontWeight:600,color:T.danger}}>Needs attention · </span>
            <span style={{color:T.ink2,fontSize:14}}>Hasn't practiced in 12 days, missed the Jul 8 lesson, and invoice #1042 is 9 days overdue.</span>
          </div>
          <Btn variant="danger" size="sm">Reach out</Btn>
        </div>}
        {/* stats */}
        <div style={{display:'flex',gap:16}}>{d.stats.map((s,i)=><StatTile key={i} s={s}/>)}</div>
        {/* tabs */}
        <div style={{marginTop:4}}><Tabs tabs={tabs} active={tab} onChange={setTab}/></div>
        <div>
          {tab==='overview'&&<OverviewTab d={d}/>}
          {tab==='lessons'&&<LessonsTab d={d}/>}
          {tab==='repertoire'&&<RepertoireTab d={d}/>}
          {tab==='practice'&&<PracticeTab d={d}/>}
        </div>
      </div>
    </div>
  </div>;
}

Object.assign(window,{StudentDetail,NavRail});
