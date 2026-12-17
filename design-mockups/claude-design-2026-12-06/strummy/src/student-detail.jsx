// Student Detail — teacher's view of one student. Wrapped in the app shell.
// Sections: hero (avatar + meta + actions), stats strip, lesson history, repertoire,
// practice heatmap, teacher notes, assignments, parent/contact.

const StudentDetail = ({ studentId = 's1', width = 1440, height = 1400 }) => {
  const student = STUDENTS.find(s => s.id === studentId) || STUDENTS[0];
  const [tab, setTab] = React.useState('overview'); // overview | lessons | repertoire | practice
  const studentLessons = LESSONS.filter(l => l.student.id === student.id);
  const upcoming = studentLessons.find(l => l.status === 'scheduled');
  const past = studentLessons.filter(l => l.status === 'completed');

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex',
      background:'var(--ivory)', color:'var(--ink)',
      fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      <SidebarNav active="students" />
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant="teacher" />
        <div style={{ flex:1, overflowY:'auto', padding:'0 0 60px', background:'var(--ivory)' }}>
          <SDHero student={student} upcoming={upcoming} />
          <SDTabs tab={tab} setTab={setTab} />
          <div style={{ padding:'0 32px' }}>
            {tab === 'overview' && <SDOverview student={student} studentLessons={studentLessons} past={past} />}
            {tab === 'lessons' && <SDLessonsTab studentLessons={studentLessons} />}
            {tab === 'repertoire' && <SDRepertoireTab student={student} />}
            {tab === 'practice' && <SDPracticeTab student={student} />}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Hero ────────────────────────────────────────────────
const SDHero = ({ student, upcoming }) => (
  <div style={{ padding:'24px 32px 0', position:'relative' }}>
    {/* breadcrumb */}
    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:16, fontSize:12, color:'var(--ink-4)', fontFamily:'var(--mono)' }}>
      <span style={{ cursor:'pointer' }}>Students</span>
      <Icon d={LI.chev} size={10} />
      <span style={{ color:'var(--ink-2)' }}>{student.name}</span>
      <div style={{ flex:1 }} />
      <button style={btnGhost}><Icon d={LI.email} size={12}/> Email recap</button>
      <button style={btnGhost}><Icon d={LI.edit} size={12}/> Edit student</button>
      <button style={{ ...btnPrimary, background:'var(--gold-2)', color:'#fff' }}>
        <Icon d={LI.plusSmall} size={12} stroke="#fff"/> Schedule lesson
      </button>
    </div>

    <div style={{ display:'grid', gridTemplateColumns:'1fr 360px', gap:32, alignItems:'flex-start' }}>
      {/* identity */}
      <div style={{ display:'flex', gap:20, alignItems:'flex-start' }}>
        <div style={{
          width:96, height:96, borderRadius:'50%',
          background: student.color, color:'#fff',
          display:'grid', placeItems:'center',
          fontFamily:'var(--serif)', fontSize:38, fontWeight:500,
          boxShadow:'inset 0 -3px 0 rgba(0,0,0,.18), 0 6px 14px -8px rgba(0,0,0,.3)',
        }}>{student.avatar}</div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:6 }}>
            <HealthDot health={student.health} size={9}/>
            <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>
              {student.health.replace('_',' ')}
            </span>
            <span style={{ color:'var(--ink-5)' }}>·</span>
            <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>
              Student since Mar 2024
            </span>
          </div>
          <h1 style={{
            margin:0, fontFamily:'var(--serif)', fontWeight:400,
            fontSize:46, letterSpacing:'-0.02em', lineHeight:1,
          }}>{student.name}</h1>
          <div style={{ marginTop:10, display:'flex', gap:14, fontSize:13, color:'var(--ink-3)' }}>
            <span><span style={{ color:'var(--ink-4)' }}>Level · </span><strong style={{ fontWeight:500, color:'var(--ink-2)' }}>{student.level}</strong></span>
            <span><span style={{ color:'var(--ink-4)' }}>Playing · </span><strong style={{ fontWeight:500, color:'var(--ink-2)' }}>{student.years} years</strong></span>
            <span><span style={{ color:'var(--ink-4)' }}>Streak · </span><strong style={{ fontWeight:500, color:'var(--ink-2)' }}>{student.streak} wk</strong></span>
          </div>
          <div style={{
            marginTop:14, padding:'10px 14px',
            background:'var(--card)', border:'1px solid var(--rule)', borderRadius:8,
            fontSize:13, lineHeight:1.55, color:'var(--ink-2)',
            display:'flex', gap:10, alignItems:'flex-start',
          }}>
            <span style={{
              fontFamily:'var(--mono)', fontSize:9, color:'var(--gold-2)',
              textTransform:'uppercase', letterSpacing:'.14em',
              padding:'2px 6px', background:'var(--gold-tint)', borderRadius:3,
              flex:'0 0 auto', marginTop:1,
            }}>Note</span>
            <div style={{ flex:1, fontStyle:'italic', fontFamily:'var(--serif)' }}>{student.note}</div>
          </div>
        </div>
      </div>

      {/* next lesson card */}
      {upcoming ? (
        <div style={{
          background:'var(--card)', border:'1px solid var(--rule)',
          borderRadius:12, padding:'16px 18px',
        }}>
          <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)',
                        textTransform:'uppercase', letterSpacing:'.14em', marginBottom:8 }}>Next lesson</div>
          <div style={{ display:'flex', gap:14, alignItems:'flex-start' }}>
            <DateBlock iso={upcoming.scheduledAt} size="lg" />
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{
                fontFamily:'var(--serif)', fontSize:18, fontWeight:500,
                letterSpacing:'-0.01em', lineHeight:1.2,
                fontStyle: upcoming.title ? 'normal' : 'italic',
                color: upcoming.title ? 'var(--ink)' : 'var(--ink-4)',
              }}>{upcoming.title || 'Untitled lesson'}</div>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', marginTop:4 }}>
                {formatLessonTime(upcoming.scheduledAt)} · {upcoming.duration}m · {upcoming.songs.length} songs
              </div>
              <button style={{
                marginTop:10, ...btnPrimary, background:'var(--ink)',
                fontSize:12, padding:'7px 12px',
              }}><Icon d={LI.live} size={10} stroke="var(--paper)"/> Open lesson</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  </div>
);

