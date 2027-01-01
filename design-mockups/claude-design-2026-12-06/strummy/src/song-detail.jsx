// Song Detail — full repertoire view. Teacher/student view of a single song.
// Header (hero) · audio player · sections + chords · tab/lyrics · sidebar w/ stats + assign

const SONG_DETAIL = {
  id:'sg-hc', title:'Hotel California', author:'Eagles', album:'Hotel California',
  year:1976, key:'Bm', capo:7, tempo:75, timeSig:'4/4', level:'Intermediate',
  duration:'6:30',
  tags:['fingerpicking','arpeggio','iconic-intro','classic-rock'],
  chords:['Bm','F#7','A','E','G','D','Em'],
  assignedTo: 4,
  inLibrarySince: 'Aug 2024',
  usedInLessons: 12,
  // Section structure
  sections: [
    { name:'Intro',     bars:8,  chords:['Bm','F#7','A','E','G','D','Em','F#7'] },
    { name:'Verse 1',   bars:16, chords:['Bm','F#7','A','E','G','D','Em','F#7','Bm','F#7','A','E','G','D','Em','F#7'] },
    { name:'Chorus',    bars:8,  chords:['G','D','F#7','Bm','G','D','Em','F#7'] },
    { name:'Verse 2',   bars:16, chords:['Bm','F#7','A','E','G','D','Em','F#7','Bm','F#7','A','E','G','D','Em','F#7'] },
    { name:'Solo',      bars:32, chords:['Bm','F#7','A','E','G','D','Em','F#7'] },
    { name:'Outro',     bars:8,  chords:['Bm','F#7','A','E','G','D','Em','F#7'] },
  ],
};

