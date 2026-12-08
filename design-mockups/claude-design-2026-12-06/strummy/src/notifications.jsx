// Notifications — full pane activity feed with filters + grouping by day.

const NOTIFICATIONS = [
  // today
  { id:'n1', mins: 12, kind:'submission',  who: STUDENTS[4], verb:'submitted',  obj:'"Classical Gas" intro at 140 BPM', ctx:'4 clean takes', urgent:true },
  { id:'n2', mins: 38, kind:'practice',    who: STUDENTS[0], verb:'logged',     obj:'35 min on Blackbird', ctx:'PIMA drill steady at 60' },
  { id:'n3', mins: 92, kind:'message',     who: STUDENTS[1], verb:'messaged',   obj:'"Can we move Thursday to Friday?"', urgent:true },
  { id:'n4', mins: 130,kind:'mastery',     who: STUDENTS[4], verb:'mastered',   obj:'"Classical Gas" — intro section', tone:'win' },
  { id:'n5', mins: 240,kind:'system',      who:null,         verb:'Billing',    obj:'Invoice #4087 paid by Maya Patel', amount:'$180', tone:'neutral' },
  // yesterday
  { id:'n6', mins: 1380,kind:'assignment', who: STUDENTS[2], verb:'started',    obj:'"House of the Rising Sun" assignment' },
  { id:'n7', mins: 1500,kind:'overdue',    who: STUDENTS[3], verb:'overdue',    obj:'"Mr. Tambourine Man" verse rhythm', urgent:true, tone:'warn' },
  { id:'n8', mins: 1600,kind:'practice',   who: STUDENTS[5], verb:'logged',     obj:'45 min on "Wish You Were Here"' },
  // 2 days ago
  { id:'n9', mins: 2880,kind:'lesson',     who: STUDENTS[0], verb:'completed',  obj:'Lesson #42', ctx:'Blackbird right-hand drills' },
  { id:'n10', mins: 3050,kind:'submission',who: STUDENTS[2], verb:'submitted',  obj:'Am arpeggio exercise', ctx:'Audio recording, 1:42' },
  { id:'n11', mins: 3300,kind:'repertoire',who: STUDENTS[5], verb:'added',      obj:'"Tears in Heaven" to repertoire' },
  // 3 days ago
  { id:'n12', mins: 4500,kind:'system',    who:null,         verb:'Studio',     obj:'Aaron Khan invited as Teacher', tone:'neutral' },
  { id:'n13', mins: 4800,kind:'streak',    who: STUDENTS[4], verb:'streak',     obj:'24 days in a row', tone:'win' },
];

const KIND_META = {
  submission: { color:'var(--gold-2)',  label:'SUB' },
  practice:   { color:'var(--info)',    label:'LOG' },
  message:    { color:'var(--gold-2)',  label:'MSG' },
  mastery:    { color:'var(--success)', label:'WIN' },
  system:     { color:'var(--ink-4)',   label:'SYS' },
  assignment: { color:'var(--info)',    label:'ASG' },
  overdue:    { color:'var(--danger)',  label:'!' },
  lesson:     { color:'var(--ink-3)',   label:'LSN' },
  repertoire: { color:'var(--info)',    label:'REP' },
  streak:     { color:'var(--success)', label:'★' },
};

