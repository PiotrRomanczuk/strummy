// Onboarding — multi-step wizards for teacher (studio setup) and student (goals + level).
// Single-pane card with step indicator on left, content on right.

const OnboardShell = ({ steps, current, role, children, width = 1280, height = 800 }) => (
  <div style={{
    width, height, background:'var(--ivory)',
    borderRadius:'var(--radius-lg)', overflow:'hidden',
    display:'grid', gridTemplateColumns:'320px 1fr',
    fontFamily:'var(--sans)', color:'var(--ink)',
  }}>
    {/* left rail */}
    <div style={{
      background:'var(--paper)', borderRight:'1px solid var(--rule)',
      padding:'36px 28px', display:'flex', flexDirection:'column',
    }}>
      <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:32 }}>
        <div style={{
          width:32, height:32, borderRadius:8,
          background:'linear-gradient(135deg, var(--gold) 0%, var(--gold-2) 100%)',
          display:'grid', placeItems:'center', color:'#fff',
        }}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
            <path d="M5 19c0-3 2-5 4-6s2-4 5-4 5 3 5 3-2 2-5 2-3 2-5 3-4 2-4 2z"/>
          </svg>
        </div>
        <div>
          <div style={{ fontFamily:'var(--serif)', fontSize:19, fontWeight:500, letterSpacing:'-0.01em' }}>Strummy</div>
          <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>{role} setup</div>
        </div>
      </div>

      <div style={{ fontFamily:'var(--serif)', fontSize:28, fontWeight:400, letterSpacing:'-0.02em', lineHeight:1.1, marginBottom:4 }}>
        Let's get you <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>set up</em>.
      </div>
      <div style={{ fontSize:13, color:'var(--ink-4)', lineHeight:1.55, marginBottom:28 }}>
        Three minutes. We'll have you teaching in no time.
      </div>

      <div style={{ flex:1, display:'flex', flexDirection:'column', gap:0 }}>
        {steps.map((s, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <div key={i} style={{ display:'flex', gap:14, padding:'10px 0', position:'relative' }}>
              {i < steps.length - 1 && (
                <span style={{
                  position:'absolute', left:11, top:34, bottom:-10, width:2,
                  background: done ? 'var(--gold-2)' : 'var(--rule)',
                }}/>
              )}
              <div style={{
                width:24, height:24, borderRadius:'50%',
                background: done ? 'var(--gold-2)' : active ? 'var(--ink)' : 'var(--card)',
                border: done || active ? 'none' : '1.5px solid var(--rule)',
                color: done || active ? '#fff' : 'var(--ink-4)',
                display:'grid', placeItems:'center',
                fontFamily:'var(--mono)', fontSize:11, fontWeight:600,
                flex:'0 0 24px', zIndex:1,
              }}>{done ? '✓' : i+1}</div>
              <div style={{ paddingTop:2 }}>
                <div style={{ fontSize:13, fontWeight: active ? 500 : 400, color: active ? 'var(--ink)' : done ? 'var(--ink-3)' : 'var(--ink-4)' }}>{s.title}</div>
                {s.sub && <div style={{ fontSize:11, color:'var(--ink-4)', marginTop:2 }}>{s.sub}</div>}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ fontSize:11, color:'var(--ink-4)', fontFamily:'var(--mono)' }}>
        Step {current+1} of {steps.length} · ~{Math.max(1, (steps.length - current) * 60)}s left
      </div>
    </div>

    {/* right content */}
    <div style={{ padding:'56px 64px 40px', overflowY:'auto', display:'flex', flexDirection:'column' }}>
      {children}
    </div>
  </div>
);

const OnbHeader = ({ eyebrow, title, sub }) => (
  <div style={{ marginBottom:32 }}>
    <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:8 }}>{eyebrow}</div>
    <h1 style={{ margin:'0 0 10px', fontFamily:'var(--serif)', fontWeight:400, fontSize:42, letterSpacing:'-0.02em', lineHeight:1.05 }}>{title}</h1>
    {sub && <p style={{ margin:0, fontSize:15, color:'var(--ink-3)', lineHeight:1.55, maxWidth:520 }}>{sub}</p>}
  </div>
);

const OnbField = ({ label, hint, children }) => (
  <div style={{ marginBottom:18 }}>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom:6 }}>
      <label style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-3)', textTransform:'uppercase', letterSpacing:'.12em', fontWeight:500 }}>{label}</label>
      {hint && <span style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>{hint}</span>}
    </div>
    {children}
  </div>
);

const OnbInput = (props) => (
  <input {...props} style={{
    width:'100%', padding:'12px 14px', border:'1px solid var(--rule)', borderRadius:8,
    background:'var(--card)', fontFamily:'var(--sans)', fontSize:15, color:'var(--ink)',
    boxSizing:'border-box', ...(props.style || {}),
  }}/>
);

