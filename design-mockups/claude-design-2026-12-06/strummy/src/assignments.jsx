// Assignments — two views: teacher (assign + manage) and student (inbox + submit).
// Wrapped in the app shell.

const ASSIGNMENTS = [
  { id:'A-021', student:STUDENTS[0], song:'Blackbird', task:'Bars 1–8 @ 60 BPM × 10 min/day', goal:'memorise',
    due:'2026-04-30', assignedAt:'2026-04-23', status:'open', submitted:null, lastPractice:'2d ago', progress:30 },
  { id:'A-020', student:STUDENTS[2], song:'House of the Rising Sun', task:'Am–C–D–F at 80 BPM, 4 takes',
    due:'2026-04-28', assignedAt:'2026-04-21', status:'open', submitted:null, lastPractice:'1d ago', progress:55 },
  { id:'A-019', student:STUDENTS[3], song:'Mr. Tambourine Man', task:'Verse rhythm — clean strumming, 3 min', due:'2026-04-25',
    assignedAt:'2026-04-19', status:'overdue', submitted:null, lastPractice:'7d ago', progress:10 },
  { id:'A-018', student:STUDENTS[4], song:'Classical Gas', task:'Intro at 140 BPM, 4 clean takes',
    due:'2026-04-29', assignedAt:'2026-04-22', status:'submitted', submitted:'Apr 24', lastPractice:'today', progress:100 },
  { id:'A-017', student:STUDENTS[0], song:'PIMA drill', task:'10 min/day × 7 days', due:'2026-04-21',
    assignedAt:'2026-04-14', status:'done', submitted:'Apr 21', lastPractice:'Apr 20', progress:100 },
  { id:'A-016', student:STUDENTS[2], song:'F major barre drill', task:'15 min/day × 5 days', due:'2026-04-26',
    assignedAt:'2026-04-20', status:'open', submitted:null, lastPractice:'3d ago', progress:40 },
];

const ASSIGNMENT_STATUS = {
  open:      { label:'Open',      color:'var(--info)',    tint:'#3a5a7d18' },
  submitted: { label:'Submitted', color:'var(--gold-2)',  tint:'var(--gold-tint)' },
  done:      { label:'Reviewed',  color:'var(--success)', tint:'#3a7d3a18' },
  overdue:   { label:'Overdue',   color:'var(--danger)',  tint:'#b84a3a18' },
};

const AssignmentStatusPill = ({ status, compact=false }) => {
  const s = ASSIGNMENT_STATUS[status] || ASSIGNMENT_STATUS.open;
  return (
    <span style={{
      display:'inline-flex', alignItems:'center', gap:6,
      padding: compact ? '2px 8px' : '3px 10px',
      borderRadius:4, background:s.tint, color:s.color,
      fontSize:11, fontWeight:500, textTransform:'uppercase', letterSpacing:'.08em',
      fontFamily:'var(--mono)',
    }}>
      <span style={{ width:5, height:5, borderRadius:'50%', background:s.color }}/>
      {s.label}
    </span>
  );
};

