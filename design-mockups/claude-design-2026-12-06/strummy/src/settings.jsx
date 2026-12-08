// Settings — studio admin. Tabs: Studio · Members · Billing · Branding · Integrations.
// One frame per tab. Default visible tab = Billing (most-asked-about).

const SettingsApp = ({ width = 1440, height = 1024, tab: initialTab = 'billing' } = {}) => {
  const [tab, setTab] = React.useState(initialTab);
  const tabs = [
    ['studio','Studio info','Name, hours, contact'],
    ['members','Members','Teachers, students, roles'],
    ['billing','Billing','Plan, invoices, payouts'],
    ['branding','Branding','Logo, colors, email'],
    ['integrations','Integrations','Spotify, calendar, Stripe'],
  ];

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex', background:'var(--ivory)',
      color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      <SidebarNav active="home"/>
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant="admin"/>
        <div style={{ flex:1, overflow:'hidden', display:'grid', gridTemplateColumns:'280px 1fr' }}>
          {/* settings left rail */}
          <div style={{ borderRight:'1px solid var(--rule)', padding:'28px 18px', background:'var(--paper)' }}>
            <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:4, paddingLeft:10 }}>Account</div>
            <h2 style={{ margin:'0 0 22px', padding:'0 10px', fontFamily:'var(--serif)', fontWeight:400, fontSize:28, letterSpacing:'-0.02em' }}>Settings</h2>
            {tabs.map(([k,label,sub])=>(
              <div key={k} onClick={()=>setTab(k)} style={{
                padding:'10px 12px', borderRadius:8, marginBottom:2,
                cursor:'pointer',
                background: tab===k ? 'var(--card)' : 'transparent',
                border: tab===k ? '1px solid var(--rule)' : '1px solid transparent',
              }}>
                <div style={{ fontSize:14, fontWeight: tab===k?500:400, color: tab===k?'var(--ink)':'var(--ink-2)' }}>{label}</div>
                <div style={{ fontSize:11, color:'var(--ink-4)', fontFamily:'var(--mono)', marginTop:2 }}>{sub}</div>
              </div>
            ))}
          </div>
          {/* content */}
          <div style={{ overflowY:'auto', padding:'32px 40px 60px' }}>
            {tab==='studio'      && <SettingsStudio/>}
            {tab==='members'     && <SettingsMembers/>}
            {tab==='billing'     && <SettingsBilling/>}
            {tab==='branding'    && <SettingsBranding/>}
            {tab==='integrations'&& <SettingsIntegrations/>}
          </div>
        </div>
      </div>
    </div>
  );
};

const SetHeader = ({ eyebrow, title, sub }) => (
  <div style={{ marginBottom:24 }}>
    <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.16em' }}>{eyebrow}</div>
    <h1 style={{ margin:'4px 0 8px', fontFamily:'var(--serif)', fontWeight:400, fontSize:38, letterSpacing:'-0.02em' }}>{title}</h1>
    {sub && <p style={{ margin:0, fontSize:14, color:'var(--ink-3)', lineHeight:1.55, maxWidth:680 }}>{sub}</p>}
  </div>
);

const SetField = ({ label, hint, children }) => (
  <div style={{ display:'grid', gridTemplateColumns:'200px 1fr', gap:32, padding:'16px 0', borderBottom:'1px solid var(--rule)', alignItems:'flex-start' }}>
    <div>
      <div style={{ fontSize:13, color:'var(--ink), var(--ink-2)', fontWeight:500 }}>{label}</div>
      {hint && <div style={{ fontSize:12, color:'var(--ink-4)', marginTop:4, lineHeight:1.5 }}>{hint}</div>}
    </div>
    <div>{children}</div>
  </div>
);

const setInput = {
  width:'100%', padding:'10px 12px', border:'1px solid var(--rule)', borderRadius:6,
  background:'var(--card)', fontFamily:'var(--sans)', fontSize:14, color:'var(--ink)',
  boxSizing:'border-box',
};

