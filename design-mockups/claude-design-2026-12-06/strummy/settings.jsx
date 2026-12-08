// settings.jsx — <SettingsApp tab /> — 1440x1024
const { useState:useStateSet } = React;

function SettingsNav({active,onChange}){
  const groups=[
    {label:'Workspace',items:[['billing','Billing & plan','creditCard'],
      ['members','Members','users'],['branding','Branding','palette'],
      ['integrations','Integrations','plug']]},
    {label:'Personal',items:[['profile','Profile','user'],
      ['notifs','Notifications','bell'],['security','Security','shield']]},
  ];
  return <div style={{width:248,flexShrink:0,background:T.paper,borderRight:`1px solid ${T.rule}`,
    padding:'24px 16px',overflow:'auto'}}>
    <h1 style={{fontFamily:T.serif,fontSize:24,fontWeight:500,margin:'0 8px 20px'}}>Settings</h1>
    {groups.map(g=>(
      <div key={g.label} style={{marginBottom:22}}>
        <SectionLabel style={{padding:'0 8px 8px'}}>{g.label}</SectionLabel>
        {g.items.map(([id,lb,ic])=>{const on=id===active;return(
          <button key={id} onClick={()=>onChange&&onChange(id)} style={{width:'100%',display:'flex',
            alignItems:'center',gap:11,padding:'9px 10px',border:'none',borderRadius:9,cursor:'pointer',
            background:on?T.card:'transparent',color:on?T.ink:T.ink3,fontFamily:T.sans,fontSize:14,
            fontWeight:on?600:500,textAlign:'left',marginBottom:2,
            boxShadow:on?'0 1px 2px rgba(26,22,19,.05)':'none',
            border:on?`1px solid ${T.rule}`:'1px solid transparent'}}>
            <Icon name={ic} size={17} stroke={on?2:1.7} style={{color:on?T.gold2:T.ink4}}/>{lb}
          </button>);})}
      </div>))}
  </div>;
}

function Field({label,children,hint}){
  return <div style={{marginBottom:18}}>
    <div style={{fontSize:13,fontWeight:500,color:T.ink2,marginBottom:7}}>{label}</div>
    {children}
    {hint&&<div style={{fontSize:12,color:T.ink4,marginTop:6}}>{hint}</div>}
  </div>;
}
const inputStyle={width:'100%',padding:'10px 12px',border:`1px solid ${T.rule}`,borderRadius:8,
  fontFamily:T.sans,fontSize:14,color:T.ink,background:T.card,boxSizing:'border-box'};

