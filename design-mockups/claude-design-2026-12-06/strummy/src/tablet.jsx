// Tablet — iPad-on-music-stand teacher view during a LIVE lesson.
// 1180 × 820 landscape. Optimized for glance-from-3-feet-away reading.
// Big timer, current song hero, chord chart visible, next-up queue, quick actions.

const TabletLiveLesson = ({ width = 1180, height = 820 }) => {
  const lesson = LESSONS[0]; // L-042 · Emma · Blackbird

  return (
    <div style={{
      width: width + 40, height: height + 40,
      padding: 20,
      borderRadius: 36,
      background:'#1a1613',
      boxShadow:'0 40px 100px -40px rgba(26,22,19,.5), 0 0 0 2px #2a2420',
      position:'relative',
      fontFamily:'var(--sans)',
    }}>
      {/* hardware shell — front camera */}
      <div style={{ position:'absolute', top:'50%', left:8, transform:'translateY(-50%)', width:6, height:6, background:'#2a2420', borderRadius:'50%' }}/>
      <div style={{ position:'absolute', top:14, left:'50%', transform:'translateX(-50%)', width:8, height:8, background:'#0a0907', borderRadius:'50%', boxShadow:'inset 0 0 1px rgba(255,255,255,.3)' }}/>

      {/* viewport */}
      <div style={{
        width, height, background:'var(--ivory)',
        borderRadius: 18, overflow:'hidden',
        display:'grid', gridTemplateColumns:'1fr 360px',
        position:'relative',
      }}>
        {/* MAIN */}
        <div style={{ padding:'22px 28px', display:'flex', flexDirection:'column', overflow:'hidden' }}>
          {/* top bar */}
          <div style={{ display:'flex', alignItems:'center', gap:14, paddingBottom:14, borderBottom:'1px solid var(--rule)' }}>
            <div style={{
              padding:'5px 10px', borderRadius:6, background:'var(--danger)',
              color:'#fff', fontFamily:'var(--mono)', fontSize:11, fontWeight:600,
              textTransform:'uppercase', letterSpacing:'.14em',
              display:'inline-flex', alignItems:'center', gap:6,
            }}>
              <span style={{ width:8, height:8, borderRadius:'50%', background:'#fff', animation:'pulse 1.5s infinite' }}/>
              LIVE
            </div>
            <Avatar s={lesson.student} size={36}/>
            <div>
              <div style={{ fontSize:14, fontWeight:500 }}>{lesson.student.name}</div>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>Lesson #{lesson.number} · {lesson.duration} min</div>
            </div>
            <div style={{ flex:1 }}/>
            {/* big readable timer */}
            <div style={{
              padding:'8px 16px', background:'var(--ink)', color:'var(--paper)',
              borderRadius:10, fontFamily:'var(--mono)', fontWeight:600, fontSize:24,
              letterSpacing:'.04em', display:'flex', alignItems:'center', gap:10,
            }}>
              <span style={{ width:8, height:8, borderRadius:'50%', background:'var(--gold-dim)' }}/>
              18:42
            </div>
            <button style={{
              padding:'10px 16px', borderRadius:10, border:'none',
              background:'var(--card)', color:'var(--ink-2)', fontSize:14, fontWeight:500, cursor:'pointer',
              border:'1px solid var(--rule)',
            }}>Pause</button>
            <button style={{
              padding:'10px 16px', borderRadius:10, border:'none',
              background:'var(--danger)', color:'#fff', fontSize:14, fontWeight:500, cursor:'pointer',
            }}>End lesson</button>
          </div>

          {/* current song hero */}
          <div style={{ marginTop:18, flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
            <div style={{ display:'flex', alignItems:'baseline', gap:14, marginBottom:14 }}>
              <span style={{
                fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)',
                textTransform:'uppercase', letterSpacing:'.16em', padding:'3px 8px',
                background:'var(--gold-tint)', borderRadius:4, fontWeight:600,
              }}>NOW PLAYING</span>
              <span style={{ fontFamily:'var(--mono)', fontSize:13, color:'var(--ink-4)' }}>Song 1 of 2 · Started</span>
              <div style={{ flex:1 }}/>
              <span style={{ fontFamily:'var(--mono)', fontSize:13, color:'var(--ink-3)' }}>Key G · Capo 0 · 60 BPM</span>
            </div>
            <h1 style={{
              margin:0, fontFamily:'var(--serif)', fontWeight:400,
              fontSize:62, fontStyle:'italic', letterSpacing:'-0.02em', lineHeight:.95,
            }}>Blackbird</h1>
            <div style={{ fontSize:16, color:'var(--ink-3)', fontFamily:'var(--serif)', marginTop:6 }}>The Beatles · 1968</div>

            {/* big chord chart strip */}
            <div style={{ marginTop:22, flex:1, overflow:'hidden' }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.16em', marginBottom:10 }}>Intro · 8 bars</div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(8, 1fr)', gap:8 }}>
                {['G','Am7','G','C','G','D7','G','C'].map((c,i)=>(
                  <div key={i} style={{
                    background:'var(--card)', border:'1px solid var(--rule)',
                    borderRadius:10, padding:'14px 8px 12px', textAlign:'center',
                    position:'relative',
                  }}>
                    {i === 2 && (
                      <div style={{
                        position:'absolute', inset:-3, border:'2px solid var(--gold-2)',
                        borderRadius:13, pointerEvents:'none',
                        boxShadow:'0 0 0 4px rgba(200,149,35,.15)',
                      }}/>
                    )}
                    <div style={{ fontFamily:'var(--serif)', fontSize:32, fontWeight:500, color:'var(--ink)', letterSpacing:'-0.01em', marginBottom:8 }}>{c}</div>
                    <ChordGrid name={c.replace('7','')} size={56}/>
                    <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', marginTop:6, textTransform:'uppercase', letterSpacing:'.1em' }}>m. {i+1}</div>
                  </div>
                ))}
              </div>
              {/* tip strip */}
              <div style={{
                marginTop:18, padding:'14px 18px', background:'var(--paper)',
                border:'1px solid var(--rule)', borderRadius:10,
                display:'flex', alignItems:'flex-start', gap:12,
              }}>
                <span style={{
                  fontFamily:'var(--mono)', fontSize:10, padding:'3px 8px',
                  background:'var(--gold-tint)', color:'var(--gold-2)',
                  borderRadius:4, textTransform:'uppercase', letterSpacing:'.14em',
                  fontWeight:600, flex:'0 0 auto', marginTop:2,
                }}>TIP</span>
                <div style={{ flex:1, fontSize:15, lineHeight:1.55, color:'var(--ink-2)' }}>
                  Right hand stays steady — the thumb should never speed up when the melody gets tricky. Drill bass-string only for 30s before adding melody.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT RAIL */}
        <div style={{
          borderLeft:'1px solid var(--rule)', background:'var(--paper)',
          display:'flex', flexDirection:'column', overflow:'hidden',
        }}>
          {/* lesson progress strip */}
          <div style={{ padding:'18px 22px 14px', borderBottom:'1px solid var(--rule)' }}>
            <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:8 }}>Lesson progress</div>
            <div style={{ height:6, background:'var(--rule)', borderRadius:3, overflow:'hidden' }}>
              <div style={{ width:'42%', height:'100%', background:'var(--gold-2)' }}/>
            </div>
            <div style={{ marginTop:6, fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-3)', display:'flex', justifyContent:'space-between' }}>
              <span>18:42 in</span>
              <span>26:18 left</span>
            </div>
          </div>

          {/* up next */}
          <div style={{ padding:'18px 22px 14px', borderBottom:'1px solid var(--rule)' }}>
            <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:10 }}>Up next</div>
            <div style={{ display:'flex', gap:12, alignItems:'center', padding:'10px 12px', background:'var(--card)', border:'1px solid var(--rule)', borderRadius:8 }}>
              <div style={{ width:42, height:42, borderRadius:6, background:'linear-gradient(135deg, var(--gold-dim), var(--gold-2))', display:'grid', placeItems:'center', color:'#fff', fontFamily:'var(--serif)', fontSize:14, fontWeight:500 }}>C</div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontFamily:'var(--serif)', fontSize:16, fontWeight:500, fontStyle:'italic' }}>Landslide</div>
                <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>Fleetwood Mac · Bridge</div>
              </div>
              <button style={{ padding:'6px 10px', background:'var(--ink)', color:'var(--paper)', border:'none', borderRadius:6, fontSize:12, cursor:'pointer' }}>Switch</button>
            </div>
          </div>

          {/* quick mark — touch-sized */}
          <div style={{ padding:'18px 22px 14px', borderBottom:'1px solid var(--rule)' }}>
            <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:10 }}>Mark this song</div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(2, 1fr)', gap:8 }}>
              {[
                ['To learn', false],
                ['Started', true],
                ['Remembered', false],
                ['Mastered', false],
              ].map(([t, on])=>(
                <button key={t} style={{
                  padding:'14px 8px', borderRadius:8, fontSize:14, cursor:'pointer',
                  border: on ? '1.5px solid var(--gold-2)' : '1px solid var(--rule)',
                  background: on ? 'var(--gold-tint)' : 'var(--card)',
                  color: on ? 'var(--ink)' : 'var(--ink-2)',
                  fontWeight: on ? 500 : 400,
                  minHeight: 50,
                }}>{t}</button>
              ))}
            </div>
          </div>

          {/* quick note */}
          <div style={{ padding:'18px 22px 14px', flex:1, display:'flex', flexDirection:'column' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>Quick note</div>
              <button style={{ padding:'4px 10px', background:'var(--gold-2)', color:'#fff', border:'none', borderRadius:6, fontSize:11, cursor:'pointer', display:'inline-flex', alignItems:'center', gap:5 }}>
                <Icon d={LI.mic} size={11} stroke="#fff"/> Voice
              </button>
            </div>
            <textarea
              defaultValue="Bass steady at 60. Melody on B-string still hesitant after bar 4."
              style={{
                width:'100%', flex:1, padding:'12px 14px',
                border:'1px solid var(--rule)', borderRadius:8, background:'var(--card)',
                fontFamily:'var(--sans)', fontSize:14, lineHeight:1.5, resize:'none',
                color:'var(--ink)',
              }}/>
          </div>

          {/* bottom actions */}
          <div style={{ padding:'14px 22px 18px', borderTop:'1px solid var(--rule)', display:'flex', gap:8 }}>
            <button style={{
              flex:1, padding:'14px', borderRadius:10, border:'1px solid var(--rule)',
              background:'var(--card)', color:'var(--ink-2)', fontSize:13, cursor:'pointer',
              display:'inline-flex', alignItems:'center', justifyContent:'center', gap:6,
            }}><Icon d={LI.add} size={13}/> Add song</button>
            <button style={{
              flex:1, padding:'14px', borderRadius:10, border:'1px solid var(--rule)',
              background:'var(--card)', color:'var(--ink-2)', fontSize:13, cursor:'pointer',
              display:'inline-flex', alignItems:'center', justifyContent:'center', gap:6,
            }}><Icon d={LI.email} size={13}/> Send recap</button>
          </div>
        </div>

        {/* corner pulse animation */}
        <style>{`@keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:.4; } }`}</style>
      </div>
    </div>
  );
};

Object.assign(window, { TabletLiveLesson });