const OnbNextBar = ({ back='Back', next='Continue', primary }) => (
  <div style={{ marginTop:'auto', paddingTop:24, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
    <button style={{ background:'none', border:'none', color:'var(--ink-4)', fontSize:13, cursor:'pointer' }}>← {back}</button>
    <button style={{
      padding:'12px 22px', borderRadius:8, border:'none',
      background:'var(--ink)', color:'var(--paper)', fontSize:14, fontWeight:500, cursor:'pointer',
    }}>{next} →</button>
  </div>
);

// ─── Teacher onboarding — step 2: Studio details ────────
const ONB_TEACHER_STEPS = [
  { title:'About you',     sub:'Name, instrument, experience' },
  { title:'Your studio',   sub:'Name, location, branding' },
  { title:'Invite students', sub:'Bulk via CSV or email' },
  { title:'Schedule first lesson', sub:'We\u2019ll send the invite' },
  { title:'Done', sub:'You\u2019re ready to teach' },
];

const OnboardTeacher = ({ width = 1280, height = 800 }) => (
  <OnboardShell role="Teacher" steps={ONB_TEACHER_STEPS} current={1} width={width} height={height}>
    <OnbHeader eyebrow="Step 2 of 5" title="Tell us about your studio." sub="This is how your students and their parents will see you. You can change these any time."/>

    <div style={{ display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:32, alignItems:'flex-start' }}>
      <div>
        <OnbField label="Studio name" hint="public">
          <OnbInput defaultValue="Sarah Chen Guitar Studio"/>
        </OnbField>
        <OnbField label="Tagline" hint="optional">
          <OnbInput placeholder="One line that captures what you do" defaultValue="Classical & fingerstyle in San Francisco"/>
        </OnbField>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
          <OnbField label="City">
            <OnbInput defaultValue="San Francisco, CA"/>
          </OnbField>
          <OnbField label="Timezone">
            <OnbInput defaultValue="Pacific (UTC−7)"/>
          </OnbField>
        </div>
        <OnbField label="What do you teach?" hint="pick all that apply">
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            {[
              ['Acoustic',true],['Electric',true],['Classical',true],
              ['Bass',false],['Ukulele',false],['Theory',true],['Songwriting',false],
            ].map(([t,on])=>(
              <span key={t} style={{
                padding:'8px 14px', borderRadius:99,
                border: on ? '1px solid var(--gold-2)' : '1px solid var(--rule)',
                background: on ? 'var(--gold-tint)' : 'var(--card)',
                color: on ? 'var(--ink)' : 'var(--ink-3)',
                fontSize:13, cursor:'pointer', fontWeight: on?500:400,
              }}>{on && '✓ '}{t}</span>
            ))}
          </div>
        </OnbField>
        <OnbField label="Default lesson length">
          <div style={{ display:'flex', gap:6 }}>
            {[30, 45, 60, 90].map((m,i)=>(
              <span key={m} style={{
                flex:1, padding:'12px', borderRadius:8, textAlign:'center',
                border: i===1 ? '1.5px solid var(--gold-2)' : '1px solid var(--rule)',
                background: i===1 ? 'var(--gold-tint)' : 'var(--card)',
                fontFamily:'var(--mono)', fontSize:14, cursor:'pointer', fontWeight: i===1?600:400,
              }}>{m} min</span>
            ))}
          </div>
        </OnbField>
      </div>

      {/* preview */}
      <div>
        <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:10 }}>Live preview</div>
        <div style={{
          background:'var(--card)', border:'1px solid var(--rule)', borderRadius:12,
          padding:'20px 22px',
          boxShadow:'0 12px 24px -16px rgba(0,0,0,.15)',
        }}>
          <div style={{
            width:48, height:48, borderRadius:10,
            background:'linear-gradient(135deg, var(--gold), var(--gold-2))',
            display:'grid', placeItems:'center', color:'#fff',
            fontFamily:'var(--serif)', fontSize:20, fontWeight:600,
            marginBottom:14,
          }}>SC</div>
          <div style={{ fontFamily:'var(--serif)', fontSize:20, fontWeight:500, letterSpacing:'-0.01em' }}>Sarah Chen Guitar Studio</div>
          <div style={{ fontStyle:'italic', fontSize:13, color:'var(--ink-3)', marginTop:4, fontFamily:'var(--serif)' }}>"Classical & fingerstyle in San Francisco"</div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginTop:14 }}>
            {['Acoustic','Electric','Classical','Theory'].map(t=>(
              <span key={t} style={{
                padding:'3px 8px', borderRadius:99, fontSize:10, fontFamily:'var(--mono)',
                background:'var(--paper)', border:'1px solid var(--rule)', color:'var(--ink-3)',
                textTransform:'uppercase', letterSpacing:'.1em',
              }}>{t}</span>
            ))}
          </div>
          <div style={{ marginTop:18, paddingTop:14, borderTop:'1px solid var(--rule)', display:'flex', justifyContent:'space-between', fontSize:12 }}>
            <div>
              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em' }}>Lesson</div>
              <div style={{ fontFamily:'var(--mono)', fontWeight:500, fontSize:14 }}>45 min</div>
            </div>
            <div>
              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em' }}>City</div>
              <div style={{ fontWeight:500, fontSize:13 }}>San Francisco</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <OnbNextBar/>
  </OnboardShell>
);