function BillingPane(){
  const invoices=[['#1052','Jul 1, 2026','$29.00','Paid'],['#1041','Jun 1, 2026','$29.00','Paid'],
    ['#1029','May 1, 2026','$29.00','Paid'],['#1018','Apr 1, 2026','$29.00','Paid']];
  return <div style={{display:'flex',flexDirection:'column',gap:20,maxWidth:760}}>
    <Card style={{background:T.ink,color:T.paper,borderColor:T.ink}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
        <div>
          <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}>
            <span style={{fontFamily:T.serif,fontSize:24,fontWeight:500,color:T.paper}}>Studio Pro</span>
            <span style={{background:T.gold,color:'#fff',fontSize:11,fontWeight:600,padding:'3px 9px',
              borderRadius:999,fontFamily:T.mono,letterSpacing:'0.05em'}}>ACTIVE</span>
          </div>
          <div style={{color:T.ink5,fontSize:14}}>Unlimited students · Spotify sync · Calendar · AI notes</div>
        </div>
        <div style={{textAlign:'right'}}>
          <div style={{fontFamily:T.serif,fontSize:32,fontWeight:500,color:T.paper}}>$29<span style={{fontSize:16,color:T.ink5}}>/mo</span></div>
          <div style={{fontSize:12,color:T.ink5,marginTop:2}}>Renews Aug 1, 2026</div>
        </div>
      </div>
      <div style={{display:'flex',gap:10,marginTop:20}}>
        <Btn variant="gold" size="sm">Manage plan</Btn>
        <Btn variant="ghost" size="sm" style={{color:T.ink5,border:`1px solid ${T.ink3}`}}>Cancel</Btn>
      </div>
    </Card>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
      <Card>
        <SectionLabel style={{marginBottom:12}}>Payment method</SectionLabel>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <div style={{width:44,height:30,borderRadius:6,background:T.ivory,border:`1px solid ${T.rule}`,
            display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name="creditCard" size={18} style={{color:T.ink3}}/></div>
          <div><div style={{fontSize:14,fontWeight:500}}>Visa ·· 4242</div>
            <div style={{fontSize:12,color:T.ink4}}>Expires 09/28</div></div>
          <div style={{flex:1}}/><Btn variant="outline" size="sm">Update</Btn>
        </div>
      </Card>
      <Card>
        <SectionLabel style={{marginBottom:12}}>This cycle</SectionLabel>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}>
          <div><div style={{fontFamily:T.serif,fontSize:28,fontWeight:500}}>18</div>
            <div style={{fontSize:12,color:T.ink4}}>active students</div></div>
          <div style={{textAlign:'right'}}><div style={{fontFamily:T.serif,fontSize:28,fontWeight:500}}>$0</div>
            <div style={{fontSize:12,color:T.ink4}}>overage</div></div>
        </div>
      </Card>
    </div>
    <Card pad={0}>
      <div style={{padding:'16px 20px',borderBottom:`1px solid ${T.rule}`,display:'flex',
        justifyContent:'space-between',alignItems:'center'}}>
        <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Invoice history</span>
        <Btn variant="ghost" size="sm" icon="download" style={{color:T.ink3}}>Export all</Btn>
      </div>
      {invoices.map((iv,i)=>(
        <div key={i} style={{display:'grid',gridTemplateColumns:'100px 1fr 100px 90px 40px',
          alignItems:'center',padding:'13px 20px',borderBottom:i<invoices.length-1?`1px solid ${T.rule2}`:'none'}}>
          <span style={{fontFamily:T.mono,fontSize:13,color:T.ink3}}>{iv[0]}</span>
          <span style={{fontSize:14,color:T.ink2}}>{iv[1]}</span>
          <span style={{fontFamily:T.mono,fontSize:14}}>{iv[2]}</span>
          <Badge tone="success">{iv[3]}</Badge>
          <Icon name="download" size={16} style={{color:T.ink4,cursor:'pointer',justifySelf:'end'}}/>
        </div>))}
    </Card>
  </div>;
}

function MembersPane(){
  const members=[
    {n:'Dana Ross',e:'dana@strummystudio.com',r:'Owner',tint:'#c89523'},
    {n:'Theo Park',e:'theo@strummystudio.com',r:'Teacher',tint:'#3a5a7d'},
    {n:'Ruby Nolan',e:'ruby@strummystudio.com',r:'Teacher',tint:'#3a7d3a'},
    {n:'Sam Odell',e:'sam.o@gmail.com',r:'Assistant',tint:'#8a5a3a',pending:true},
  ];
  return <div style={{maxWidth:760}}>
    <Card pad={0}>
      <div style={{padding:'16px 20px',borderBottom:`1px solid ${T.rule}`,display:'flex',
        justifyContent:'space-between',alignItems:'center'}}>
        <div><span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Team members</span>
          <span style={{fontSize:13,color:T.ink4,marginLeft:8}}>4 of 5 seats used</span></div>
        <Btn variant="primary" size="sm" icon="plus">Invite member</Btn>
      </div>
      {members.map((m,i)=>(
        <div key={i} style={{display:'flex',alignItems:'center',gap:14,padding:'14px 20px',
          borderBottom:i<members.length-1?`1px solid ${T.rule2}`:'none'}}>
          <Avatar name={m.n} size={40} tint={m.tint}/>
          <div style={{flex:1}}>
            <div style={{fontSize:14,fontWeight:500,display:'flex',alignItems:'center',gap:8}}>{m.n}
              {m.pending&&<Badge tone="warn">Pending</Badge>}</div>
            <div style={{fontSize:13,color:T.ink4}}>{m.e}</div>
          </div>
          <div style={{display:'flex',alignItems:'center',gap:6,border:`1px solid ${T.rule}`,
            borderRadius:8,padding:'6px 10px',fontSize:13,color:T.ink2}}>
            {m.r}<Icon name="chevronDown" size={14} style={{color:T.ink4}}/></div>
          <Icon name="moreH" size={18} style={{color:T.ink4,cursor:'pointer'}}/>
        </div>))}
    </Card>
  </div>;
}

function BrandingPane(){
  const [accent,setAccent]=useStateSet(T.gold);
  const swatches=[T.gold,'#3a5a7d','#3a7d3a','#8a5a3a','#6a4a8a','#b84a3a'];
  return <div style={{display:'grid',gridTemplateColumns:'1fr 340px',gap:24,maxWidth:900,alignItems:'start'}}>
    <div>
      <Card style={{marginBottom:20}}>
        <SectionLabel style={{marginBottom:14}}>Studio identity</SectionLabel>
        <Field label="Studio name"><input style={inputStyle} defaultValue="Strummy Studio"/></Field>
        <Field label="Studio logo" hint="PNG or SVG, at least 200×200px.">
          <div style={{display:'flex',alignItems:'center',gap:14}}>
            <div style={{width:56,height:56,borderRadius:12,background:T.ink,color:T.gold,
              display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name="logo" size={26}/></div>
            <Btn variant="outline" size="sm" icon="upload">Upload new</Btn>
          </div>
        </Field>
      </Card>
      <Card>
        <SectionLabel style={{marginBottom:14}}>Accent color</SectionLabel>
        <div style={{display:'flex',gap:10}}>
          {swatches.map(c=>(
            <button key={c} onClick={()=>setAccent(c)} style={{width:40,height:40,borderRadius:'50%',
              background:c,cursor:'pointer',border:accent===c?`3px solid ${T.ink}`:`3px solid transparent`,
              boxShadow:`0 0 0 1px ${T.rule}`}}/>))}
        </div>
      </Card>
    </div>
    <Card pad={0} style={{overflow:'hidden'}}>
      <div style={{padding:'10px 14px',borderBottom:`1px solid ${T.rule}`,fontSize:12,
        color:T.ink4,fontFamily:T.mono}}>PREVIEW · Student portal</div>
      <div style={{padding:24,background:T.paper}}>
        <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:18}}>
          <div style={{width:36,height:36,borderRadius:9,background:T.ink,
            display:'flex',alignItems:'center',justifyContent:'center',color:accent}}><Icon name="logo" size={18}/></div>
          <span style={{fontFamily:T.serif,fontSize:18,fontWeight:500}}>Strummy Studio</span>
        </div>
        <div style={{background:T.card,border:`1px solid ${T.rule}`,borderRadius:10,padding:16}}>
          <div style={{fontSize:14,fontWeight:600,marginBottom:4}}>Welcome back, Maya</div>
          <div style={{fontSize:13,color:T.ink4,marginBottom:14}}>You have a lesson Tuesday at 4:00 PM.</div>
          <button style={{background:accent,color:'#fff',border:'none',borderRadius:8,
            padding:'9px 16px',fontFamily:T.sans,fontSize:13,fontWeight:600}}>Log practice</button>
        </div>
      </div>
    </Card>
  </div>;
}

function IntegrationsPane(){
  const apps=[
    {n:'Spotify',d:'Pull song libraries and build repertoire playlists.',ic:'music',on:true,tint:'#3a7d3a'},
    {n:'Google Calendar',d:'Two-way sync of lesson schedule and availability.',ic:'calendar',on:true,tint:'#3a5a7d'},
    {n:'Stripe',d:'Collect tuition and automate monthly invoices.',ic:'creditCard',on:true,tint:'#6a4a8a'},
    {n:'Zoom',d:'One-click video rooms for remote lessons.',ic:'play',on:false,tint:'#3a5a7d'},
    {n:'Notion',d:'Export lesson notes to a shared workspace.',ic:'fileText',on:false,tint:'#8a5a3a'},
    {n:'Mailchimp',d:'Sync students into email campaigns.',ic:'mail',on:false,tint:'#c89523'},
  ];
  return <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,maxWidth:820}}>
    {apps.map((a,i)=>(
      <Card key={i}>
        <div style={{display:'flex',alignItems:'flex-start',gap:14}}>
          <div style={{width:44,height:44,borderRadius:10,flexShrink:0,background:`${a.tint}1a`,
            color:a.tint,display:'flex',alignItems:'center',justifyContent:'center'}}><Icon name={a.ic} size={22}/></div>
          <div style={{flex:1}}>
            <div style={{display:'flex',alignItems:'center',gap:8}}>
              <span style={{fontSize:15,fontWeight:600}}>{a.n}</span>
              {a.on&&<Badge tone="success" icon="check">Connected</Badge>}
            </div>
            <div style={{fontSize:13,color:T.ink4,lineHeight:1.5,marginTop:4}}>{a.d}</div>
          </div>
        </div>
        <div style={{marginTop:14,display:'flex',justifyContent:'flex-end'}}>
          {a.on?<Btn variant="outline" size="sm">Manage</Btn>:<Btn variant="primary" size="sm" icon="link">Connect</Btn>}
        </div>
      </Card>))}
  </div>;
}