// ─── Studio info ─────────────────────────────────────────
const SettingsStudio = () => (
  <div>
    <SetHeader eyebrow="Settings · Studio" title="Studio info" sub="The public-facing details about your studio."/>
    <SetField label="Studio name" hint="Shown on invoices and student portals."><input style={setInput} defaultValue="Sarah Chen Guitar Studio"/></SetField>
    <SetField label="Public bio" hint="Used on your booking page."><textarea style={{ ...setInput, minHeight:80, fontFamily:'var(--sans)', resize:'vertical' }} defaultValue="Classical and fingerstyle guitar lessons in San Francisco. Ages 8+ welcome. Sessions available in-person (Inner Sunset) or online."/></SetField>
    <SetField label="Studio hours" hint="When you accept lesson bookings.">
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
        {[['Mon-Fri','3:00 PM — 8:30 PM'],['Saturday','10:00 AM — 4:00 PM'],['Sunday','Closed'],['Holidays','Closed (auto)']].map(([d,h])=>(
          <div key={d} style={{ padding:'10px 12px', border:'1px solid var(--rule)', borderRadius:6, background:'var(--card)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.1em' }}>{d}</span>
            <span style={{ fontFamily:'var(--mono)', fontSize:13 }}>{h}</span>
          </div>
        ))}
      </div>
    </SetField>
    <SetField label="Cancellation policy" hint="Auto-quoted in lesson invites.">
      <div style={{ display:'flex', gap:8 }}>
        {['24 h','48 h','72 h','Custom'].map((p,i)=>(
          <span key={p} style={{
            padding:'8px 14px', borderRadius:6, fontSize:13,
            background: i===1 ? 'var(--ink)' : 'var(--card)',
            color: i===1 ? 'var(--paper)' : 'var(--ink-2)',
            border:'1px solid', borderColor: i===1 ? 'var(--ink)' : 'var(--rule)', cursor:'pointer',
          }}>{p}</span>
        ))}
      </div>
    </SetField>
  </div>
);

