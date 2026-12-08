// Empty + loading state variants of the teacher dashboard.
// Two artboards: EmptyTeacherDash (no students yet), LoadingTeacherDash (skeletons).

const EmptyTeacherDash = ({ width = 1440, height = 1024 }) => (
  <div className="app-viewport" style={{
    width, height, display:'flex', background:'var(--ivory)',
    color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden',
    borderRadius:'var(--radius-lg)',
  }}>
    <SidebarNav active="home"/>
    <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
      <TopBar variant="teacher"/>
      <div style={{ flex:1, overflowY:'auto', padding:'32px 32px 60px' }}>
        {/* greeting */}
        <div style={{ marginBottom:24 }}>
          <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.16em' }}>Thursday, April 23 · 2026</div>
          <h1 style={{ margin:'4px 0 6px', fontFamily:'var(--serif)', fontWeight:400, fontSize:42, letterSpacing:'-0.02em' }}>Good morning, Sarah.</h1>
          <p style={{ margin:0, fontSize:14, color:'var(--ink-3)', maxWidth:680 }}>You're brand new here — let's get your first student in. Most things on this page light up once you have one.</p>
        </div>

        {/* Big empty hero */}
        <Card>
          <div style={{ padding:'56px 40px', textAlign:'center', position:'relative', overflow:'hidden' }}>
            {/* decorative tab lines */}
            <div style={{ position:'absolute', inset:0, opacity:.5, pointerEvents:'none' }}>
              <StaffLines width="100%" height={300} count={6} color="var(--rule-2)"/>
            </div>
            <div style={{ position:'relative' }}>
              <div style={{
                width:84, height:84, margin:'0 auto 18px',
                borderRadius:'50%', background:'var(--gold-tint)',
                border:'1px solid var(--gold-dim)',
                display:'grid', placeItems:'center',
              }}>
                <Icon d={I.students} size={36} stroke="var(--gold-2)" strokeWidth={1.3}/>
              </div>
              <h2 style={{ margin:'0 0 8px', fontFamily:'var(--serif)', fontWeight:400, fontSize:32, letterSpacing:'-0.02em', fontStyle:'italic' }}>
                No students yet.
              </h2>
              <p style={{ margin:'0 auto 22px', fontSize:14, color:'var(--ink-3)', maxWidth:480, lineHeight:1.55 }}>
                Invite your first student by email, or import them from a CSV. They'll get a magic link, set their goals, and you'll see them here.
              </p>
              <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
                <button style={{ ...btnPrimary, padding:'12px 22px' }}><Icon d={LI.plusSmall} size={12} stroke="var(--paper)"/> Invite a student</button>
                <button style={{ ...btnGhost, padding:'12px 18px' }}>Import CSV</button>
                <button style={{ ...btnGhost, padding:'12px 18px', color:'var(--gold-2)' }}>Add a sample student</button>
              </div>
              <div style={{ marginTop:16, fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>
                ↳ Average teacher gets their first student in <strong style={{ color:'var(--ink-3)', fontWeight:500 }}>under 4 minutes</strong>
              </div>
            </div>
          </div>
        </Card>

        {/* placeholder secondary */}
        <div style={{ marginTop:20, display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:20 }}>
          {[
            { eyebrow:"Today's schedule", title:'Your day will live here.', cta:'+ Schedule a lesson' },
            { eyebrow:'Needs attention', title:'Nothing flagged — yet.', cta:'See how this works' },
            { eyebrow:'Song library', title:'Your song library is empty.', cta:'+ Add your first song' },
          ].map(c=>(
            <Card key={c.eyebrow}>
              <div style={{ padding:'20px 22px' }}>
                <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>{c.eyebrow}</div>
                <div style={{ marginTop:10, fontFamily:'var(--serif)', fontSize:17, fontWeight:400, fontStyle:'italic', color:'var(--ink-3)', lineHeight:1.3 }}>{c.title}</div>
                <button style={{
                  marginTop:14, padding:'7px 12px',
                  border:'1px dashed var(--rule)', background:'transparent',
                  color:'var(--gold-2)', borderRadius:6, fontSize:12, cursor:'pointer',
                  fontFamily:'var(--sans)',
                }}>{c.cta}</button>
              </div>
            </Card>
          ))}
        </div>

        {/* onboarding checklist */}
        <div style={{
          marginTop:24, padding:'18px 22px',
          background:'var(--paper)', border:'1px solid var(--rule)', borderRadius:12,
        }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14 }}>
            <div>
              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.14em' }}>Getting started · 2 of 5 done</div>
              <h3 style={{ margin:'4px 0 0', fontFamily:'var(--serif)', fontSize:20, fontWeight:500, letterSpacing:'-0.01em' }}>Set up your studio</h3>
            </div>
            <div style={{ width:120, height:6, background:'var(--rule)', borderRadius:3, overflow:'hidden' }}>
              <div style={{ width:'40%', height:'100%', background:'var(--gold-2)' }}/>
            </div>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(5, 1fr)', gap:10 }}>
            {[
              { t:'Set studio name', done:true },
              { t:'Add your logo', done:true },
              { t:'Invite first student', done:false, active:true },
              { t:'Add 3 songs to library', done:false },
              { t:'Schedule first lesson', done:false },
            ].map((c,i)=>(
              <div key={i} style={{
                padding:'12px 14px', borderRadius:8,
                border: c.active ? '1.5px solid var(--gold-2)' : '1px solid var(--rule)',
                background: c.active ? 'var(--gold-tint)' : c.done ? 'var(--card)' : 'var(--card)',
                opacity: c.done ? .6 : 1,
              }}>
                <div style={{
                  width:18, height:18, borderRadius:'50%',
                  background: c.done ? 'var(--success)' : 'transparent',
                  border: c.done ? 'none' : '1.5px solid var(--rule)',
                  display:'grid', placeItems:'center', color:'#fff', fontSize:10, marginBottom:8,
                }}>{c.done && '✓'}</div>
                <div style={{ fontSize:12, fontWeight: c.active ? 500 : 400, color: c.done ? 'var(--ink-4)' : 'var(--ink-2)', textDecoration: c.done?'line-through':'none' }}>{c.t}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
);

// ─── Loading skeleton ─────────────────────────────────────
const Sk = ({ w='100%', h=14, r=4, style }) => (
  <div style={{
    width: w, height: h, borderRadius: r,
    background:'linear-gradient(90deg, var(--rule-2) 0%, var(--rule) 50%, var(--rule-2) 100%)',
    backgroundSize:'200% 100%',
    animation:'skshimmer 1.6s linear infinite',
    ...style,
  }}/>
);

const LoadingTeacherDash = ({ width = 1440, height = 1024 }) => (
  <div className="app-viewport" style={{
    width, height, display:'flex', background:'var(--ivory)',
    color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden',
    borderRadius:'var(--radius-lg)',
  }}>
    <style>{`@keyframes skshimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }`}</style>
    <SidebarNav active="home"/>
    <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
      <TopBar variant="teacher"/>
      <div style={{ flex:1, overflowY:'auto', padding:'32px 32px 60px' }}>
        <div style={{ marginBottom:24 }}>
          <Sk w={220} h={12} style={{ marginBottom:10 }}/>
          <Sk w={420} h={36} style={{ marginBottom:8 }}/>
          <Sk w={580} h={14}/>
        </div>

        {/* hero spine + side */}
        <div style={{ display:'grid', gridTemplateColumns:'1.45fr 1fr', gap:20 }}>
          <Card>
            <div style={{ padding:'22px 24px' }}>
              <Sk w={140} h={10} style={{ marginBottom:12 }}/>
              <Sk w={260} h={24} style={{ marginBottom:18 }}/>
              {[1,2,3].map(i=>(
                <div key={i} style={{ display:'flex', gap:14, padding:'14px 0', borderTop: i>1?'1px solid var(--rule-2)':'none' }}>
                  <Sk w={56} h={72} r={8}/>
                  <div style={{ flex:1 }}>
                    <Sk w={120} h={12} style={{ marginBottom:8 }}/>
                    <Sk w={220} h={18} style={{ marginBottom:8 }}/>
                    <Sk w={300} h={12}/>
                  </div>
                  <Sk w={70} h={18}/>
                </div>
              ))}
            </div>
          </Card>
          <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
            <Card>
              <div style={{ padding:'22px 24px' }}>
                <Sk w={140} h={10} style={{ marginBottom:12 }}/>
                <Sk w={200} h={20} style={{ marginBottom:18 }}/>
                {[1,2,3].map(i=>(
                  <div key={i} style={{ display:'flex', gap:12, alignItems:'center', padding:'10px 0', borderTop: i>1?'1px solid var(--rule-2)':'none' }}>
                    <Sk w={32} h={32} r={'50%'}/>
                    <div style={{ flex:1 }}>
                      <Sk w={120} h={12} style={{ marginBottom:6 }}/>
                      <Sk w={180} h={10}/>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <div style={{ padding:'22px 24px' }}>
                <Sk w={120} h={10} style={{ marginBottom:12 }}/>
                <Sk w={'80%'} h={14} style={{ marginBottom:8 }}/>
                <Sk w={'70%'} h={14} style={{ marginBottom:8 }}/>
                <Sk w={'60%'} h={14}/>
              </div>
            </Card>
          </div>
        </div>

        {/* lower row */}
        <div style={{ marginTop:20, display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
          {[1,2].map(i=>(
            <Card key={i}>
              <div style={{ padding:'22px 24px' }}>
                <Sk w={140} h={10} style={{ marginBottom:12 }}/>
                <Sk w={220} h={22} style={{ marginBottom:18 }}/>
                <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14 }}>
                  {[1,2,3,4].map(j=>(<div key={j}>
                    <Sk w={'80%'} h={10} style={{ marginBottom:8 }}/>
                    <Sk w={'60%'} h={26}/>
                  </div>))}
                </div>
              </div>
            </Card>
          ))}
        </div>

        <div style={{ marginTop:24, textAlign:'center', fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>
          Tuning up — loading your studio…
        </div>
      </div>
    </div>
  </div>
);

Object.assign(window, { EmptyTeacherDash, LoadingTeacherDash });
