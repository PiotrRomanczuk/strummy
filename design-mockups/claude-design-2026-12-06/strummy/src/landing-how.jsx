// Landing — "How it works" 3-step section (content ported from the Soundstage direction).
const HOW_STEPS = [
  { n:'01', title:'Add students & lessons', body:"Book lessons inside Strummy, or sync them straight from Google Calendar — both directions, automatically kept in step.", chip:'Two-way Google Calendar sync' },
  { n:'02', title:'Teach — Strummy remembers', body:"Mark what each student played and how it's landing. Their repertoire and progress status advance forward on their own, never sliding back by accident.", flow:['to learn','started','remembered','mastered'] },
  { n:'03', title:'Walk in ready', body:"Before the lesson starts, last session's AI summary, their song list, and what to work on next are already on the screen.", chip:'AI-drafted lesson notes & recap' },
];

const HowItWorks = () => (
  <div style={{ padding:'100px 0', background:'var(--paper)', borderTop:'1px solid var(--rule)', borderBottom:'1px solid var(--rule)' }}>
    <LandingContainer>
      <div style={{ maxWidth:720, marginBottom:56 }}>
        <SectionKicker>How it works</SectionKicker>
        <Display size={48} style={{ marginBottom:16 }}>
          Three habits. <em style={{ color:'var(--gold-2)' }}>Everything else is automatic.</em>
        </Display>
        <div style={{ fontSize:16, lineHeight:1.6, color:'var(--ink-3)', maxWidth:560 }}>
          Strummy fits the way a working teacher already thinks. You teach — it keeps the record.
        </div>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:32 }}>
        {HOW_STEPS.map(s => (
          <div key={s.n} style={{ paddingTop:24, borderTop:'1px solid var(--rule)' }}>
            <div style={{ fontFamily:'var(--mono)', fontSize:13, color:'var(--gold-2)', letterSpacing:'.1em' }}>{s.n}</div>
            <div style={{ fontFamily:'var(--serif)', fontSize:24, letterSpacing:'-0.02em', marginTop:14 }}>{s.title}</div>
            <div style={{ fontSize:14.5, color:'var(--ink-3)', lineHeight:1.6, marginTop:12, textWrap:'pretty' }}>{s.body}</div>
            {s.chip && (
              <div style={{
                marginTop:20, display:'inline-flex', alignItems:'center', gap:8,
                fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-2)',
                border:'1px solid var(--rule)', borderRadius:8, padding:'8px 12px', background:'var(--card)',
              }}>
                <span style={{ width:6, height:6, borderRadius:'50%', background:'var(--gold)' }} />
                {s.chip}
              </div>
            )}
            {s.flow && (
              <div style={{ display:'flex', alignItems:'center', flexWrap:'wrap', gap:0, marginTop:16 }}>
                {s.flow.map((f, i) => (
                  <React.Fragment key={f}>
                    {i > 0 && <span style={{ color:'var(--ink-4)', margin:'0 6px', fontSize:12 }}>→</span>}
                    <span style={{
                      fontFamily:'var(--mono)', fontSize:11, padding:'5px 10px', borderRadius:6,
                      whiteSpace:'nowrap',
                      color: i===1 ? '#1a1613' : 'var(--ink-3)',
                      background: i===1 ? 'var(--gold)' : 'var(--card)',
                      border:'1px solid ' + (i===1 ? 'var(--gold)' : 'var(--rule)'),
                      fontWeight: i===1 ? 600 : 400,
                    }}>{f}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </LandingContainer>
  </div>
);

Object.assign(window, { HowItWorks });