// ─── Tabs ────────────────────────────────────────────────
const SDTabs = ({ tab, setTab }) => (
  <div style={{
    margin:'24px 32px 20px',
    borderBottom:'1px solid var(--rule)',
    display:'flex', gap:0,
  }}>
    {[
      ['overview','Overview'],
      ['lessons','Lessons'],
      ['repertoire','Repertoire'],
      ['practice','Practice log'],
    ].map(([k,label])=>(
      <button key={k} onClick={()=>setTab(k)} style={{
        background:'transparent', border:'none',
        padding:'10px 18px', cursor:'pointer',
        fontFamily:'var(--sans)', fontSize:13,
        color: tab===k ? 'var(--ink)' : 'var(--ink-4)',
        fontWeight: tab===k ? 500 : 400,
        position:'relative',
        borderBottom: tab===k ? '2px solid var(--gold-2)' : '2px solid transparent',
        marginBottom:-1,
      }}>{label}</button>
    ))}
    <div style={{ flex:1 }} />
  </div>
);

// ─── Overview tab ─────────────────────────────────────────
const SDOverview = ({ student, studentLessons, past }) => (
  <div style={{ display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:20 }}>
    <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
      {/* stats */}
      <Card>
        <div style={{ padding:'18px 24px', display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:18 }}>
          <StatTile label="Lessons" value={studentLessons.length} sub={`${past.length} completed`} />
          <StatTile label="Songs in repertoire" value={student.songs} sub={`${student.mastered} mastered`} />
          <StatTile label="Practice · 30d" value="14h 22m" sub="+18% vs prev" trendUp />
          <StatTile label="Streak" value={student.streak} unit="wk" sub={student.streak >= 4 ? 'On fire' : 'Building'} />
        </div>
      </Card>

      {/* recent lessons */}
      <Card>
        <CardHeader eyebrow="Recent" title="Lesson history" action={<button style={btnGhost}>View all</button>} />
        <div style={{ padding:'0 24px 22px' }}>
          {past.slice(0,4).map((l,i)=>{
            const d = formatLessonDate(l.scheduledAt);
            return (
              <div key={l.id} style={{
                display:'grid', gridTemplateColumns:'56px 1fr 80px 100px',
                gap:14, padding:'14px 0',
                borderTop: i===0 ? '1px solid var(--rule)' : 'none',
                borderBottom:'1px solid var(--rule)',
                alignItems:'center',
              }}>
                <DateBlock iso={l.scheduledAt} />
                <div style={{ minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:2 }}>
                    <span style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)',
                                   padding:'2px 6px', background:'var(--rule-2)', borderRadius:4 }}>#{l.number}</span>
                    <span style={{ fontFamily:'var(--serif)', fontSize:15, fontStyle:l.title?'normal':'italic',
                                   color: l.title?'var(--ink)':'var(--ink-4)', fontWeight:500 }}>
                      {l.title || 'Untitled lesson'}
                    </span>
                  </div>
                  <div style={{ fontSize:12, color:'var(--ink-4)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {l.notes || `${l.songs.length} songs covered`}
                  </div>
                </div>
                <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-3)' }}>
                  {l.songs.length} songs
                </div>
                <LessonStatusPill status={l.status} compact />
              </div>
            );
          })}
        </div>
      </Card>

      {/* teacher running notes */}
      <Card>
        <CardHeader eyebrow="Private to you" title="Teacher notes" action={<button style={btnGhost}><Icon d={LI.plusSmall} size={11}/> Add</button>} />
        <div style={{ padding:'0 24px 22px', display:'flex', flexDirection:'column', gap:10 }}>
          {[
            { date:'Apr 21', text:'Fingerpicking really clicked today — the PIMA drill went from struggle to second-nature in three weeks. Next: introduce travis picking in May.' },
            { date:'Apr 7',  text:'Mom mentioned recital interest. Worth bringing up Sonata Op. 5 in a few months once barre is solid.' },
            { date:'Mar 24', text:'Tends to rush bridge sections. Drill with click track.' },
          ].map((n,i)=>(
            <div key={i} style={{ display:'grid', gridTemplateColumns:'70px 1fr', gap:14, paddingBottom:10, borderBottom: i<2 ? '1px solid var(--rule-2)':'none' }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.12em' }}>{n.date}</div>
              <div style={{ fontSize:13, lineHeight:1.55, color:'var(--ink-2)' }}>{n.text}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>

    {/* RIGHT */}
    <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
      {/* contact */}
      <Card>
        <CardHeader eyebrow="Contact" title="Details" />
        <div style={{ padding:'0 24px 22px', display:'flex', flexDirection:'column', gap:12 }}>
          <InfoRow label="Email"><span style={{ fontFamily:'var(--mono)', fontSize:12 }}>{student.name.toLowerCase().replace(/[^a-z]/g,'')}@gmail.com</span></InfoRow>
          <InfoRow label="Phone"><span style={{ fontFamily:'var(--mono)', fontSize:12 }}>(415) 555-{1000 + parseInt(student.id.slice(1))*137}</span></InfoRow>
          <InfoRow label="Timezone"><span style={{ fontSize:13 }}>PT (San Francisco)</span></InfoRow>
          <InfoRow label="Parent"><div>
            <div style={{ fontSize:13, fontWeight:500 }}>Jenny Johnson</div>
            <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>jenny@example.com</div>
          </div></InfoRow>
          <InfoRow label="Billing"><span style={{ fontSize:13 }}>$45 / 45m · Monthly invoice</span></InfoRow>
        </div>
      </Card>

      {/* assignments */}
      <Card>
        <CardHeader eyebrow="Homework" title="Open assignments" action={<span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>2 open</span>}/>
        <div style={{ padding:'0 24px 22px' }}>
          {[
            { title:'Blackbird · bars 1–8 @ 60 BPM × 10 min/day', due:'Apr 30', daysLeft:7, status:'open' },
            { title:'Landslide · bridge at 80 BPM', due:'Apr 30', daysLeft:7, status:'open' },
            { title:'PIMA drill, 10 min/day × 7 days', due:'Apr 21', daysLeft:-2, status:'done' },
          ].map((a,i)=>(
            <div key={i} style={{
              display:'flex', gap:10, padding:'12px 0',
              borderTop: i===0?'1px solid var(--rule)':'none',
              borderBottom:'1px solid var(--rule)',
            }}>
              <div style={{
                width:16, height:16, marginTop:2, flex:'0 0 16px',
                borderRadius:4, border:'1.5px solid var(--rule)',
                background: a.status==='done' ? 'var(--success)' : 'var(--card)',
                display:'grid', placeItems:'center',
              }}>
                {a.status==='done' && <Icon d={LI.check2} size={10} stroke="#fff" strokeWidth={2.4}/>}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, lineHeight:1.4, color: a.status==='done' ? 'var(--ink-4)' : 'var(--ink-2)',
                              textDecoration: a.status==='done' ? 'line-through' : 'none' }}>{a.title}</div>
                <div style={{ display:'flex', gap:8, marginTop:4, fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>
                  <span>Due {a.due}</span>
                  {a.status==='open' && <span style={{ color: a.daysLeft<=2?'var(--danger)':'var(--ink-4)' }}>· {a.daysLeft}d left</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* fret progress on current focus song */}
      <Card>
        <CardHeader eyebrow="Currently working on" title="Blackbird" />
        <div style={{ padding:'0 24px 22px' }}>
          <FretProgress status="started" frets={5} width={300} height={32} />
          <div style={{ marginTop:10, fontSize:12, color:'var(--ink-3)', lineHeight:1.55 }}>
            On <strong style={{ color:'var(--ink-2)', fontWeight:500 }}>fret 1</strong>. Next milestone: play through 1–8 from memory.
          </div>
        </div>
      </Card>
    </div>
  </div>
);

// ─── Stat tile ────────────────────────────────────────────
const StatTile = ({ label, value, unit, sub, trendUp }) => (
  <div>
    <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)',
                  textTransform:'uppercase', letterSpacing:'.14em', marginBottom:6 }}>{label}</div>
    <div style={{ display:'flex', alignItems:'baseline', gap:4 }}>
      <span style={{ fontFamily:'var(--serif)', fontSize:32, fontWeight:500, letterSpacing:'-0.02em', lineHeight:1 }}>{value}</span>
      {unit && <span style={{ fontFamily:'var(--mono)', fontSize:13, color:'var(--ink-4)' }}>{unit}</span>}
    </div>
    {sub && <div style={{ fontFamily:'var(--mono)', fontSize:11, color: trendUp ? 'var(--success)' : 'var(--ink-4)', marginTop:4 }}>{sub}</div>}
  </div>
);

// ─── Lessons tab ──────────────────────────────────────────
const SDLessonsTab = ({ studentLessons }) => (
  <Card>
    <CardHeader eyebrow="All lessons" title={`${studentLessons.length} lessons total`}/>
    <div style={{ padding:'0 24px 22px' }}>
      {studentLessons.map((l,i)=>{
        return (
          <div key={l.id} style={{
            display:'grid', gridTemplateColumns:'56px 1fr 220px 110px 120px',
            gap:14, padding:'14px 0',
            borderTop: i===0?'1px solid var(--rule)':'none',
            borderBottom:'1px solid var(--rule)',
            alignItems:'center',
          }}>
            <DateBlock iso={l.scheduledAt}/>
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:2 }}>
                <span style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)',
                               padding:'2px 6px', background:'var(--rule-2)', borderRadius:4 }}>#{l.number}</span>
                <span style={{ fontFamily:'var(--serif)', fontSize:15, fontStyle:l.title?'normal':'italic',
                               color: l.title?'var(--ink)':'var(--ink-4)', fontWeight:500 }}>
                  {l.title || 'Untitled lesson'}
                </span>
              </div>
              <div style={{ fontSize:12, color:'var(--ink-4)' }}>{l.notes || '—'}</div>
            </div>
            <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
              {l.songs.slice(0,3).map(s=>{
                const song = songById(s.songId);
                return <span key={s.songId} style={{
                  fontFamily:'var(--mono)', fontSize:10, padding:'3px 7px',
                  background:'var(--paper)', border:'1px solid var(--rule)',
                  borderRadius:4, color:'var(--ink-3)',
                }}>{song.title.length>18?song.title.slice(0,16)+'…':song.title}</span>;
              })}
            </div>
            <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-3)' }}>
              {formatLessonTime(l.scheduledAt)} · {l.duration}m
            </div>
            <LessonStatusPill status={l.status} compact />
          </div>
        );
      })}
    </div>
  </Card>
);