const NotificationsPane = ({ width = 1440, height = 1024 }) => {
  const [filter, setFilter] = React.useState('all');
  const filtered = NOTIFICATIONS.filter(n =>
    filter === 'all' ? true :
    filter === 'students' ? !!n.who :
    filter === 'urgent' ? n.urgent :
    filter === 'system' ? n.kind === 'system' :
    n.kind === filter
  );
  const groups = React.useMemo(() => {
    const g = { today:[], yesterday:[], earlier:[] };
    filtered.forEach(n => {
      if (n.mins < 1440) g.today.push(n);
      else if (n.mins < 2880) g.yesterday.push(n);
      else g.earlier.push(n);
    });
    return g;
  }, [filtered]);

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex', background:'var(--ivory)',
      color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      <SidebarNav active="home"/>
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant="teacher"/>
        <div style={{ flex:1, overflow:'hidden', display:'grid', gridTemplateColumns:'1fr 320px' }}>
          {/* main */}
          <div style={{ overflowY:'auto', padding:'24px 32px 60px' }}>
            <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginBottom:16 }}>
              <div>
                <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.16em' }}>What's happening</div>
                <h1 style={{ margin:'4px 0 0', fontFamily:'var(--serif)', fontWeight:400, fontSize:38, letterSpacing:'-0.02em' }}>Activity</h1>
                <div style={{ marginTop:6, fontSize:13, color:'var(--ink-3)' }}>
                  <strong style={{ fontWeight:500, color:'var(--ink-2)' }}>{NOTIFICATIONS.filter(n=>n.urgent).length}</strong> need attention · {filtered.length} of {NOTIFICATIONS.length} shown
                </div>
              </div>
              <div style={{ display:'flex', gap:8 }}>
                <button style={btnGhost}>Mark all read</button>
                <button style={btnGhost}><Icon d={LI.email} size={12}/> Email digest settings</button>
              </div>
            </div>

            {/* filters */}
            <div style={{
              display:'flex', gap:6, padding:'10px 12px', marginBottom:20,
              background:'var(--card)', border:'1px solid var(--rule)', borderRadius:10,
              alignItems:'center',
            }}>
              <span style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em', marginRight:6 }}>Filter</span>
              {[
                ['all','All'],
                ['urgent','Need attention'],
                ['students','From students'],
                ['submission','Submissions'],
                ['practice','Practice'],
                ['system','System'],
              ].map(([k,label])=>(
                <FilterChip key={k} active={filter===k} onClick={()=>setFilter(k)}>{label}</FilterChip>
              ))}
            </div>

            {[
              ['today','Today'],
              ['yesterday','Yesterday'],
              ['earlier','Earlier'],
            ].map(([key,label]) => groups[key].length > 0 && (
              <div key={key} style={{ marginBottom:24 }}>
                <div style={{
                  display:'flex', alignItems:'center', gap:10, marginBottom:10,
                  fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)',
                  textTransform:'uppercase', letterSpacing:'.14em',
                }}>
                  <span style={{ color:'var(--gold-2)', fontWeight:500 }}>{label}</span>
                  <span style={{ flex:1, height:1, background:'var(--rule)' }}/>
                  <span>{groups[key].length}</span>
                </div>
                <div style={{ background:'var(--card)', border:'1px solid var(--rule)', borderRadius:10, overflow:'hidden' }}>
                  {groups[key].map((n,i) => <NotifRow n={n} key={n.id} last={i===groups[key].length-1}/>)}
                </div>
              </div>
            ))}
          </div>

          {/* right rail — digest summary */}
          <div style={{ borderLeft:'1px solid var(--rule)', background:'var(--paper)', overflow:'auto', padding:'24px 24px 40px' }}>
            <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>Daily digest</div>
            <h3 style={{ margin:'4px 0 14px', fontFamily:'var(--serif)', fontWeight:400, fontSize:22, letterSpacing:'-0.01em' }}>Thursday, Apr 23</h3>
            <p style={{ fontSize:13, lineHeight:1.65, color:'var(--ink-2)' }}>
              <strong style={{ fontWeight:500 }}>2 submissions</strong> waiting for review (Maya's Classical Gas takes are flagged as ready),
              <strong style={{ fontWeight:500 }}> 1 message</strong> from Carlos asking to reschedule,
              and <strong style={{ fontWeight:500 }}>1 overdue assignment</strong> from James.
            </p>
            <div style={{
              marginTop:18, padding:'14px 16px', borderRadius:10,
              background:'var(--gold-tint)', border:'1px solid var(--gold-dim)',
            }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:6 }}>This week</div>
              <div style={{ fontFamily:'var(--serif)', fontSize:32, fontWeight:500, letterSpacing:'-0.02em' }}>+18%</div>
              <div style={{ fontSize:12, color:'var(--ink-3)', marginTop:4 }}>Total student practice vs last week.</div>
            </div>

            <div style={{ marginTop:24, fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:10 }}>Top contributors</div>
            {[
              { s: STUDENTS[4], mins:'4h 12m' },
              { s: STUDENTS[0], mins:'3h 40m' },
              { s: STUDENTS[2], mins:'2h 18m' },
            ].map((row, i) => (
              <div key={row.s.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0', borderBottom: i<2?'1px solid var(--rule)':'none' }}>
                <span style={{ width:14, fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{i+1}</span>
                <Avatar s={row.s} size={22}/>
                <span style={{ flex:1, fontSize:13, fontWeight:500 }}>{row.s.name.split(' ')[0]}</span>
                <span style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--gold-2)' }}>{row.mins}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const NotifRow = ({ n, last }) => {
  const meta = KIND_META[n.kind] || KIND_META.system;
  return (
    <div style={{
      display:'grid', gridTemplateColumns:'auto auto 1fr auto auto',
      gap:14, padding:'14px 18px', alignItems:'center',
      borderBottom: last ? 'none' : '1px solid var(--rule)',
      cursor:'pointer',
      background: n.urgent ? '#fffaef' : 'transparent',
    }}>
      <span style={{
        fontFamily:'var(--mono)', fontSize:9, fontWeight:600,
        color:'#fff', background: meta.color,
        padding:'3px 6px', borderRadius:4, letterSpacing:'.08em', minWidth:32, textAlign:'center',
      }}>{meta.label}</span>
      {n.who ? <Avatar s={n.who} size={28}/> : (
        <div style={{ width:28, height:28, borderRadius:'50%', background:'var(--rule-2)', display:'grid', placeItems:'center', color:'var(--ink-4)', fontSize:12 }}>·</div>
      )}
      <div style={{ minWidth:0 }}>
        <div style={{ fontSize:13, lineHeight:1.4 }}>
          {n.who && <span style={{ fontWeight:500 }}>{n.who.name.split(' ')[0]} </span>}
          <span style={{ color:'var(--ink-3)' }}>{n.verb}</span>{' '}
          <span style={{ fontStyle:n.obj.startsWith('"') || n.obj.includes('"') ? 'italic' : 'normal', fontFamily:n.obj.includes('"')?'var(--serif)':'var(--sans)' }}>{n.obj}</span>
          {n.amount && <span style={{ fontFamily:'var(--mono)', color:'var(--gold-2)', fontWeight:500 }}> · {n.amount}</span>}
        </div>
        {n.ctx && <div style={{ fontSize:12, color:'var(--ink-4)', marginTop:2 }}>{n.ctx}</div>}
      </div>
      <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>
        {n.mins < 60 ? `${n.mins}m ago` : n.mins < 1440 ? `${Math.floor(n.mins/60)}h ago` : `${Math.floor(n.mins/1440)}d ago`}
      </span>
      {n.urgent && (
        <button style={{ ...btnGhost, padding:'4px 10px', fontSize:11 }}>Review →</button>
      )}
      {!n.urgent && <span style={{ width:0 }}/>}
    </div>
  );
};

// Mobile version — single column, simplified
const NotificationsPaneMobile = () => {
  return (
    <div style={{
      width:390, height:844, background:'var(--ivory)',
      borderRadius:36, overflow:'hidden', display:'flex', flexDirection:'column',
      border:'1px solid var(--rule)',
    }}>
      <StatusBar/>
      <div style={{ padding:'8px 20px 14px', borderBottom:'1px solid var(--rule)' }}>
        <h1 style={{ margin:0, fontFamily:'var(--serif)', fontWeight:400, fontSize:26, letterSpacing:'-0.02em' }}>Activity</h1>
        <div style={{ fontSize:12, color:'var(--ink-3)', marginTop:2 }}>3 need attention · 13 today</div>
      </div>
      <div style={{ display:'flex', gap:6, padding:'10px 16px', overflowX:'auto', borderBottom:'1px solid var(--rule)' }}>
        {['All','Urgent','Students','System'].map((l, i) => (
          <span key={l} style={{
            padding:'6px 12px', borderRadius:99,
            border: i===0 ? '1px solid var(--ink)' : '1px solid var(--rule)',
            background: i===0 ? 'var(--ink)' : 'var(--card)',
            color: i===0 ? 'var(--paper)' : 'var(--ink-3)',
            fontSize:12, flex:'0 0 auto', fontWeight: i===0?500:400,
          }}>{l}</span>
        ))}
      </div>
      <div style={{ flex:1, overflowY:'auto', padding:'14px 16px 24px' }}>
        <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:8 }}>Today</div>
        {NOTIFICATIONS.filter(n=>n.mins<1440).map(n => {
          const meta = KIND_META[n.kind] || KIND_META.system;
          return (
            <div key={n.id} style={{
              display:'grid', gridTemplateColumns:'auto 1fr auto',
              gap:10, padding:'12px 0', borderBottom:'1px solid var(--rule-2)',
              alignItems:'flex-start',
            }}>
              {n.who ? <Avatar s={n.who} size={30}/> :
                <div style={{ width:30, height:30, borderRadius:'50%', background:'var(--rule-2)' }}/>}
              <div style={{ minWidth:0 }}>
                <div style={{ fontSize:13, lineHeight:1.4 }}>
                  {n.who && <strong style={{ fontWeight:500 }}>{n.who.name.split(' ')[0]} </strong>}
                  <span style={{ color:'var(--ink-3)' }}>{n.verb} {n.obj}</span>
                </div>
                {n.ctx && <div style={{ fontSize:12, color:'var(--ink-4)', marginTop:2 }}>{n.ctx}</div>}
              </div>
              <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:4 }}>
                <span style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>
                  {n.mins < 60 ? `${n.mins}m` : `${Math.floor(n.mins/60)}h`}
                </span>
                {n.urgent && <span style={{ width:6, height:6, borderRadius:'50%', background:'var(--danger)' }}/>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

Object.assign(window, { NotificationsPane, NotificationsPaneMobile });
