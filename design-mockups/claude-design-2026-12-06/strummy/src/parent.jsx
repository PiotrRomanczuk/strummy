// Parent view — dashboard for a parent of a young student.
// "How is my kid doing?" Practice log, upcoming lessons, teacher's notes, billing snapshot.

const ParentDash = ({ width = 1440, height = 1024 }) => {
  // Family with one child: Lily Park (s3)
  const child = STUDENTS[2];

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex', background:'var(--ivory)',
      color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      {/* slim parent sidebar — only what they need */}
      <aside style={{
        width:208, flex:'0 0 208px', background:'var(--paper)',
        borderRight:'1px solid var(--rule)', padding:'16px 12px',
        display:'flex', flexDirection:'column', gap:4,
      }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, padding:'6px 8px 12px' }}>
          <div style={{
            width:28, height:28, borderRadius:8,
            background:'linear-gradient(135deg, var(--gold), var(--gold-2))',
            display:'grid', placeItems:'center', color:'#fff',
          }}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
              <path d="M5 19c0-3 2-5 4-6s2-4 5-4 5 3 5 3-2 2-5 2-3 2-5 3-4 2-4 2z"/>
            </svg>
          </div>
          <div style={{ lineHeight:1.1 }}>
            <div style={{ fontFamily:'var(--serif)', fontSize:17, fontWeight:600, letterSpacing:'-0.01em' }}>Strummy</div>
            <div style={{ color:'var(--ink-4)', fontSize:11, textTransform:'uppercase', letterSpacing:'.1em' }}>Parent</div>
          </div>
        </div>

        <div style={{ marginTop:8, padding:'8px 10px 4px', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', fontWeight:500 }}>Family</div>
        {[
          { k:'home', icon:I.home, label:'Overview' },
          { k:'lily', icon:I.students, label:'Lily', sub:'Beginner · 1 yr', active:true },
        ].map(it=>(
          <div key={it.k} style={{
            display:'flex', alignItems:'center', gap:10, padding:'7px 10px',
            borderRadius:8, color: it.active ? 'var(--ink)' : 'var(--ink-3)',
            background: it.active ? 'var(--rule-2)' : 'transparent',
            fontWeight: it.active ? 500 : 400,
            position:'relative', cursor:'pointer',
          }}>
            {it.active && <span style={{ position:'absolute', left:-12, top:8, bottom:8, width:3, background:'var(--gold)', borderRadius:'0 3px 3px 0' }}/>}
            <Icon d={it.icon} size={15}/>
            <div style={{ minWidth:0 }}>
              <div>{it.label}</div>
              {it.sub && <div style={{ fontSize:10, color:'var(--ink-4)', fontFamily:'var(--mono)' }}>{it.sub}</div>}
            </div>
          </div>
        ))}

        <div style={{ marginTop:8, padding:'8px 10px 4px', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', fontWeight:500 }}>For you</div>
        {[
          { k:'schedule', icon:I.calendar, label:'Schedule' },
          { k:'messages', icon:I.assign, label:'Messages', badge:1 },
          { k:'billing', icon:I.stats, label:'Billing' },
        ].map(it=>(
          <div key={it.k} style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 10px', borderRadius:8, color:'var(--ink-3)', cursor:'pointer' }}>
            <Icon d={it.icon} size={15}/>
            <span style={{ flex:1 }}>{it.label}</span>
            {it.badge && <span style={{ background:'var(--danger)', color:'#fff', fontFamily:'var(--mono)', fontSize:10, padding:'1px 6px', borderRadius:99 }}>{it.badge}</span>}
          </div>
        ))}

        <div style={{ marginTop:'auto', borderTop:'1px solid var(--rule)', paddingTop:10, display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ width:30, height:30, borderRadius:'50%', background:'#3a7d3a', color:'#fff', display:'grid', placeItems:'center', fontSize:12, fontWeight:500 }}>JJ</div>
          <div style={{ flex:1, lineHeight:1.15 }}>
            <div style={{ fontSize:13, fontWeight:500 }}>Jenny Johnson</div>
            <div style={{ fontSize:11, color:'var(--ink-4)' }}>Parent</div>
          </div>
        </div>
      </aside>

      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <div style={{ height:56, flex:'0 0 56px', borderBottom:'1px solid var(--rule)', background:'var(--paper)', display:'flex', alignItems:'center', padding:'0 20px', gap:14 }}>
          <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>
            Family overview
          </div>
          <div style={{ flex:1 }}/>
          <button style={btnGhost}><Icon d={LI.email} size={12}/> Message Sarah</button>
          <button style={{ ...btnPrimary, background:'var(--gold-2)' }}><Icon d={LI.plusSmall} size={12} stroke="#fff"/> Reschedule</button>
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'28px 32px 60px' }}>
          {/* Hero */}
          <div style={{ display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:24, marginBottom:24 }}>
            <div>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.16em' }}>Thursday, April 23</div>
              <h1 style={{ margin:'4px 0 8px', fontFamily:'var(--serif)', fontWeight:400, fontSize:42, letterSpacing:'-0.02em' }}>
                Lily is <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>on a roll</em>.
              </h1>
              <p style={{ margin:0, fontSize:14, color:'var(--ink-3)', lineHeight:1.6, maxWidth:620 }}>
                She's practiced <strong style={{ color:'var(--ink-2)', fontWeight:500 }}>4 of 5</strong> days this week —
                a personal best. Her teacher is introducing barre chords today, which is a big milestone for beginners.
                You don't need to do anything; we just thought you'd want to know.
              </p>
              <div style={{ marginTop:18, display:'flex', gap:8 }}>
                <button style={btnPrimary}><Icon d={LI.email} size={12} stroke="var(--paper)"/> Encourage Lily</button>
                <button style={btnGhost}>See her week →</button>
              </div>
            </div>

            {/* Today's lesson card */}
            <div style={{
              background:'var(--card)', border:'1px solid var(--rule)', borderRadius:14,
              padding:'18px 20px',
              boxShadow:'0 12px 28px -18px rgba(26,22,19,.18)',
              position:'relative', overflow:'hidden',
            }}>
              <div style={{ position:'absolute', top:-30, right:-30, width:140, height:140, borderRadius:'50%', background:'var(--gold-tint)', zIndex:0 }}/>
              <div style={{ position:'relative', zIndex:1 }}>
                <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.16em', fontWeight:600 }}>Today · 6:30 PM</div>
                <h3 style={{ margin:'6px 0 4px', fontFamily:'var(--serif)', fontSize:24, fontWeight:500, letterSpacing:'-0.01em' }}>Lily's lesson with Sarah</h3>
                <div style={{ fontSize:13, color:'var(--ink-3)' }}>45 min · in <strong style={{ color:'var(--ink-2)', fontWeight:500 }}>4h 12m</strong></div>

                <div style={{ marginTop:16, paddingTop:14, borderTop:'1px solid var(--rule)', display:'flex', alignItems:'center', gap:10 }}>
                  <div style={{ width:34, height:34, borderRadius:'50%', background:'#1a1613', color:'#fff', display:'grid', placeItems:'center', fontSize:12, fontWeight:600 }}>SC</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, fontWeight:500 }}>Sarah Chen</div>
                    <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>In-person · Inner Sunset studio</div>
                  </div>
                  <button style={{ padding:'6px 10px', background:'transparent', border:'1px solid var(--rule)', borderRadius:6, fontSize:12, color:'var(--ink-3)', cursor:'pointer' }}>Reschedule</button>
                </div>
              </div>
            </div>
          </div>

          {/* main grid */}
          <div style={{ display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:20 }}>
            {/* LEFT */}
            <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
              {/* practice week */}
              <Card>
                <CardHeader eyebrow="This week" title="Lily's practice" action={<span style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--success)' }}>+18 min vs last wk</span>}/>
                <div style={{ padding:'0 24px 24px' }}>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(7, 1fr)', gap:10 }}>
                    {[
                      { d:'M', n:20, m:18, label:'Mon' },
                      { d:'T', n:21, m:25, label:'Tue' },
                      { d:'W', n:22, m:0,  label:'Wed', skip:true },
                      { d:'T', n:23, m:32, label:'Thu', today:true },
                      { d:'F', n:24, m:0,  label:'Fri', future:true },
                      { d:'S', n:25, m:0,  label:'Sat', future:true },
                      { d:'S', n:26, m:0,  label:'Sun', future:true },
                    ].map((day,i)=>(
                      <div key={i} style={{
                        padding:'12px 8px', borderRadius:8, textAlign:'center',
                        background: day.today ? 'var(--gold-tint)' : day.skip ? 'transparent' : 'var(--paper)',
                        border:'1px solid', borderColor: day.today ? 'var(--gold-dim)' : 'var(--rule)',
                        opacity: day.future ? .5 : 1,
                      }}>
                        <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>{day.d}</div>
                        <div style={{ fontFamily:'var(--serif)', fontSize:22, fontWeight:500, marginTop:2, color: day.skip ? 'var(--ink-4)' : 'var(--ink)' }}>{day.n}</div>
                        {/* bar */}
                        <div style={{ height:50, display:'flex', flexDirection:'column-reverse', alignItems:'center', marginTop:8 }}>
                          {day.m > 0 ? (
                            <div style={{
                              width:14, height:`${Math.min(100, day.m*2)}%`,
                              background:'var(--gold-2)', borderRadius:'2px 2px 0 0',
                            }}/>
                          ) : day.skip ? (
                            <div style={{ width:14, height:'8%', background:'var(--rule)', borderRadius:'2px 2px 0 0', alignSelf:'flex-end' }}/>
                          ) : null}
                        </div>
                        <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-3)', marginTop:6 }}>{day.skip ? '—' : day.m > 0 ? `${day.m}m` : day.today ? 'today' : ''}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop:16, paddingTop:14, borderTop:'1px solid var(--rule)', display:'flex', justifyContent:'space-between', fontSize:13 }}>
                    <span style={{ color:'var(--ink-4)' }}>This week so far</span>
                    <span><strong style={{ fontFamily:'var(--serif)', fontSize:18, fontWeight:500 }}>1h 15m</strong> of <span style={{ color:'var(--ink-4)' }}>2h goal</span></span>
                  </div>
                </div>
              </Card>

              {/* teacher's note */}
              <Card>
                <CardHeader eyebrow="From Sarah, Apr 21" title="Recent note about Lily"/>
                <div style={{ padding:'0 24px 24px' }}>
                  <div style={{
                    padding:'18px 20px', background:'var(--paper)',
                    border:'1px solid var(--rule)', borderRadius:10,
                    position:'relative',
                  }}>
                    <span style={{
                      position:'absolute', top:-10, left:18, padding:'2px 10px',
                      background:'var(--card)', border:'1px solid var(--rule)',
                      borderRadius:99, fontFamily:'var(--mono)', fontSize:10,
                      color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.14em',
                    }}>Teacher · Sarah Chen</span>
                    <p style={{ margin:'0 0 10px', fontFamily:'var(--serif)', fontSize:17, fontStyle:'italic', fontWeight:400, lineHeight:1.5, color:'var(--ink-2)' }}>
                      "Lily had a great session today. We worked through Am–C–D–F at 80 BPM and it's solid. Today we'll introduce the F-shape barre — totally normal if it sounds buzzy for the first few weeks. Encourage her not to give up."
                    </p>
                    <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>Apr 21, after Lesson #34</div>
                  </div>
                </div>
              </Card>

              {/* upcoming */}
              <Card>
                <CardHeader eyebrow="Coming up" title="Schedule" action={<button style={btnGhost}>See all</button>}/>
                <div style={{ padding:'0 24px 22px' }}>
                  {[
                    { date:'2026-04-23T18:30:00', title:'Lesson #35 · Barre chord intro',  today:true },
                    { date:'2026-04-28T18:30:00', title:'Lesson #36',                       sub:'Continue F-barre · Am arpeggio' },
                    { date:'2026-05-02T14:00:00', title:'Spring recital · invite + waiver', sub:'RSVP required by Apr 28', flag:'event' },
                    { date:'2026-05-05T18:30:00', title:'Lesson #37',                       sub:'' },
                  ].map((it,i,arr)=>{
                    const d = formatLessonDate(it.date);
                    return (
                      <div key={i} style={{
                        display:'grid', gridTemplateColumns:'56px 1fr 90px',
                        gap:14, padding:'14px 0', alignItems:'center',
                        borderTop: i===0?'1px solid var(--rule)':'none',
                        borderBottom: '1px solid var(--rule)',
                      }}>
                        <DateBlock iso={it.date}/>
                        <div>
                          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                            {it.today && <span style={{ fontFamily:'var(--mono)', fontSize:9, padding:'2px 6px', background:'var(--gold-tint)', color:'var(--gold-2)', borderRadius:4, fontWeight:600, textTransform:'uppercase', letterSpacing:'.12em' }}>TODAY</span>}
                            {it.flag === 'event' && <span style={{ fontFamily:'var(--mono)', fontSize:9, padding:'2px 6px', background:'#b84a3a18', color:'var(--danger)', borderRadius:4, fontWeight:600, textTransform:'uppercase', letterSpacing:'.12em' }}>EVENT</span>}
                          </div>
                          <div style={{ fontSize:14, marginTop:2, fontWeight:500 }}>{it.title}</div>
                          {it.sub && <div style={{ fontSize:12, color:'var(--ink-4)', marginTop:2 }}>{it.sub}</div>}
                        </div>
                        <div style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--ink-3)', textAlign:'right' }}>{formatLessonTime(it.date)}</div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>

            {/* RIGHT */}
            <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
              {/* child quick stats */}
              <Card>
                <div style={{ padding:'18px 22px', display:'flex', alignItems:'center', gap:14, borderBottom:'1px solid var(--rule)' }}>
                  <div style={{ width:52, height:52, borderRadius:'50%', background:child.color, color:'#fff', display:'grid', placeItems:'center', fontFamily:'var(--serif)', fontSize:20, fontWeight:500 }}>{child.avatar}</div>
                  <div>
                    <div style={{ fontFamily:'var(--serif)', fontSize:20, fontWeight:500, letterSpacing:'-0.01em' }}>{child.name}</div>
                    <div style={{ fontSize:12, color:'var(--ink-4)', fontFamily:'var(--mono)' }}>{child.level} · {child.years} years</div>
                  </div>
                </div>
                <div style={{ padding:'18px 22px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                  <SmallStat label="Streak" value={child.streak} unit="weeks"/>
                  <SmallStat label="Songs" value={child.songs} sub={`${child.mastered} mastered`}/>
                  <SmallStat label="Progress" value={`${child.progress}%`} sub="this term"/>
                  <SmallStat label="Last practice" value="Yesterday" sub="32 min"/>
                </div>
              </Card>

              {/* repertoire */}
              <Card>
                <CardHeader eyebrow="Songs she's learning" title="Repertoire"/>
                <div style={{ padding:'0 24px 22px' }}>
                  {[
                    { t:'House of the Rising Sun', k:'Am', st:'started' },
                    { t:'Mr. Tambourine Man',      k:'D',  st:'remembered' },
                    { t:'Scarborough Fair',        k:'Am', st:'mastered' },
                  ].map((s,i,arr)=>(
                    <div key={i} style={{
                      display:'grid', gridTemplateColumns:'32px 1fr 110px',
                      gap:10, padding:'12px 0', alignItems:'center',
                      borderTop: i===0?'1px solid var(--rule)':'none',
                      borderBottom: '1px solid var(--rule)',
                    }}>
                      <div style={{ width:32, height:32, borderRadius:5, background:'linear-gradient(135deg, var(--gold-dim), var(--gold-2))', color:'#fff', display:'grid', placeItems:'center', fontFamily:'var(--serif)', fontSize:11, fontWeight:500 }}>{s.k}</div>
                      <div style={{ fontFamily:'var(--serif)', fontSize:14, fontStyle:'italic', fontWeight:500 }}>{s.t}</div>
                      <StageStepper status={s.st} readOnly size="sm"/>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Billing card */}
              <Card>
                <CardHeader eyebrow="Billing" title="April invoice"/>
                <div style={{ padding:'0 24px 22px' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline' }}>
                    <span style={{ fontSize:13, color:'var(--ink-3)' }}>4 lessons × $45</span>
                    <span style={{ fontFamily:'var(--serif)', fontSize:28, fontWeight:500 }}>$180</span>
                  </div>
                  <div style={{ marginTop:8, fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>Auto-paid May 1 · Mastercard ••4242</div>
                  <div style={{ marginTop:14, display:'flex', gap:6 }}>
                    <button style={{ ...btnGhost, flex:1, justifyContent:'center' }}>View invoice</button>
                    <button style={{ ...btnGhost, flex:1, justifyContent:'center' }}>Payment method</button>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const SmallStat = ({ label, value, unit, sub }) => (
  <div>
    <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>{label}</div>
    <div style={{ display:'flex', alignItems:'baseline', gap:4, marginTop:4 }}>
      <span style={{ fontFamily:'var(--serif)', fontSize:24, fontWeight:500, letterSpacing:'-0.02em', lineHeight:1 }}>{value}</span>
      {unit && <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{unit}</span>}
    </div>
    {sub && <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', marginTop:2 }}>{sub}</div>}
  </div>
);

Object.assign(window, { ParentDash });