// ─── Repertoire tab ───────────────────────────────────────
const SDRepertoireTab = ({ student }) => {
  const songs = [
    { id:'sg-bb', status:'started',     since:'Apr 16', mins:42 },
    { id:'sg-ls', status:'remembered',  since:'Mar 5',  mins:96 },
    { id:'sg-ww', status:'mastered',    since:'Feb 12', mins:140 },
    { id:'sg-hc', status:'with_author', since:'Mar 28', mins:78 },
    { id:'sg-tr', status:'started',     since:'Apr 8',  mins:22 },
  ];
  return (
    <Card>
      <CardHeader eyebrow="Songs they're learning" title={`Repertoire · ${songs.length}`} action={<button style={btnPrimary}><Icon d={LI.plusSmall} size={12} stroke="var(--paper)"/> Assign song</button>}/>
      <div style={{ padding:'0 24px 22px' }}>
        {songs.map((sg,i)=>{
          const song = songById(sg.id);
          return (
            <div key={sg.id} style={{
              display:'grid', gridTemplateColumns:'42px 1fr 280px 90px',
              gap:14, padding:'16px 0',
              borderTop: i===0?'1px solid var(--rule)':'none',
              borderBottom:'1px solid var(--rule)', alignItems:'center',
            }}>
              <div style={{
                width:42, height:42, borderRadius:6,
                background:'linear-gradient(135deg, var(--gold-dim), var(--gold-2))',
                display:'grid', placeItems:'center', color:'#fff',
                fontFamily:'var(--serif)', fontSize:14, fontWeight:500,
                boxShadow:'inset 0 -1px 0 rgba(0,0,0,.2)',
              }}>{song.key}</div>
              <div>
                <div style={{ fontFamily:'var(--serif)', fontSize:16, fontStyle:'italic', fontWeight:500 }}>{song.title}</div>
                <div style={{ fontSize:12, color:'var(--ink-4)', fontFamily:'var(--mono)' }}>
                  {song.author} · added {sg.since}
                </div>
              </div>
              <StageStepper status={sg.status} readOnly size="md" />
              <div style={{ textAlign:'right' }}>
                <div style={{ fontFamily:'var(--mono)', fontSize:14, fontWeight:500, color:'var(--ink-2)' }}>{sg.mins}m</div>
                <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>practiced</div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

// ─── Practice tab ─────────────────────────────────────────
const SDPracticeTab = ({ student }) => {
  // 12 weeks x 7 days heatmap data, gold scale
  const weeks = 12;
  const days = 7;
  const data = React.useMemo(() => {
    const out = [];
    for (let w = 0; w < weeks; w++) {
      const row = [];
      for (let d = 0; d < days; d++) {
        // deterministic-ish pseudo random based on indices
        const seed = (w*7 + d + student.id.length) * 9301 % 233280 / 233280;
        const v = seed < 0.25 ? 0 : seed < 0.5 ? 1 : seed < 0.75 ? 2 : seed < 0.92 ? 3 : 4;
        row.push(v);
      }
      out.push(row);
    }
    return out;
  }, [student.id]);
  const tints = ['var(--rule-2)', '#fbf1d3', '#f0d985', '#e0b948', '#c89523'];
  const dayLabels = ['M','T','W','T','F','S','S'];

  return (
    <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:20 }}>
      <Card>
        <CardHeader eyebrow="Practice heatmap" title="Last 12 weeks" action={<span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>14h 22m total</span>}/>
        <div style={{ padding:'0 24px 28px' }}>
          <div style={{ display:'grid', gridTemplateColumns:`auto repeat(${days}, 1fr)`, gap:4, fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>
            <div></div>
            {dayLabels.map((d,i)=><div key={i} style={{ textAlign:'center', paddingBottom:6, letterSpacing:'.1em' }}>{d}</div>)}
            {data.map((row, wi) => (
              <React.Fragment key={wi}>
                <div style={{ paddingRight:8, alignSelf:'center', textTransform:'uppercase', letterSpacing:'.12em' }}>
                  {wi % 2 === 0 ? `W${weeks-wi}` : ''}
                </div>
                {row.map((v, di) => (
                  <div key={di} style={{
                    aspectRatio:'1', borderRadius:3,
                    background: tints[v], border:'1px solid var(--rule-2)',
                  }} title={`${v*15} min`}/>
                ))}
              </React.Fragment>
            ))}
          </div>
          {/* legend */}
          <div style={{ marginTop:14, display:'flex', alignItems:'center', gap:8, fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>
            <span>Less</span>
            {tints.map((t,i)=><span key={i} style={{ width:14, height:14, borderRadius:3, background:t, border:'1px solid var(--rule-2)' }}/>)}
            <span>More</span>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader eyebrow="By the numbers" title="Practice trends" />
        <div style={{ padding:'0 24px 22px', display:'flex', flexDirection:'column', gap:16 }}>
          <SDTrendRow label="This week" value="3h 40m" sub="+22%" up />
          <SDTrendRow label="Daily avg" value="32m" sub="vs goal: 30m" up />
          <SDTrendRow label="Longest session" value="58m" sub="Sun Apr 13" />
          <SDTrendRow label="Most-played song" value="Blackbird" sub="42m last 30d" />
          <SDTrendRow label="Days skipped (30d)" value="6" sub="-4 vs prev" up />
        </div>
      </Card>
    </div>
  );
};

const SDTrendRow = ({ label, value, sub, up }) => (
  <div style={{ display:'grid', gridTemplateColumns:'1fr auto', alignItems:'center', gap:12, paddingBottom:10, borderBottom:'1px solid var(--rule-2)' }}>
    <div>
      <div style={{ fontSize:13, color:'var(--ink-3)' }}>{label}</div>
      <div style={{ fontFamily:'var(--mono)', fontSize:11, color: up ? 'var(--success)' : 'var(--ink-4)', marginTop:2 }}>{sub}</div>
    </div>
    <div style={{ fontFamily:'var(--serif)', fontSize:22, fontWeight:500, color:'var(--ink)' }}>{value}</div>
  </div>
);

Object.assign(window, { StudentDetail });