// ─── Teacher view ────────────────────────────────────────
const AssignmentsTeacher = ({ width = 1440, height = 1024 }) => {
  const [tab, setTab] = React.useState('open');
  const rows = ASSIGNMENTS.filter(a =>
    tab === 'open' ? (a.status === 'open' || a.status === 'overdue') :
    tab === 'review' ? a.status === 'submitted' :
    a.status === 'done'
  );
  const stats = {
    open: ASSIGNMENTS.filter(a => a.status === 'open' || a.status === 'overdue').length,
    review: ASSIGNMENTS.filter(a => a.status === 'submitted').length,
    done: ASSIGNMENTS.filter(a => a.status === 'done').length,
  };

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex', background:'var(--ivory)',
      color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      <SidebarNav active="assign"/>
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant="teacher"/>
        <div style={{ flex:1, overflowY:'auto', padding:'24px 32px 60px' }}>
          {/* header */}
          <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginBottom:20 }}>
            <div>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.16em' }}>Teaching</div>
              <h1 style={{ margin:'4px 0 0', fontFamily:'var(--serif)', fontWeight:400, fontSize:38, letterSpacing:'-0.02em' }}>Assignments</h1>
              <div style={{ marginTop:6, fontSize:13, color:'var(--ink-3)' }}>
                <strong style={{ color:'var(--ink), var(--ink-2)', fontWeight:500 }}>{stats.review}</strong> awaiting review · <strong style={{ fontWeight:500 }}>{stats.open}</strong> open · {ASSIGNMENTS.filter(a=>a.status==='overdue').length} overdue
              </div>
            </div>
            <button style={{ ...btnPrimary, padding:'10px 16px' }}>
              <Icon d={LI.plusSmall} size={12} stroke="var(--paper)"/> New assignment
            </button>
          </div>

          {/* split: list + composer */}
          <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:20 }}>
            <Card>
              {/* tabs */}
              <div style={{ display:'flex', borderBottom:'1px solid var(--rule)' }}>
                {[['open',`Open · ${stats.open}`],['review',`To review · ${stats.review}`],['done',`Reviewed · ${stats.done}`]].map(([k,label])=>(
                  <button key={k} onClick={()=>setTab(k)} style={{
                    background:'transparent', border:'none',
                    padding:'14px 22px', cursor:'pointer',
                    fontFamily:'var(--sans)', fontSize:13,
                    color: tab===k ? 'var(--ink)' : 'var(--ink-4)',
                    fontWeight: tab===k ? 500 : 400,
                    borderBottom: tab===k ? '2px solid var(--gold-2)' : '2px solid transparent',
                    marginBottom:-1,
                  }}>{label}</button>
                ))}
              </div>
              <div>
                {rows.map((a, i) => (
                  <div key={a.id} style={{
                    display:'grid',
                    gridTemplateColumns:'auto 1fr 100px 110px 120px',
                    gap:14, padding:'14px 22px', alignItems:'center',
                    borderBottom: i<rows.length-1 ? '1px solid var(--rule)' : 'none',
                    cursor:'pointer',
                  }}>
                    <Avatar s={a.student} size={32}/>
                    <div style={{ minWidth:0 }}>
                      <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:2 }}>
                        <span style={{ fontSize:13, fontWeight:500 }}>{a.student.name.split(' ')[0]}</span>
                        <span style={{ fontSize:12, color:'var(--ink-4)' }}>·</span>
                        <span style={{ fontFamily:'var(--serif)', fontStyle:'italic', fontSize:14 }}>{a.song}</span>
                      </div>
                      <div style={{ fontSize:12, color:'var(--ink-3)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{a.task}</div>
                    </div>
                    {/* progress */}
                    <div>
                      <div style={{ height:4, background:'var(--rule)', borderRadius:2, overflow:'hidden' }}>
                        <div style={{ width:`${a.progress}%`, height:'100%', background: a.progress >= 100 ? 'var(--success)' : 'var(--gold-2)' }}/>
                      </div>
                      <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', marginTop:3 }}>{a.progress}% · last {a.lastPractice}</div>
                    </div>
                    <div style={{ fontFamily:'var(--mono)', fontSize:12, color: a.status==='overdue' ? 'var(--danger)' : 'var(--ink-3)' }}>
                      Due {a.due.slice(5).replace('-','/')}
                    </div>
                    <AssignmentStatusPill status={a.status} compact/>
                  </div>
                ))}
                {rows.length === 0 && (
                  <div style={{ padding:'40px 22px', textAlign:'center', color:'var(--ink-4)', fontStyle:'italic', fontFamily:'var(--serif)' }}>
                    Nothing in this bucket right now.
                  </div>
                )}
              </div>
            </Card>

            {/* composer */}
            <Card>
              <CardHeader eyebrow="Quick assign" title="New assignment"/>
              <div style={{ padding:'0 24px 24px', display:'flex', flexDirection:'column', gap:14 }}>
                <AsgField label="To students">
                  <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                    {STUDENTS.slice(0,2).map(s=>(
                      <span key={s.id} style={{
                        display:'inline-flex', alignItems:'center', gap:6, padding:'4px 10px 4px 4px',
                        background:'var(--paper)', border:'1px solid var(--rule)', borderRadius:99, fontSize:12,
                      }}>
                        <Avatar s={s} size={18}/>{s.name.split(' ')[0]}
                        <Icon d={LI.close} size={10} style={{ color:'var(--ink-4)' }}/>
                      </span>
                    ))}
                    <button style={{ padding:'4px 10px', borderRadius:99, border:'1px dashed var(--rule)',
                      background:'transparent', fontSize:12, color:'var(--ink-4)' }}>+ Add</button>
                  </div>
                </AsgField>
                <AsgField label="Song / drill">
                  <div style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 10px', border:'1px solid var(--rule)', borderRadius:6 }}>
                    <div style={{ width:24, height:24, borderRadius:4, background:'linear-gradient(135deg, var(--gold-dim), var(--gold-2))', display:'grid', placeItems:'center', color:'#fff', fontFamily:'var(--serif)', fontSize:10, fontWeight:500 }}>G</div>
                    <span style={{ fontFamily:'var(--serif)', fontSize:14, fontStyle:'italic' }}>Blackbird</span>
                    <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', marginLeft:'auto' }}>The Beatles</span>
                  </div>
                </AsgField>
                <AsgField label="Task description">
                  <textarea defaultValue="Bars 1–8 from memory, alternating bass clean at 60 BPM. Submit 3 takes."
                    style={{
                      width:'100%', padding:'10px 12px', border:'1px solid var(--rule)', borderRadius:6,
                      background:'var(--paper)', fontFamily:'var(--sans)', fontSize:13, lineHeight:1.5,
                      minHeight:72, resize:'vertical', color:'var(--ink)',
                    }}/>
                </AsgField>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                  <AsgField label="Due"><input defaultValue="2026-04-30" style={asgInput}/></AsgField>
                  <AsgField label="Daily target">
                    <select defaultValue="10" style={{ ...asgInput, cursor:'pointer' }}>
                      <option>5 min/day</option><option>10 min/day</option><option>15 min/day</option><option>20 min/day</option>
                    </select>
                  </AsgField>
                </div>
                <AsgField label="Submission type">
                  <div style={{ display:'flex', gap:6 }}>
                    {['Self-report','Audio recording','Video','Note'].map((t,i)=>(
                      <span key={t} style={{
                        padding:'6px 10px', borderRadius:6, fontSize:12,
                        background: i===1 ? 'var(--ink)' : 'var(--paper)',
                        color: i===1 ? 'var(--paper)' : 'var(--ink-3)',
                        border:'1px solid', borderColor: i===1 ? 'var(--ink)' : 'var(--rule)',
                        cursor:'pointer',
                      }}>{t}</span>
                    ))}
                  </div>
                </AsgField>
                <button style={{ ...btnPrimary, justifyContent:'center', padding:'12px', marginTop:6 }}>Send assignment</button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