// ─── Members ─────────────────────────────────────────────
const SettingsMembers = () => (
  <div>
    <SetHeader eyebrow="Settings · Members" title="Studio members" sub="People who can sign in to this studio. Teachers see all students; admins see everything."/>
    <div style={{ marginBottom:18, padding:'14px 18px', background:'var(--gold-tint)', border:'1px solid var(--gold-dim)', borderRadius:10, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
      <div>
        <div style={{ fontFamily:'var(--serif)', fontSize:16, fontWeight:500 }}>Pro plan · 25 seats</div>
        <div style={{ fontSize:12, color:'var(--ink-3)', marginTop:2 }}>Using 12 of 25. Inviting more members will not change your bill until you exceed 25.</div>
      </div>
      <button style={{ ...btnPrimary, background:'var(--gold-2)' }}><Icon d={LI.plusSmall} size={12} stroke="#fff"/> Invite member</button>
    </div>

    <Card>
      <div style={{ padding:'12px 18px', display:'flex', alignItems:'center', gap:10, borderBottom:'1px solid var(--rule)' }}>
        <div style={{ display:'flex', gap:6 }}>
          {[['All',12,true],['Teachers',2,false],['Students',9,false],['Admins',1,false],['Pending',2,false]].map(([l,n,a])=>(
            <span key={l} style={{
              padding:'5px 12px', borderRadius:99, fontSize:12, cursor:'pointer',
              background: a ? 'var(--ink)' : 'var(--paper)',
              color: a ? 'var(--paper)' : 'var(--ink-3)',
              border:'1px solid', borderColor: a ? 'var(--ink)' : 'var(--rule)',
            }}>{l} · {n}</span>
          ))}
        </div>
        <div style={{ flex:1 }}/>
        <input placeholder="Search members…" style={{ ...setInput, width:240, fontSize:13 }}/>
      </div>
      <div>
        {[
          { name:'Sarah Chen',    email:'sarah.chen@strummy.app', role:'Owner · Teacher',  status:'active', last:'now',     avatar:'SC', color:'#1a1613' },
          { name:'Aaron Khan',    email:'aaron.k@strummy.app',     role:'Teacher',          status:'pending', last:'invited 1d ago', avatar:'AK', color:'#3a5a7d' },
          { name:'Maya Patel',    email:'maya@example.com',        role:'Student',          status:'active', last:'2h ago',   avatar:'MP', color:'#6d4fa0' },
          { name:'Emma Johnson',  email:'emma@example.com',        role:'Student',          status:'active', last:'today',    avatar:'EJ', color:'#c89523' },
          { name:'Carlos Reyes',  email:'carlos@example.com',      role:'Student',          status:'at_risk', last:'11d ago',  avatar:'CR', color:'#b84a3a' },
          { name:'Jenny Johnson', email:'jenny@example.com',       role:'Parent',           status:'active', last:'5d ago',   avatar:'JJ', color:'#3a7d3a' },
        ].map((m,i,arr)=>(
          <div key={m.email} style={{
            display:'grid', gridTemplateColumns:'auto 1fr 160px 110px 110px 60px',
            gap:14, padding:'14px 18px', alignItems:'center',
            borderBottom: i<arr.length-1 ? '1px solid var(--rule)' : 'none',
          }}>
            <div style={{ width:34, height:34, borderRadius:'50%', background:m.color, color:'#fff', display:'grid', placeItems:'center', fontSize:12, fontWeight:600 }}>{m.avatar}</div>
            <div>
              <div style={{ fontSize:14, fontWeight:500 }}>{m.name}</div>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{m.email}</div>
            </div>
            <div style={{ fontSize:13, color:'var(--ink-3)' }}>{m.role}</div>
            <div>
              <span style={{
                fontFamily:'var(--mono)', fontSize:10, fontWeight:500,
                padding:'3px 8px', borderRadius:4,
                background: m.status==='active'?'#3a7d3a18':m.status==='pending'?'var(--gold-tint)':'#b84a3a18',
                color: m.status==='active'?'var(--success)':m.status==='pending'?'var(--gold-2)':'var(--danger)',
                textTransform:'uppercase', letterSpacing:'.1em',
              }}>{m.status.replace('_',' ')}</span>
            </div>
            <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{m.last}</div>
            <button style={{ background:'none', border:'none', color:'var(--ink-4)', cursor:'pointer', fontSize:18 }}>⋯</button>
          </div>
        ))}
      </div>
    </Card>
  </div>
);

// ─── Billing ─────────────────────────────────────────────
const SettingsBilling = () => (
  <div>
    <SetHeader eyebrow="Settings · Billing" title="Billing & plan" sub="Manage your subscription, payment methods, and student invoices."/>

    {/* Plan card */}
    <Card>
      <div style={{ padding:'22px 26px', display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:32, alignItems:'flex-start' }}>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
            <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.16em' }}>Current plan</span>
            <span style={{ padding:'2px 8px', background:'var(--gold-tint)', color:'var(--gold-2)', borderRadius:4, fontFamily:'var(--mono)', fontSize:10, fontWeight:600, letterSpacing:'.1em', textTransform:'uppercase' }}>ACTIVE</span>
          </div>
          <h2 style={{ margin:0, fontFamily:'var(--serif)', fontSize:32, fontWeight:500, letterSpacing:'-0.02em' }}>Strummy Pro</h2>
          <div style={{ marginTop:6, fontSize:13, color:'var(--ink-3)', lineHeight:1.55 }}>25 student seats · unlimited lessons · custom branding · Stripe payouts.</div>
          <div style={{ marginTop:18, display:'flex', alignItems:'baseline', gap:6 }}>
            <span style={{ fontFamily:'var(--serif)', fontSize:48, fontWeight:500, letterSpacing:'-0.02em', lineHeight:1 }}>$39</span>
            <span style={{ fontFamily:'var(--mono)', fontSize:14, color:'var(--ink-4)' }}>/ month</span>
          </div>
          <div style={{ marginTop:14, display:'flex', gap:8 }}>
            <button style={btnPrimary}>Upgrade to Studio</button>
            <button style={btnGhost}>Switch to annual · save 20%</button>
            <button style={{ ...btnGhost, color:'var(--ink-4)', borderColor:'transparent' }}>Cancel</button>
          </div>
        </div>

        {/* Usage */}
        <div style={{ background:'var(--paper)', border:'1px solid var(--rule)', borderRadius:10, padding:'16px 18px' }}>
          <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>This cycle</div>
          <SetUsageRow label="Student seats" value="12 / 25" pct={48}/>
          <SetUsageRow label="Lessons logged" value="84" sub="last 30d"/>
          <SetUsageRow label="Storage" value="2.4 / 25 GB" pct={10}/>
          <div style={{ marginTop:14, paddingTop:12, borderTop:'1px solid var(--rule)', fontSize:12, color:'var(--ink-3)' }}>
            <span style={{ color:'var(--ink-4)' }}>Renews </span><strong style={{ fontFamily:'var(--mono)', color:'var(--ink-2)', fontWeight:500 }}>May 17, 2026</strong>
          </div>
        </div>
      </div>
    </Card>

    {/* Payment + invoices */}
    <div style={{ marginTop:20, display:'grid', gridTemplateColumns:'1fr 1.4fr', gap:20 }}>
      <Card>
        <CardHeader eyebrow="Charged monthly to" title="Payment method"/>
        <div style={{ padding:'0 24px 22px' }}>
          <div style={{
            padding:'16px 18px', borderRadius:10, marginBottom:10,
            background:'linear-gradient(135deg, #1a1613 0%, #2a2420 100%)',
            color:'#f5efe4', position:'relative', overflow:'hidden',
          }}>
            <div style={{ fontFamily:'var(--mono)', fontSize:10, opacity:.6, letterSpacing:'.16em', textTransform:'uppercase', marginBottom:18 }}>Mastercard · Personal</div>
            <div style={{ fontFamily:'var(--mono)', fontSize:18, letterSpacing:'.18em' }}>•••• •••• •••• 4242</div>
            <div style={{ marginTop:14, display:'flex', justifyContent:'space-between', fontFamily:'var(--mono)', fontSize:11 }}>
              <span style={{ opacity:.7 }}>Sarah Chen</span>
              <span style={{ opacity:.7 }}>EXP 09/28</span>
            </div>
            <div style={{ position:'absolute', top:18, right:18, opacity:.85 }}>
              <span style={{ display:'inline-block', width:24, height:24, borderRadius:'50%', background:'#eb001b' }}/>
              <span style={{ display:'inline-block', width:24, height:24, borderRadius:'50%', background:'#f79e1b', marginLeft:-10 }}/>
            </div>
          </div>
          <div style={{ display:'flex', gap:6 }}>
            <button style={{ ...btnGhost, flex:1, justifyContent:'center' }}>Update card</button>
            <button style={{ ...btnGhost, flex:1, justifyContent:'center' }}>Add another</button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader eyebrow="Recent" title="Invoices" action={<button style={btnGhost}>Download all</button>}/>
        <div>
          {[
            { id:'INV-04026', date:'Apr 17, 2026', desc:'Strummy Pro · monthly', amount:'$39.00', status:'Paid' },
            { id:'INV-03026', date:'Mar 17, 2026', desc:'Strummy Pro · monthly', amount:'$39.00', status:'Paid' },
            { id:'INV-02026', date:'Feb 17, 2026', desc:'Strummy Pro · monthly', amount:'$39.00', status:'Paid' },
            { id:'INV-01026', date:'Jan 17, 2026', desc:'Strummy Pro · monthly', amount:'$39.00', status:'Paid' },
          ].map((r,i,arr)=>(
            <div key={r.id} style={{
              display:'grid', gridTemplateColumns:'120px 1fr 100px 90px 70px',
              gap:14, padding:'12px 22px', alignItems:'center',
              borderBottom: i<arr.length-1 ? '1px solid var(--rule)' : 'none',
              borderTop: i===0 ? '1px solid var(--rule)' : 'none',
            }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--ink-3)' }}>{r.id}</div>
              <div>
                <div style={{ fontSize:13 }}>{r.desc}</div>
                <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{r.date}</div>
              </div>
              <div style={{ fontFamily:'var(--mono)', fontSize:13, fontWeight:500 }}>{r.amount}</div>
              <span style={{ fontFamily:'var(--mono)', fontSize:10, padding:'3px 8px', borderRadius:4, background:'#3a7d3a18', color:'var(--success)', textTransform:'uppercase', letterSpacing:'.1em', textAlign:'center' }}>{r.status}</span>
              <button style={{ background:'none', border:'none', color:'var(--gold-2)', fontSize:12, cursor:'pointer', textAlign:'left' }}>PDF</button>
            </div>
          ))}
        </div>
      </Card>
    </div>

    {/* Student invoicing */}
    <div style={{ marginTop:20 }}>
      <Card>
        <CardHeader eyebrow="Payouts" title="Student invoicing" action={<button style={btnGhost}>Connect Stripe</button>}/>
        <div style={{ padding:'0 24px 22px', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:20 }}>
          <StatTile label="Outstanding" value="$420" sub="3 students"/>
          <StatTile label="This month" value="$2,280" sub="12 invoices" trendUp/>
          <StatTile label="Paid out (30d)" value="$2,160" sub="To CHASE ••3471"/>
        </div>
      </Card>
    </div>
  </div>
);

const SetUsageRow = ({ label, value, pct, sub }) => (
  <div style={{ marginTop:10 }}>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline' }}>
      <span style={{ fontSize:12, color:'var(--ink-3)' }}>{label}</span>
      <span style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--ink), var(--ink-2)' }}>{value}</span>
    </div>
    {pct != null && (
      <div style={{ marginTop:5, height:3, borderRadius:2, background:'var(--rule)', overflow:'hidden' }}>
        <div style={{ width:`${pct}%`, height:'100%', background:'var(--gold-2)' }}/>
      </div>
    )}
    {sub && <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', marginTop:3 }}>{sub}</div>}
  </div>
);

// ─── Branding ────────────────────────────────────────────
const SettingsBranding = () => (
  <div>
    <SetHeader eyebrow="Settings · Branding" title="Branding" sub="Customize how Strummy looks for your students. Pro plan."/>
    <SetField label="Logo" hint="SVG or PNG, max 1 MB. Shown on student portal + invoices.">
      <div style={{ display:'flex', alignItems:'center', gap:14 }}>
        <div style={{ width:80, height:80, borderRadius:14, background:'linear-gradient(135deg, var(--gold) 0%, var(--gold-2) 100%)', display:'grid', placeItems:'center', color:'#fff', fontFamily:'var(--serif)', fontSize:30, fontWeight:600 }}>SC</div>
        <button style={btnGhost}>Replace</button>
        <button style={{ ...btnGhost, color:'var(--danger)' }}>Remove</button>
      </div>
    </SetField>
    <SetField label="Primary colour" hint="Used for highlights and gold accents.">
      <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
        {[
          ['#c89523','Gold','active'],
          ['#b17f12','Old gold'],
          ['#3a5a7d','Quiet blue'],
          ['#3a7d3a','Forest'],
          ['#b84a3a','Terracotta'],
          ['#6d4fa0','Plum'],
          ['#1a1613','Ink'],
        ].map(([c, name, active])=>(
          <div key={c} style={{
            padding:'6px 8px 6px 6px', borderRadius:99,
            display:'inline-flex', alignItems:'center', gap:8,
            border: active ? '1.5px solid var(--ink)' : '1px solid var(--rule)',
            background:'var(--card)', cursor:'pointer',
          }}>
            <span style={{ width:26, height:26, borderRadius:'50%', background:c, boxShadow:'inset 0 -1px 0 rgba(0,0,0,.2)' }}/>
            <span style={{ fontSize:12, color:'var(--ink-3)' }}>{name}</span>
          </div>
        ))}
        <div style={{ padding:'6px 14px', borderRadius:99, border:'1px dashed var(--rule)', fontSize:12, color:'var(--ink-4)', display:'inline-flex', alignItems:'center', gap:6 }}>+ Custom</div>
      </div>
    </SetField>
    <SetField label="Email template" hint="Preview of the lesson-recap email students receive.">
      <div style={{ border:'1px solid var(--rule)', borderRadius:10, overflow:'hidden', background:'var(--card)' }}>
        <div style={{ background:'var(--rule-2)', padding:'8px 14px', fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', display:'flex', justifyContent:'space-between' }}>
          <span>From: sarah.chen@strummy.app</span>
          <span>Subject: Recap · Lesson #42</span>
        </div>
        <div style={{ padding:'22px 20px' }}>
          <div style={{ width:32, height:32, borderRadius:7, background:'linear-gradient(135deg, var(--gold), var(--gold-2))', color:'#fff', display:'grid', placeItems:'center', fontFamily:'var(--serif)', fontSize:14, fontWeight:600, marginBottom:14 }}>SC</div>
          <div style={{ fontFamily:'var(--serif)', fontSize:20, fontWeight:500, letterSpacing:'-0.01em' }}>Great session today, Emma.</div>
          <p style={{ fontSize:13, color:'var(--ink-3)', lineHeight:1.6, marginTop:8 }}>
            We covered the alternating bass pattern in <em style={{ fontStyle:'italic' }}>"Blackbird"</em> — your right hand is really starting to click. For homework: 10 min/day at 60 BPM, bars 1–8. See you Thursday at 4.
          </p>
          <button style={{ marginTop:10, padding:'10px 16px', background:'var(--gold-2)', color:'#fff', border:'none', borderRadius:8, fontSize:13, fontWeight:500 }}>Open in Strummy</button>
        </div>
      </div>
    </SetField>
  </div>
);

// ─── Integrations ────────────────────────────────────────
const SettingsIntegrations = () => (
  <div>
    <SetHeader eyebrow="Settings · Integrations" title="Integrations" sub="Connect Strummy to the tools you already use."/>
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
      {[
        { name:'Stripe', kind:'Payments', desc:'Take payments and pay out to your bank.', logo:'#635bff', state:'connected', detail:'CHASE ••3471 · Last payout Apr 21' },
        { name:'Google Calendar', kind:'Scheduling', desc:'Two-way sync of lessons with your calendar.', logo:'#4285F4', state:'connected', detail:'sarah.chen@gmail.com' },
        { name:'Spotify', kind:'Repertoire', desc:'Pull song metadata from Spotify when adding to library.', logo:'#1db954', state:'connected', detail:'Premium · linked Apr 4' },
        { name:'Zoom', kind:'Online lessons', desc:'Auto-create Zoom links for scheduled lessons.', logo:'#0b5cff', state:'available', detail:'Click to install' },
        { name:'Apple Music', kind:'Repertoire', desc:'Alternative to Spotify for song metadata.', logo:'#fc3c44', state:'available', detail:'Click to install' },
        { name:'Webhooks', kind:'Custom', desc:'Send events to your own endpoint.', logo:'#1a1613', state:'available', detail:'Pro plan' },
      ].map((it,i)=>(
        <div key={it.name} style={{
          padding:'18px', border:'1px solid var(--rule)', borderRadius:12, background:'var(--card)',
          display:'flex', gap:14, alignItems:'flex-start',
        }}>
          <div style={{
            width:44, height:44, borderRadius:10, background:it.logo, color:'#fff',
            display:'grid', placeItems:'center', fontFamily:'var(--serif)', fontSize:18, fontWeight:600,
            flex:'0 0 44px',
          }}>{it.name[0]}</div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <span style={{ fontSize:15, fontWeight:500 }}>{it.name}</span>
              <span style={{ fontFamily:'var(--mono)', fontSize:9, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em' }}>{it.kind}</span>
            </div>
            <div style={{ fontSize:12, color:'var(--ink-3)', lineHeight:1.55, marginTop:4 }}>{it.desc}</div>
            <div style={{ marginTop:10, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
              <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{it.detail}</span>
              {it.state === 'connected' ? (
                <span style={{ fontFamily:'var(--mono)', fontSize:10, padding:'3px 8px', borderRadius:4, background:'#3a7d3a18', color:'var(--success)', textTransform:'uppercase', letterSpacing:'.1em' }}>Connected</span>
              ) : (
                <button style={{ ...btnPrimary, padding:'5px 12px', fontSize:12 }}>Connect</button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

Object.assign(window, { SettingsApp });