// ─── Student onboarding — step 2: Goals & level ──────────
const ONB_STUDENT_STEPS = [
  { title:'Who are you?',    sub:'Just your name & age' },
  { title:'Your guitar journey', sub:'Level & what you want to do' },
  { title:'Schedule',        sub:'When you can practice' },
  { title:'Done',            sub:'See your first lesson plan' },
];

const OnboardStudent = ({ width = 1280, height = 800 }) => {
  const [level, setLevel] = React.useState('intermediate');
  const [goals, setGoals] = React.useState(new Set(['fingerstyle','classics']));
  const toggle = (k) => setGoals(g => { const n = new Set(g); n.has(k) ? n.delete(k) : n.add(k); return n; });

  return (
    <OnboardShell role="Student" steps={ONB_STUDENT_STEPS} current={1} width={width} height={height}>
      <OnbHeader eyebrow="Step 2 of 4" title="Where are you with guitar?" sub="Be honest — this just helps us recommend the right pieces and pace. There's no wrong answer."/>

      <OnbField label="Your current level">
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:10 }}>
          {[
            { k:'beginner',    title:'New to guitar',     sub:'Open chords coming together' },
            { k:'novice',      title:'A few months in',   sub:'C\u2013G\u2013D feel natural' },
            { k:'intermediate',title:'Confident',         sub:'Songs from memory · barre chords' },
            { k:'advanced',    title:'Many years in',     sub:'Improvising · complex pieces' },
          ].map(opt=>{
            const on = level === opt.k;
            return (
              <div key={opt.k} onClick={()=>setLevel(opt.k)} style={{
                padding:'14px 14px', borderRadius:10, cursor:'pointer',
                border: on ? '1.5px solid var(--gold-2)' : '1px solid var(--rule)',
                background: on ? 'var(--gold-tint)' : 'var(--card)',
                position:'relative',
              }}>
                <div style={{ fontFamily:'var(--serif)', fontSize:16, fontWeight:500, marginBottom:4, letterSpacing:'-0.01em' }}>{opt.title}</div>
                <div style={{ fontSize:12, color:'var(--ink-4)', lineHeight:1.5 }}>{opt.sub}</div>
                {on && <div style={{ position:'absolute', top:10, right:10, width:14, height:14, borderRadius:'50%', background:'var(--gold-2)', color:'#fff', display:'grid', placeItems:'center', fontSize:9, fontWeight:600 }}>✓</div>}
              </div>
            );
          })}
        </div>
      </OnbField>

      <OnbField label="What do you want to do with guitar?" hint="pick any that resonate">
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          {[
            ['classics','Learn classic songs'],
            ['fingerstyle','Fingerstyle / classical'],
            ['songwriting','Write my own songs'],
            ['theory','Understand theory'],
            ['perform','Play live / open mic'],
            ['jam','Jam with friends'],
            ['record','Record my playing'],
            ['speed','Get faster / cleaner'],
          ].map(([k,label])=>{
            const on = goals.has(k);
            return (
              <span key={k} onClick={()=>toggle(k)} style={{
                padding:'9px 14px', borderRadius:99,
                border: on ? '1px solid var(--gold-2)' : '1px solid var(--rule)',
                background: on ? 'var(--gold-tint)' : 'var(--card)',
                color: on ? 'var(--ink)' : 'var(--ink-3)',
                fontSize:13, cursor:'pointer', fontWeight: on?500:400,
              }}>{on && '✓ '}{label}</span>
            );
          })}
        </div>
      </OnbField>

      <OnbField label="Daily practice target">
        <div style={{ display:'flex', gap:6 }}>
          {[10, 15, 20, 30, 45, 60].map((m,i)=>(
            <span key={m} style={{
              flex:1, padding:'14px 0', borderRadius:8, textAlign:'center',
              border: i===2 ? '1.5px solid var(--gold-2)' : '1px solid var(--rule)',
              background: i===2 ? 'var(--gold-tint)' : 'var(--card)',
              cursor:'pointer',
            }}>
              <div style={{ fontFamily:'var(--serif)', fontSize:20, fontWeight:500, lineHeight:1 }}>{m}</div>
              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em', marginTop:4 }}>min/day</div>
            </span>
          ))}
        </div>
      </OnbField>

      <div style={{ marginTop:14, padding:'12px 14px', background:'var(--paper)', border:'1px solid var(--rule)', borderRadius:8, fontSize:13, color:'var(--ink-3)', lineHeight:1.55 }}>
        <span style={{ fontFamily:'var(--serif)', fontStyle:'italic', color:'var(--gold-2)' }}>Based on your answers</span>{' '}
        — your first lesson will focus on fingerpicking fundamentals (PIMA drill) and your first repertoire song will be{' '}
        <em style={{ fontStyle:'italic' }}>"Blackbird"</em> by The Beatles.
      </div>

      <OnbNextBar back="Back" next="Schedule lessons"/>
    </OnboardShell>
  );
};

Object.assign(window, { OnboardTeacher, OnboardStudent });