const AsgField = ({ label, children }) => (
  <div>
    <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:5 }}>{label}</div>
    {children}
  </div>
);
const asgInput = {
  width:'100%', padding:'8px 10px', border:'1px solid var(--rule)', borderRadius:6,
  background:'var(--paper)', fontFamily:'var(--mono)', fontSize:13, color:'var(--ink)',
};

// ─── Student view ────────────────────────────────────────
const AssignmentsStudent = ({ width = 1440, height = 1024 }) => {
  const [open, setOpen] = React.useState('A-021');
  const mine = ASSIGNMENTS.filter(a => a.student.id === 's1');
  const cur = mine.find(a => a.id === open) || mine[0];

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex', background:'var(--ivory)',
      color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      <SidebarNav active="assign"/>
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant="student"/>
        <div style={{ flex:1, overflow:'hidden', display:'grid', gridTemplateColumns:'320px 1fr' }}>
          {/* list */}
          <div style={{ borderRight:'1px solid var(--rule)', overflow:'auto', background:'var(--paper)' }}>
            <div style={{ padding:'22px 22px 14px' }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>From your teacher</div>
              <h1 style={{ margin:'4px 0 6px', fontFamily:'var(--serif)', fontWeight:400, fontSize:26, letterSpacing:'-0.02em' }}>Assignments</h1>
              <div style={{ fontSize:12, color:'var(--ink-3)' }}>{mine.filter(a=>a.status!=='done').length} active</div>
            </div>
            {mine.map(a => (
              <div key={a.id} onClick={()=>setOpen(a.id)} style={{
                padding:'14px 22px',
                borderTop:'1px solid var(--rule)',
                background: a.id === open ? 'var(--card)' : 'transparent',
                cursor:'pointer',
                position:'relative',
              }}>
                {a.id === open && <div style={{ position:'absolute', left:0, top:0, bottom:0, width:3, background:'var(--gold-2)' }}/>}
                <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
                  <AssignmentStatusPill status={a.status} compact/>
                  <span style={{ fontFamily:'var(--mono)', fontSize:11, color: a.status==='overdue' ? 'var(--danger)' : 'var(--ink-4)', marginLeft:'auto' }}>
                    {a.status === 'done' ? '✓ '+a.submitted : 'Due '+a.due.slice(5).replace('-','/')}
                  </span>
                </div>
                <div style={{ fontFamily:'var(--serif)', fontStyle:'italic', fontSize:15, fontWeight:500, marginBottom:2 }}>{a.song}</div>
                <div style={{ fontSize:12, color:'var(--ink-3)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{a.task}</div>
                <div style={{ marginTop:8, height:3, background:'var(--rule)', borderRadius:2, overflow:'hidden' }}>
                  <div style={{ width:`${a.progress}%`, height:'100%', background: a.progress >= 100 ? 'var(--success)' : 'var(--gold-2)' }}/>
                </div>
              </div>
            ))}
          </div>

          {/* detail / submit */}
          <div style={{ overflow:'auto', padding:'28px 36px 60px' }}>
            <div style={{ marginBottom:18 }}>
              <AssignmentStatusPill status={cur.status}/>
              <h2 style={{ margin:'10px 0 4px', fontFamily:'var(--serif)', fontWeight:400, fontSize:36, letterSpacing:'-0.02em', fontStyle:'italic' }}>{cur.song}</h2>
              <div style={{ display:'flex', gap:14, fontSize:12, fontFamily:'var(--mono)', color:'var(--ink-4)' }}>
                <span>Assigned by Sarah Chen</span>
                <span>·</span>
                <span style={{ color: cur.status==='overdue' ? 'var(--danger)' : 'var(--ink-3)' }}>Due {cur.due}</span>
                <span>·</span>
                <span>10 min/day target</span>
              </div>
            </div>

            <div style={{ display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:20 }}>
              <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
                <Card>
                  <CardHeader eyebrow="What to do" title="Task"/>
                  <div style={{ padding:'0 24px 22px', fontSize:14, lineHeight:1.6, color:'var(--ink-2)' }}>
                    {cur.task}
                  </div>
                </Card>

                <Card>
                  <CardHeader eyebrow="How you're doing" title="Practice log"/>
                  <div style={{ padding:'0 24px 22px' }}>
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(7, 1fr)', gap:6, marginBottom:14 }}>
                      {[12,18,0,15,22,8,10].map((m,i)=>(
                        <div key={i}>
                          <div style={{ height:60, display:'flex', flexDirection:'column-reverse' }}>
                            <div style={{ height:`${Math.min(100, m*3)}%`, background: m===0?'var(--rule)':'var(--gold-2)', borderRadius:'3px 3px 0 0', minHeight:m===0?2:undefined }}/>
                          </div>
                          <div style={{ textAlign:'center', fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', marginTop:4 }}>{['Th','F','S','S','M','T','W'][i]}</div>
                          <div style={{ textAlign:'center', fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-2)', fontWeight:500 }}>{m}m</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ fontSize:12, color:'var(--ink-3)' }}>
                      <strong style={{ color:'var(--ink-2)', fontWeight:500 }}>85m</strong> of 70m target this week. Keep going.
                    </div>
                  </div>
                </Card>

                <Card>
                  <CardHeader eyebrow="Submit your take" title="Add a recording or note"/>
                  <div style={{ padding:'0 24px 24px' }}>
                    <div style={{
                      padding:'24px', border:'2px dashed var(--rule)', borderRadius:10,
                      textAlign:'center', background:'var(--paper)',
                    }}>
                      <div style={{
                        width:48, height:48, margin:'0 auto 12px',
                        borderRadius:'50%', background:'var(--gold-2)',
                        display:'grid', placeItems:'center', color:'#fff',
                      }}><Icon d={LI.mic} size={20} stroke="#fff"/></div>
                      <div style={{ fontFamily:'var(--serif)', fontSize:18, fontWeight:500, marginBottom:4 }}>Record audio</div>
                      <div style={{ fontSize:12, color:'var(--ink-4)' }}>or drop a .wav / .mp3 / .mov here</div>
                    </div>
                    <textarea placeholder="Anything to tell Sarah about this take? (optional)"
                      style={{
                        marginTop:12, width:'100%', minHeight:72, padding:'10px 12px',
                        border:'1px solid var(--rule)', borderRadius:6, background:'var(--paper)',
                        fontFamily:'var(--sans)', fontSize:13, lineHeight:1.5, resize:'vertical',
                      }}/>
                    <button style={{ ...btnPrimary, marginTop:12, width:'100%', justifyContent:'center', padding:'12px' }}>
                      Submit assignment
                    </button>
                  </div>
                </Card>
              </div>

              <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
                <Card>
                  <CardHeader eyebrow="Reference" title="Chord chart"/>
                  <div style={{ padding:'0 24px 22px', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:12 }}>
                    {['G','Em','C'].map(c=>(
                      <div key={c} style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:4 }}>
                        <div style={{ fontFamily:'var(--serif)', fontSize:13, fontWeight:500 }}>{c}</div>
                        <ChordGrid name={c} size={56}/>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card>
                  <CardHeader eyebrow="Tip from Sarah" title="Hint"/>
                  <div style={{ padding:'0 24px 22px', fontSize:13, lineHeight:1.6, color:'var(--ink-2)', fontStyle:'italic', fontFamily:'var(--serif)' }}>
                    "Keep the thumb steady — the bass should never speed up when the melody gets tricky. If you can, practice with just the bass note + open strings first, then add the melody."
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { AssignmentsTeacher, AssignmentsStudent, ASSIGNMENT_STATUS, AssignmentStatusPill, ASSIGNMENTS });