const PANE_TITLES={billing:'Billing & plan',members:'Members',branding:'Branding',
  integrations:'Integrations',profile:'Profile',notifs:'Notifications',security:'Security'};

function SettingsApp({tab='billing',width=1440,height=1024}){
  const [active,setActive]=useStateSet(tab);
  return <div style={{width,height,display:'flex',background:T.ivory,fontFamily:T.sans,
    color:T.ink,overflow:'hidden'}}>
    <NavRail active="home"/>
    <SettingsNav active={active} onChange={setActive}/>
    <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>
      <div style={{height:64,flexShrink:0,borderBottom:`1px solid ${T.rule}`,background:T.paper,
        display:'flex',alignItems:'center',padding:'0 32px'}}>
        <div>
          <h2 style={{fontFamily:T.serif,fontSize:22,fontWeight:500,margin:0}}>{PANE_TITLES[active]}</h2>
          <div style={{fontSize:13,color:T.ink4,marginTop:2}}>Manage your studio workspace</div>
        </div>
        <div style={{flex:1}}/>
        <Btn variant="ghost" size="sm" style={{color:T.ink4,marginRight:8}}>Discard</Btn>
        <Btn variant="primary" size="sm" icon="check">Save changes</Btn>
      </div>
      <div style={{flex:1,overflow:'auto',padding:'28px 32px'}}>
        {active==='billing'&&<BillingPane/>}
        {active==='members'&&<MembersPane/>}
        {active==='branding'&&<BrandingPane/>}
        {active==='integrations'&&<IntegrationsPane/>}
        {!['billing','members','branding','integrations'].includes(active)&&
          <div style={{color:T.ink4,fontSize:15,padding:40,textAlign:'center'}}>
            <Icon name="settings" size={32} style={{color:T.ink5}}/>
            <div style={{marginTop:12}}>The {PANE_TITLES[active]} pane lives here.</div></div>}
      </div>
    </div>
  </div>;
}

Object.assign(window,{SettingsApp});
