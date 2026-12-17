// notifications.jsx — <NotificationsPane /> (1440x1024) + <NotificationsPaneMobile /> (390x844)
const { useState:useStateN } = React;

const FEED=[
  {id:1,cat:'Practice',ic:'flame',tone:'gold',who:'Maya Chen',
    t:'logged 45 min of practice',s:'Scales + "Landslide"',w:'12m ago',unread:true},
  {id:2,cat:'Billing',ic:'dollar',tone:'success',who:'Theo Brooks',
    t:'paid invoice #1052',s:'$180.00 · Visa ·· 4242',w:'40m ago',unread:true},
  {id:3,cat:'Practice',ic:'music',tone:'info',who:'Lily Park',
    t:'requested a new song',s:'"Riptide" — Vance Joy',w:'1h ago',unread:true,action:true},
  {id:4,cat:'System',ic:'calendar',tone:'info',who:'Google Calendar',
    t:'synced 3 lessons for next week',s:'Tue, Wed, Fri',w:'2h ago'},
  {id:5,cat:'Practice',ic:'star',tone:'gold',who:'Marcus Reed',
    t:'marked "Wonderwall" performance-ready',s:'Moved out of polishing',w:'3h ago'},
  {id:6,cat:'Billing',ic:'alertTriangle',tone:'danger',who:'Invoice #1042',
    t:'is now 9 days overdue',s:'Marcus Reed · $180.00',w:'5h ago',action:true},
  {id:7,cat:'System',ic:'plug',tone:'info',who:'Spotify',
    t:'connection refreshed',s:'Library re-imported · 214 tracks',w:'Yesterday'},
  {id:8,cat:'Practice',ic:'flame',tone:'gold',who:'Ava Singh',
    t:'hit a 30-day practice streak',s:'Longest in your studio',w:'Yesterday'},
  {id:9,cat:'Billing',ic:'dollar',tone:'success',who:'Noah Kim',
    t:'paid invoice #1050',s:'$180.00 · auto-pay',w:'Yesterday'},
];
const FILTERS=['All','Practice','Billing','System'];

function toneCol(tone){return {gold:[T.goldTint,T.gold2],success:[T.successTint,T.success],
  danger:[T.dangerTint,T.danger],info:[T.infoTint,T.info]}[tone]||[T.ivory,T.ink3];}