const SongDetail = ({ width = 1440, height = 1300 }) => {
  const [tab, setTab] = React.useState('chords'); // chords | tab | lyrics
  const s = SONG_DETAIL;

  return (
    <div className="app-viewport" style={{
      width, height, display:'flex',
      background:'var(--ivory)', color:'var(--ink)',
      fontSize:13, lineHeight:1.4, overflow:'hidden',
      borderRadius:'var(--radius-lg)',
    }}>
      <SidebarNav active="songs"/>
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant="teacher"/>
        <div style={{ flex:1, overflowY:'auto', padding:'0 0 60px' }}>
          <SongHero s={s}/>
          <div style={{ padding:'0 32px', display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:24, marginTop:24 }}>
            <div style={{ display:'flex', flexDirection:'column', gap:20, minWidth:0 }}>
              <SongAudio s={s}/>
              <SongTabs tab={tab} setTab={setTab}/>
              {tab==='chords' && <SongChordsView s={s}/>}
              {tab==='tab' && <SongTabView s={s}/>}
              {tab==='lyrics' && <SongLyricsView s={s}/>}
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
              <SongSidebarStats s={s}/>
              <SongAssignPanel s={s}/>
              <SongStudentsList/>
              <SongRelated/>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Hero ─────────────────────────────────────────────────
const SongHero = ({ s }) => (
  <div style={{ padding:'24px 32px 0' }}>
    {/* breadcrumb */}
    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:18, fontSize:12, color:'var(--ink-4)', fontFamily:'var(--mono)' }}>
      <span style={{ cursor:'pointer' }}>Songs</span>
      <Icon d={LI.chev} size={10}/>
      <span style={{ color:'var(--ink-2)' }}>{s.title}</span>
      <div style={{ flex:1 }}/>
      <button style={btnGhost}><Icon d={LI.copy} size={12}/> Duplicate</button>
      <button style={btnGhost}><Icon d={LI.edit} size={12}/> Edit</button>
      <button style={btnPrimary}><Icon d={LI.plusSmall} size={12} stroke="var(--paper)"/> Assign to student</button>
    </div>

    <div style={{ display:'grid', gridTemplateColumns:'160px 1fr', gap:28, alignItems:'flex-end' }}>
      {/* album art placeholder */}
      <div style={{
        width:160, height:160, borderRadius:8,
        background:'linear-gradient(135deg, #b84a3a 0%, #c89523 60%, #6d4fa0 100%)',
        boxShadow:'inset 0 -3px 0 rgba(0,0,0,.2), 0 12px 24px -10px rgba(0,0,0,.3)',
        position:'relative', overflow:'hidden',
      }}>
        {/* concentric rings — feels like vinyl */}
        <svg viewBox="0 0 160 160" width="160" height="160" style={{ position:'absolute', inset:0 }}>
          {[60,50,38,26,14].map(r => <circle key={r} cx="80" cy="80" r={r} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="1"/>)}
          <circle cx="80" cy="80" r="6" fill="rgba(0,0,0,.4)"/>
        </svg>
        <div style={{ position:'absolute', bottom:10, left:12, color:'#fff', fontFamily:'var(--serif)', fontSize:11, letterSpacing:'.08em', textTransform:'uppercase' }}>{s.album}</div>
      </div>

      <div style={{ minWidth:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:6, fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>
          <span style={{ color:'var(--gold-2)' }}>Song</span>
          <span>·</span>
          <span>{s.level}</span>
          <span>·</span>
          <span>{s.year}</span>
        </div>
        <h1 style={{
          margin:0, fontFamily:'var(--serif)', fontWeight:400,
          fontSize:64, letterSpacing:'-0.03em', lineHeight:.95,
          fontStyle:'italic',
        }}>{s.title}</h1>
        <div style={{ marginTop:8, fontSize:18, color:'var(--ink-3)', fontFamily:'var(--serif)' }}>
          {s.author}
        </div>
        {/* meta strip */}
        <div style={{ marginTop:18, display:'flex', gap:20, alignItems:'center' }}>
          <SongMeta label="Key" value={s.key}/>
          <SongMeta label="Capo" value={`fret ${s.capo}`}/>
          <SongMeta label="Tempo" value={`${s.tempo} BPM`}/>
          <SongMeta label="Time" value={s.timeSig}/>
          <SongMeta label="Length" value={s.duration}/>
          <div style={{ width:1, height:32, background:'var(--rule)', margin:'0 4px' }}/>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            {s.tags.map(t=>(
              <span key={t} style={{
                fontFamily:'var(--mono)', fontSize:10,
                padding:'4px 9px', background:'var(--paper)', border:'1px solid var(--rule)',
                borderRadius:99, color:'var(--ink-3)', textTransform:'uppercase', letterSpacing:'.1em',
              }}>{t}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
);

const SongMeta = ({ label, value }) => (
  <div>
    <div style={{ fontFamily:'var(--mono)', fontSize:9, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.16em' }}>{label}</div>
    <div style={{ fontFamily:'var(--mono)', fontSize:14, color:'var(--ink-2)', fontWeight:500, marginTop:2 }}>{value}</div>
  </div>
);

// ─── Audio strip ──────────────────────────────────────────
const SongAudio = ({ s }) => (
  <div style={{
    background:'var(--card)', border:'1px solid var(--rule)',
    borderRadius:12, padding:'14px 18px',
    display:'grid', gridTemplateColumns:'auto 1fr auto auto', gap:18, alignItems:'center',
  }}>
    <button style={{
      width:44, height:44, borderRadius:'50%', border:'none',
      background:'var(--ink)', color:'var(--paper)',
      display:'grid', placeItems:'center', cursor:'pointer',
    }}>
      <Icon d={LI.live} size={16} stroke="var(--paper)" fill="var(--paper)"/>
    </button>
    {/* waveform placeholder */}
    <div style={{ display:'flex', gap:2, alignItems:'center', height:36 }}>
      {Array.from({ length:64 }).map((_,i)=>{
        const h = 8 + Math.abs(Math.sin(i*.5)+Math.cos(i*.13))*14;
        const done = i < 18;
        return <div key={i} style={{
          width:3, height: h+'px',
          background: done ? 'var(--gold-2)' : 'var(--ink-5)',
          borderRadius:1,
        }}/>;
      })}
    </div>
    <div style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--ink-3)' }}>
      <span style={{ color:'var(--ink)' }}>1:48</span> / {s.duration}
    </div>
    <div style={{ display:'flex', gap:4 }}>
      <button style={{ ...btnGhost, padding:'6px 10px' }}>0.75×</button>
      <button style={{ ...btnGhost, padding:'6px 10px', borderColor:'var(--gold-2)', color:'var(--gold-2)' }}>1×</button>
      <button style={{ ...btnGhost, padding:'6px 10px' }}>Loop A↔B</button>
    </div>
  </div>
);

// ─── Inline tabs ──────────────────────────────────────────
const SongTabs = ({ tab, setTab }) => (
  <div style={{ display:'flex', gap:0, borderBottom:'1px solid var(--rule)' }}>
    {[
      ['chords','Chords & structure'],
      ['tab','Tablature'],
      ['lyrics','Lyrics'],
    ].map(([k,label])=>(
      <button key={k} onClick={()=>setTab(k)} style={{
        background:'transparent', border:'none',
        padding:'10px 18px', cursor:'pointer',
        fontFamily:'var(--sans)', fontSize:13,
        color: tab===k ? 'var(--ink)' : 'var(--ink-4)',
        fontWeight: tab===k ? 500 : 400,
        borderBottom: tab===k ? '2px solid var(--gold-2)' : '2px solid transparent',
        marginBottom:-1,
      }}>{label}</button>
    ))}
  </div>
);

// ─── Chords view ──────────────────────────────────────────
const SongChordsView = ({ s }) => (
  <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
    {/* unique chord diagrams */}
    <Card>
      <CardHeader eyebrow="Voicings" title={<>Chords in <em style={{ fontFamily:'var(--serif)', fontStyle:'italic' }}>{s.title}</em></>} action={<button style={btnGhost}>Print sheet</button>}/>
      <div style={{ padding:'0 24px 22px', display:'grid', gridTemplateColumns:'repeat(7, 1fr)', gap:14 }}>
        {s.chords.map(c=>(
          <div key={c} style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:6, padding:'10px 4px', border:'1px solid var(--rule)', borderRadius:8, background:'var(--paper)' }}>
            <div style={{ fontFamily:'var(--serif)', fontSize:15, fontWeight:500 }}>{c}</div>
            <ChordGrid name={c} size={56}/>
          </div>
        ))}
      </div>
    </Card>

    {/* sections */}
    <Card>
      <CardHeader eyebrow="Form" title="Sections & progressions"/>
      <div style={{ padding:'0 24px 22px', display:'flex', flexDirection:'column', gap:14 }}>
        {s.sections.map((sec, i)=>(
          <div key={i} style={{
            display:'grid', gridTemplateColumns:'120px 1fr',
            gap:18, padding:'12px 0',
            borderTop: i===0?'1px solid var(--rule)':'none',
            borderBottom:'1px solid var(--rule)',
          }}>
            <div>
              <div style={{ fontFamily:'var(--serif)', fontSize:18, fontWeight:500, letterSpacing:'-0.01em' }}>{sec.name}</div>
              <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em', marginTop:2 }}>{sec.bars} bars</div>
            </div>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
              {sec.chords.map((c, ci)=>(
                <div key={ci} style={{
                  fontFamily:'var(--mono)', fontSize:13, fontWeight:500,
                  padding:'8px 10px',
                  background: ci % 4 === 0 ? 'var(--gold-tint)' : 'var(--paper)',
                  border:'1px solid var(--rule)', borderRadius:6,
                  color:'var(--ink-2)', minWidth:38, textAlign:'center',
                }}>{c}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  </div>
);

// ─── Tab view ─────────────────────────────────────────────
const SongTabView = () => {
  // simple stylized tab — 6 strings × measures
  const measures = [
    ['—','—','—','—','—','2'], ['—','—','—','2','3','—'], ['—','0','—','2','—','—'], ['—','—','3','—','—','—'],
    ['—','—','—','—','—','2'], ['—','—','—','2','3','—'], ['—','0','—','2','—','—'], ['—','—','3','—','—','—'],
  ];
  const strings = ['e','B','G','D','A','E'];
  return (
    <Card>
      <CardHeader eyebrow="Tablature" title="Intro · arpeggiated figure" action={<button style={btnGhost}>Export PDF</button>}/>
      <div style={{ padding:'0 24px 28px', overflow:'auto' }}>
        <div style={{ fontFamily:'var(--mono)', fontSize:13, lineHeight:1.8, color:'var(--ink-2)' }}>
          {strings.map((str,si)=>(
            <div key={si} style={{ display:'flex', alignItems:'center', gap:10 }}>
              <span style={{ width:14, color:'var(--ink-4)' }}>{str}</span>
              <span style={{ color:'var(--ink-4)' }}>│</span>
              {measures.map((m,mi)=>(
                <React.Fragment key={mi}>
                  <span style={{
                    minWidth: 32, textAlign:'center',
                    color: m[si] !== '—' ? 'var(--gold-2)' : 'var(--ink-5)',
                    fontWeight: m[si] !== '—' ? 600 : 400,
                  }}>{m[si] === '—' ? '———' : `—${m[si]}—`}</span>
                  <span style={{ color:'var(--ink-5)' }}>│</span>
                </React.Fragment>
              ))}
            </div>
          ))}
          <div style={{ display:'flex', alignItems:'center', gap:10, marginTop:10, fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>
            <span style={{ width:14 }}></span>
            <span style={{ width:6 }}></span>
            {measures.map((_,i)=>(
              <React.Fragment key={i}>
                <span style={{ minWidth:32, textAlign:'center' }}>m. {i+1}</span>
                <span style={{ width:6 }}></span>
              </React.Fragment>
            ))}
          </div>
        </div>
        <div style={{ marginTop:18, padding:'12px 14px', background:'var(--paper)', border:'1px dashed var(--rule)', borderRadius:8, fontSize:12, color:'var(--ink-3)', fontStyle:'italic' }}>
          ↳ Travis-pick the bass-string thumb pattern under the melody. Right-hand fingering: P-I-M-A throughout.
        </div>
      </div>
    </Card>
  );
};

// ─── Lyrics view ──────────────────────────────────────────
const SongLyricsView = () => (
  <Card>
    <CardHeader eyebrow="Lyrics + chord positioning" title="Verse 1"/>
    <div style={{ padding:'0 24px 28px', fontFamily:'var(--mono)', fontSize:13, lineHeight:2.4, color:'var(--ink-2)' }}>
      <LyricLine chords={[{c:'Bm',pos:0},{c:'F#7',pos:18}]} text="On a dark desert highway, cool wind in my hair"/>
      <LyricLine chords={[{c:'A',pos:0},{c:'E',pos:18}]} text="Warm smell of colitas, rising up through the air"/>
      <LyricLine chords={[{c:'G',pos:0},{c:'D',pos:18}]} text="Up ahead in the distance, I saw a shimmering light"/>
      <LyricLine chords={[{c:'Em',pos:0},{c:'F#7',pos:14}]} text="My head grew heavy and my sight grew dim"/>
      <div style={{
        marginTop:18, padding:'12px 16px',
        fontFamily:'var(--sans)', fontStyle:'italic', fontSize:13, color:'var(--ink-4)',
        background:'var(--paper)', border:'1px solid var(--rule)', borderRadius:8,
      }}>
        Lyrics shown with permission · licensed via LyricFind. Chord positions auto-aligned from teacher input.
      </div>
    </div>
  </Card>
);

const LyricLine = ({ chords, text }) => (
  <div style={{ position:'relative', height:48, marginBottom:6 }}>
    <div style={{ position:'absolute', top:0, left:0, right:0, height:18 }}>
      {chords.map((c,i)=>(
        <span key={i} style={{
          position:'absolute', left: `${c.pos}ch`,
          fontFamily:'var(--serif)', fontSize:14, fontWeight:600, color:'var(--gold-2)',
        }}>{c.c}</span>
      ))}
    </div>
    <div style={{ position:'absolute', top:20, left:0, right:0 }}>{text}</div>
  </div>
);

// ─── Sidebar — stats ─────────────────────────────────────
const SongSidebarStats = ({ s }) => (
  <Card>
    <CardHeader eyebrow="In your library" title="Usage"/>
    <div style={{ padding:'0 24px 22px', display:'flex', flexDirection:'column', gap:14 }}>
      <SidebarStat label="Assigned to" value={s.assignedTo} unit="students"/>
      <SidebarStat label="Lessons featured in" value={s.usedInLessons} unit="lessons"/>
      <SidebarStat label="In library since" value={s.inLibrarySince}/>
      <SidebarStat label="Avg. mastery" value="62" unit="%"/>
    </div>
  </Card>
);

const SidebarStat = ({ label, value, unit }) => (
  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', paddingBottom:10, borderBottom:'1px solid var(--rule-2)' }}>
    <span style={{ fontSize:12, color:'var(--ink-3)' }}>{label}</span>
    <span style={{ display:'flex', alignItems:'baseline', gap:4 }}>
      <span style={{ fontFamily:'var(--serif)', fontSize:20, fontWeight:500 }}>{value}</span>
      {unit && <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{unit}</span>}
    </span>
  </div>
);

// ─── Assign panel ─────────────────────────────────────────
const SongAssignPanel = ({ s }) => (
  <Card>
    <CardHeader eyebrow="Assign as homework" title="Quick assign"/>
    <div style={{ padding:'0 24px 22px' }}>
      <div style={{
        padding:'12px 14px', background:'var(--paper)', border:'1px solid var(--rule)',
        borderRadius:8, marginBottom:12,
      }}>
        <div style={{ fontSize:12, color:'var(--ink-4)', marginBottom:8, fontFamily:'var(--mono)', textTransform:'uppercase', letterSpacing:'.12em' }}>To students</div>
        <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
          {STUDENTS.slice(0,3).map(st=>(
            <span key={st.id} style={{
              display:'inline-flex', alignItems:'center', gap:6,
              padding:'4px 10px 4px 4px',
              background:'var(--card)', border:'1px solid var(--rule)', borderRadius:99,
              fontSize:12,
            }}>
              <Avatar s={st} size={18}/>
              {st.name.split(' ')[0]}
              <Icon d={LI.close} size={10} style={{ color:'var(--ink-4)' }}/>
            </span>
          ))}
          <button style={{
            padding:'4px 10px', borderRadius:99, border:'1px dashed var(--rule)',
            background:'transparent', fontSize:12, color:'var(--ink-4)', cursor:'pointer',
          }}>+ Add</button>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 }}>
        <div>
          <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:4 }}>Due</div>
          <div style={{ padding:'8px 10px', border:'1px solid var(--rule)', borderRadius:6, fontSize:13, fontFamily:'var(--mono)' }}>Apr 30, 2026</div>
        </div>
        <div>
          <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:4 }}>Goal</div>
          <div style={{ padding:'8px 10px', border:'1px solid var(--rule)', borderRadius:6, fontSize:13 }}>Memorise intro</div>
        </div>
      </div>

      <button style={{ ...btnPrimary, width:'100%', justifyContent:'center', padding:'12px' }}>
        Assign to 3 students
      </button>
    </div>
  </Card>
);

// ─── Students currently learning ─────────────────────────
const SongStudentsList = () => (
  <Card>
    <CardHeader eyebrow="Currently learning" title="Students" action={<span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>4</span>}/>
    <div style={{ padding:'0 24px 22px' }}>
      {[
        { s: STUDENTS[0], stage:'started',     mins:42 },
        { s: STUDENTS[2], stage:'with_author', mins:128 },
        { s: STUDENTS[4], stage:'mastered',    mins:240 },
        { s: STUDENTS[5], stage:'remembered',  mins:76 },
      ].map((row,i)=>(
        <div key={row.s.id} style={{
          display:'grid', gridTemplateColumns:'1fr 100px 60px', gap:10,
          padding:'10px 0', alignItems:'center',
          borderTop: i===0?'1px solid var(--rule)':'none',
          borderBottom:'1px solid var(--rule)',
        }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
            <Avatar s={row.s} size={22}/>
            <span style={{ fontSize:13, fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{row.s.name.split(' ')[0]} {row.s.name.split(' ')[1][0]}.</span>
          </div>
          <StageStepper status={row.stage} readOnly size="sm"/>
          <span style={{ textAlign:'right', fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)' }}>{row.mins}m</span>
        </div>
      ))}
    </div>
  </Card>
);

// ─── Related songs ───────────────────────────────────────
const SongRelated = () => (
  <Card>
    <CardHeader eyebrow="Similar level + style" title="Related"/>
    <div style={{ padding:'0 24px 22px', display:'flex', flexDirection:'column', gap:10 }}>
      {[
        { t:'Wish You Were Here', a:'Pink Floyd',     k:'G' },
        { t:'Tears in Heaven',    a:'Eric Clapton',   k:'A' },
        { t:'Landslide',          a:'Fleetwood Mac',  k:'C' },
      ].map((r,i)=>(
        <div key={i} style={{ display:'flex', gap:10, alignItems:'center', padding:'6px 0', borderBottom: i<2?'1px solid var(--rule-2)':'none' }}>
          <div style={{
            width:32, height:32, borderRadius:6,
            background:'linear-gradient(135deg, var(--gold-dim), var(--gold-2))',
            display:'grid', placeItems:'center', color:'#fff',
            fontFamily:'var(--serif)', fontSize:11, fontWeight:500,
          }}>{r.k}</div>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontFamily:'var(--serif)', fontSize:14, fontStyle:'italic', fontWeight:500 }}>{r.t}</div>
            <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>{r.a}</div>
          </div>
          <Icon d={LI.chev} size={12} style={{ color:'var(--ink-4)' }}/>
        </div>
      ))}
    </div>
  </Card>
);

Object.assign(window, { SongDetail });