function FeedRow({n,compact}){
  const [bg,fg]=toneCol(n.tone);
  return <div style={{display:'flex',gap:14,padding:compact?'14px 16px':'16px 22px',
    borderBottom:`1px solid ${T.rule2}`,background:n.unread?'rgba(200,149,35,0.035)':'transparent',
    position:'relative'}}>
    {n.unread&&<div style={{position:'absolute',left:0,top:0,bottom:0,width:3,background:T.gold}}/>}
    <div style={{width:38,height:38,borderRadius:10,flexShrink:0,background:bg,color:fg,
      display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name={n.ic} size={19} stroke={2}/></div>
    <div style={{flex:1,minWidth:0}}>
      <div style={{fontSize:14,color:T.ink2,lineHeight:1.45}}>
        <span style={{fontWeight:600,color:T.ink}}>{n.who}</span> {n.t}</div>
      <div style={{fontSize:13,color:T.ink4,marginTop:2}}>{n.s}</div>
      {n.action&&<div style={{display:'flex',gap:8,marginTop:10}}>
        <Btn variant={n.tone==='danger'?'danger':'primary'} size="sm">
          {n.tone==='danger'?'Send reminder':'Add to repertoire'}</Btn>
        <Btn variant="ghost" size="sm" style={{color:T.ink4}}>Dismiss</Btn></div>}
    </div>
    <span style={{fontSize:12,color:T.ink4,fontFamily:T.mono,whiteSpace:'nowrap'}}>{n.w}</span>
  </div>;
}

function FilterBar({active,onChange}){
  const counts={All:FEED.length,Practice:FEED.filter(f=>f.cat==='Practice').length,
    Billing:FEED.filter(f=>f.cat==='Billing').length,System:FEED.filter(f=>f.cat==='System').length};
  return <div style={{display:'flex',gap:8}}>
    {FILTERS.map(f=>{const on=f===active;return(
      <button key={f} onClick={()=>onChange(f)} style={{display:'flex',alignItems:'center',gap:7,
        padding:'7px 13px',borderRadius:999,cursor:'pointer',fontFamily:T.sans,fontSize:13,fontWeight:500,
        border:`1px solid ${on?T.ink:T.rule}`,background:on?T.ink:T.card,color:on?T.paper:T.ink3}}>
        {f}<span style={{fontFamily:T.mono,fontSize:11,color:on?T.gold:T.ink4}}>{counts[f]}</span>
      </button>);})}
  </div>;
}

function DigestRail(){
  const alerts=[
    {ic:'alertTriangle',tone:'danger',t:'1 overdue invoice',s:'Marcus Reed · $180'},
    {ic:'flame',tone:'danger',t:'2 students went quiet',s:'No practice in 7+ days'},
    {ic:'music',tone:'info',t:'1 song request',s:'Lily P. — "Riptide"'},
  ];
  const wins=[
    {ic:'dollar',t:'$540 collected today',tone:'success'},
    {ic:'star',t:'3 songs mastered',tone:'gold'},
    {ic:'flame',t:'Ava hit a 30-day streak',tone:'gold'},
  ];
  return <div style={{width:320,flexShrink:0,borderLeft:`1px solid ${T.rule}`,background:T.paper,
    padding:24,overflow:'auto'}}>
    <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
      <Icon name="sparkles" size={18} style={{color:T.gold2}}/>
      <span style={{fontFamily:T.serif,fontSize:19,fontWeight:500}}>Daily digest</span></div>
    <div style={{fontSize:13,color:T.ink4,marginBottom:20}}>Friday, July 18</div>
    <SectionLabel style={{marginBottom:10,color:T.danger}}>Needs you</SectionLabel>
    <div style={{display:'flex',flexDirection:'column',gap:10,marginBottom:24}}>
      {alerts.map((a,i)=>{const [bg,fg]=toneCol(a.tone);return(
        <div key={i} style={{display:'flex',gap:12,background:T.card,border:`1px solid ${T.rule}`,
          borderRadius:10,padding:'12px 14px'}}>
          <div style={{width:32,height:32,borderRadius:8,flexShrink:0,background:bg,color:fg,
            display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name={a.ic} size={16} stroke={2}/></div>
          <div><div style={{fontSize:13,fontWeight:600,color:T.ink}}>{a.t}</div>
            <div style={{fontSize:12,color:T.ink4}}>{a.s}</div></div>
        </div>);})}
    </div>
    <SectionLabel style={{marginBottom:10,color:T.success}}>Today's wins</SectionLabel>
    <Card pad={16}>
      {wins.map((w,i)=>{const [bg,fg]=toneCol(w.tone);return(
        <div key={i} style={{display:'flex',alignItems:'center',gap:11,
          padding:'8px 0',borderBottom:i<wins.length-1?`1px solid ${T.rule2}`:'none'}}>
          <div style={{width:28,height:28,borderRadius:7,background:bg,color:fg,flexShrink:0,
            display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name={w.ic} size={15} stroke={2}/></div>
          <span style={{fontSize:13,color:T.ink2}}>{w.t}</span>
        </div>);})}
    </Card>
  </div>;
}

function NotificationsPane({width=1440,height=1024}){
  const [f,setF]=useStateN('All');
  const rows=f==='All'?FEED:FEED.filter(n=>n.cat===f);
  return <div style={{width,height,display:'flex',background:T.ivory,fontFamily:T.sans,
    color:T.ink,overflow:'hidden'}}>
    <NavRail active="notifications"/>
    <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
      <div style={{flexShrink:0,borderBottom:`1px solid ${T.rule}`,background:T.paper,padding:'20px 28px'}}>
        <div style={{display:'flex',alignItems:'center',marginBottom:16}}>
          <h1 style={{fontFamily:T.serif,fontSize:26,fontWeight:500,margin:0}}>Notifications</h1>
          <span style={{marginLeft:12}}><Badge tone="gold">3 unread</Badge></span>
          <div style={{flex:1}}/>
          <Btn variant="ghost" size="sm" icon="check" style={{color:T.ink3}}>Mark all read</Btn>
        </div>
        <FilterBar active={f} onChange={setF}/>
      </div>
      <div style={{flex:1,overflow:'auto'}}>{rows.map(n=><FeedRow key={n.id} n={n}/>)}</div>
    </div>
    <DigestRail/>
  </div>;
}

function NotificationsPaneMobile({width=390,height=844}){
  const [f,setF]=useStateN('All');
  const rows=f==='All'?FEED:FEED.filter(n=>n.cat===f);
  return <div style={{width,height,display:'flex',flexDirection:'column',background:T.ivory,
    fontFamily:T.sans,color:T.ink,overflow:'hidden'}}>
    <div style={{flexShrink:0,background:T.paper,borderBottom:`1px solid ${T.rule}`,
      padding:'52px 18px 0'}}>
      <div style={{display:'flex',alignItems:'center',marginBottom:14}}>
        <h1 style={{fontFamily:T.serif,fontSize:24,fontWeight:500,margin:0}}>Activity</h1>
        <div style={{flex:1}}/>
        <div style={{width:38,height:38,borderRadius:10,background:T.card,border:`1px solid ${T.rule}`,
          display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name="check" size={18} style={{color:T.ink3}}/></div>
      </div>
      <div style={{display:'flex',gap:7,overflowX:'auto',paddingBottom:14}}>
        {FILTERS.map(x=>{const on=x===f;return(
          <button key={x} onClick={()=>setF(x)} style={{padding:'7px 14px',borderRadius:999,
            cursor:'pointer',fontFamily:T.sans,fontSize:13,fontWeight:500,whiteSpace:'nowrap',
            border:`1px solid ${on?T.ink:T.rule}`,background:on?T.ink:T.card,color:on?T.paper:T.ink3}}>{x}</button>);})}
      </div>
    </div>
    {/* digest summary card */}
    <div style={{padding:'14px 16px 4px'}}>
      <div style={{background:T.ink,borderRadius:14,padding:'16px 18px',color:T.paper}}>
        <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:10}}>
          <Icon name="sparkles" size={16} style={{color:T.gold}}/>
          <span style={{fontFamily:T.serif,fontSize:16,fontWeight:500,color:T.paper}}>Daily digest</span></div>
        <div style={{display:'flex',gap:10}}>
          <div style={{flex:1}}><div style={{fontFamily:T.serif,fontSize:22,color:T.gold}}>2</div>
            <div style={{fontSize:11,color:T.ink5}}>need you</div></div>
          <div style={{flex:1}}><div style={{fontFamily:T.serif,fontSize:22,color:T.paper}}>$540</div>
            <div style={{fontSize:11,color:T.ink5}}>collected</div></div>
          <div style={{flex:1}}><div style={{fontFamily:T.serif,fontSize:22,color:T.paper}}>3</div>
            <div style={{fontSize:11,color:T.ink5}}>mastered</div></div>
        </div>
      </div>
    </div>
    <div style={{flex:1,overflow:'auto'}}>{rows.map(n=><FeedRow key={n.id} n={n} compact/>)}</div>
    <div style={{flexShrink:0,height:56,borderTop:`1px solid ${T.rule}`,background:T.paper,
      display:'flex',alignItems:'center',justifyContent:'space-around',paddingBottom:8}}>
      {[['home',0],['users',0],['inbox',1],['calendar',0]].map(([ic,on],i)=>(
        <Icon key={i} name={ic} size={22} stroke={on?2.2:1.7} style={{color:on?T.ink:T.ink4}}/>))}
    </div>
  </div>;
}

Object.assign(window,{NotificationsPane,NotificationsPaneMobile});
