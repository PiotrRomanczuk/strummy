// Song List — library view with search, sort, category tabs, filters + right detail panel.

const SONG_LIBRARY = [
  { id:'s01', title:'Hotel California', artist:'Eagles', album:'Hotel California', year:1976, genre:'Rock', level:'Intermediate', key:'Bm', capo:7, tempo:75, duration:'6:30', learners:4, mastery:62, added:'2024-08-12', tags:['fingerpicking','arpeggio'], grad:['#b84a3a','#c89523','#6d4fa0'] },
  { id:'s02', title:'Wonderwall', artist:'Oasis', album:'(What\u2019s the Story) Morning Glory?', year:1995, genre:'Rock', level:'Beginner', key:'Em', capo:2, tempo:87, duration:'4:18', learners:6, mastery:74, added:'2024-06-03', tags:['strumming','capo'], grad:['#3a5a7d','#4a4037','#c89523'] },
  { id:'s03', title:'Blackbird', artist:'The Beatles', album:'The Beatles (White Album)', year:1968, genre:'Rock', level:'Intermediate', key:'G', capo:0, tempo:94, duration:'2:18', learners:3, mastery:48, added:'2024-09-20', tags:['fingerpicking','travis'], grad:['#2a2420','#8a7e70','#c89523'] },
  { id:'s04', title:'Landslide', artist:'Fleetwood Mac', album:'Fleetwood Mac', year:1975, genre:'Folk', level:'Intermediate', key:'C', capo:3, tempo:80, duration:'3:19', learners:2, mastery:55, added:'2024-11-02', tags:['fingerpicking'], grad:['#6d4fa0','#b84a3a','#e9c874'] },
  { id:'s05', title:'Wish You Were Here', artist:'Pink Floyd', album:'Wish You Were Here', year:1975, genre:'Rock', level:'Intermediate', key:'G', capo:0, tempo:63, duration:'5:34', learners:5, mastery:58, added:'2024-05-15', tags:['strumming','riff'], grad:['#c17a3a','#4a4037','#3a7d3a'] },
  { id:'s06', title:'House of the Rising Sun', artist:'Trad. / The Animals', album:'The Animals', year:1964, genre:'Folk', level:'Beginner', key:'Am', capo:0, tempo:77, duration:'4:29', learners:4, mastery:66, added:'2024-04-28', tags:['arpeggio'], grad:['#b17f12','#2a2420','#b84a3a'] },
  { id:'s07', title:'Tears in Heaven', artist:'Eric Clapton', album:'Rush (OST)', year:1992, genre:'Blues', level:'Advanced', key:'A', capo:0, tempo:78, duration:'4:32', learners:1, mastery:35, added:'2025-01-10', tags:['fingerpicking','ballad'], grad:['#3a5a7d','#8a7e70','#e9c874'] },
  { id:'s08', title:'Classical Gas', artist:'Mason Williams', album:'The Mason Williams Phonograph Record', year:1968, genre:'Classical', level:'Advanced', key:'Am', capo:0, tempo:140, duration:'3:04', learners:1, mastery:81, added:'2024-10-05', tags:['instrumental','flatpicking'], grad:['#3a7d3a','#c89523','#2a2420'] },
  { id:'s09', title:'Hallelujah', artist:'Leonard Cohen', album:'Various Positions', year:1984, genre:'Folk', level:'Beginner', key:'C', capo:5, tempo:60, duration:'4:36', learners:5, mastery:70, added:'2024-03-19', tags:['arpeggio','ballad'], grad:['#8a7e70','#e9c874','#3a5a7d'] },
  { id:'s10', title:'Knockin\u2019 on Heaven\u2019s Door', artist:'Bob Dylan', album:'Pat Garrett & Billy the Kid', year:1973, genre:'Folk', level:'Beginner', key:'G', capo:0, tempo:69, duration:'2:32', learners:6, mastery:79, added:'2024-02-14', tags:['strumming'], grad:['#c89523','#b84a3a','#4a4037'] },
  { id:'s11', title:'Nothing Else Matters', artist:'Metallica', album:'Metallica (Black Album)', year:1991, genre:'Rock', level:'Intermediate', key:'Em', capo:0, tempo:69, duration:'6:28', learners:3, mastery:44, added:'2025-02-01', tags:['fingerpicking','arpeggio'], grad:['#2a2420','#3a5a7d','#8a7e70'] },
  { id:'s12', title:'Shape of You', artist:'Ed Sheeran', album:'\u00F7 (Divide)', year:2017, genre:'Pop', level:'Beginner', key:'C#m', capo:4, tempo:96, duration:'3:53', learners:4, mastery:71, added:'2024-12-08', tags:['strumming','loop'], grad:['#3a7d3a','#e9c874','#c17a3a'] },
  { id:'s13', title:'Dust in the Wind', artist:'Kansas', album:'Point of Know Return', year:1977, genre:'Rock', level:'Intermediate', key:'C', capo:0, tempo:84, duration:'3:26', learners:2, mastery:52, added:'2025-03-11', tags:['travis','fingerpicking'], grad:['#b84a3a','#8a7e70','#3a5a7d'] },
  { id:'s14', title:'Stand by Me', artist:'Ben E. King', album:'Don\u2019t Play That Song!', year:1961, genre:'Pop', level:'Beginner', key:'G', capo:2, tempo:118, duration:'2:58', learners:5, mastery:82, added:'2024-01-30', tags:['strumming','bass-line'], grad:['#b17f12','#3a5a7d','#e9c874'] },
  { id:'s15', title:'The Thrill Is Gone', artist:'B.B. King', album:'Completely Well', year:1969, genre:'Blues', level:'Advanced', key:'Bm', capo:0, tempo:92, duration:'5:24', learners:1, mastery:28, added:'2025-04-02', tags:['lead','bends'], grad:['#3a5a7d','#2a2420','#c89523'] },
  { id:'s16', title:'Romanza (Spanish Romance)', artist:'Anon.', album:'Traditional', year:1900, genre:'Classical', level:'Intermediate', key:'Em', capo:0, tempo:72, duration:'3:10', learners:2, mastery:60, added:'2024-07-22', tags:['arpeggio','classical'], grad:['#6d4fa0','#e9c874','#2a2420'] },
  { id:'s17', title:'F major barre drill', artist:'Technique', album:'\u2014', year:2024, genre:'Technique', level:'Beginner', key:'F', capo:0, tempo:60, duration:'\u2014', learners:3, mastery:41, added:'2024-09-01', tags:['barre','drill'], grad:['#8a7e70','#c7bdaf','#4a4037'] },
  { id:'s18', title:'Am arpeggio pattern', artist:'Technique', album:'\u2014', year:2024, genre:'Technique', level:'Beginner', key:'Am', capo:0, tempo:60, duration:'\u2014', learners:4, mastery:57, added:'2024-10-18', tags:['arpeggio','drill'], grad:['#c7bdaf','#c89523','#8a7e70'] },
];

// learners per song (sampled from STUDENTS)
const SONG_LEARNERS = {
  default: [
    { st:0, stage:'started', mins:42 },
    { st:2, stage:'with_author', mins:128 },
    { st:4, stage:'mastered', mins:240 },
    { st:5, stage:'remembered', mins:76 },
  ],
};
const learnersFor = (song) => SONG_LEARNERS.default.slice(0, song.learners > 4 ? 4 : song.learners);

const GENRES = ['All','Rock','Pop','Folk','Blues','Classical','Technique'];
const LEVELS = ['Beginner','Intermediate','Advanced'];

const slStyles = {
  ghost: { display:'inline-flex', alignItems:'center', gap:6, padding:'7px 12px', borderRadius:8, border:'1px solid var(--rule)', background:'var(--card)', color:'var(--ink-3)', fontSize:12.5, cursor:'pointer', fontFamily:'var(--sans)' },
  primary: { display:'inline-flex', alignItems:'center', gap:6, padding:'8px 14px', borderRadius:8, border:'none', background:'var(--ink)', color:'var(--paper)', fontSize:13, fontWeight:500, cursor:'pointer', fontFamily:'var(--sans)' },
};

const SongList = ({ width = 1440, height = 940 }) => {
  const [query, setQuery] = React.useState('');
  const [genre, setGenre] = React.useState('All');
  const [level, setLevel] = React.useState(null);
  const [tag, setTag] = React.useState(null);
  const [sort, setSort] = React.useState({ col:'title', dir:1 });
  const [selected, setSelected] = React.useState(SONG_LIBRARY[0].id);

  const allTags = React.useMemo(() => [...new Set(SONG_LIBRARY.flatMap(s => s.tags))].sort(), []);

  const rows = React.useMemo(() => {
    let r = SONG_LIBRARY.filter(s =>
      (genre === 'All' || s.genre === genre) &&
      (!level || s.level === level) &&
      (!tag || s.tags.includes(tag)) &&
      (!query || (s.title + ' ' + s.artist).toLowerCase().includes(query.toLowerCase()))
    );
    const cmp = {
      title:   (a,b) => a.title.localeCompare(b.title),
      artist:  (a,b) => a.artist.localeCompare(b.artist),
      level:   (a,b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level),
      key:     (a,b) => a.key.localeCompare(b.key),
      learners:(a,b) => a.learners - b.learners,
      mastery: (a,b) => a.mastery - b.mastery,
      added:   (a,b) => a.added.localeCompare(b.added),
    }[sort.col];
    return [...r].sort((a,b) => cmp(a,b) * sort.dir);
  }, [query, genre, level, tag, sort]);

  const sel = SONG_LIBRARY.find(s => s.id === selected) || null;
  const clickSort = (col) => setSort(s => s.col === col ? { col, dir:-s.dir } : { col, dir:1 });

  return (
    <div className="app-viewport" style={{ width, height, display:'flex', background:'var(--ivory)', color:'var(--ink)', fontSize:13, lineHeight:1.4, overflow:'hidden', borderRadius:'var(--radius-lg)' }}>
      <SidebarNav active="songs"/>
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
        <TopBar variant="teacher"/>
        <div style={{ flex:1, display:'flex', minHeight:0 }}>
          {/* main column */}
          <div style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', padding:'22px 24px 0 28px' }}>
            {/* header */}
            <div style={{ display:'flex', alignItems:'flex-end', gap:14, marginBottom:16 }}>
              <div style={{ flex:1 }}>
                <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:4 }}>Library</div>
                <h1 style={{ margin:0, fontFamily:'var(--serif)', fontWeight:400, fontSize:34, letterSpacing:'-0.02em' }}>Songs <span style={{ fontFamily:'var(--mono)', fontSize:14, color:'var(--ink-4)', fontWeight:400 }}>· {rows.length} of {SONG_LIBRARY.length}</span></h1>
              </div>
              <button style={slStyles.ghost}><Icon d={I.book} size={13}/> Import from tab</button>
              <button style={slStyles.primary}><Icon d={I.plus} size={12} stroke="var(--paper)"/> Add song</button>
            </div>

            {/* toolbar: search + filters */}
            <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom:12 }}>
              <div style={{ flex:'0 0 300px', display:'flex', alignItems:'center', gap:8, padding:'8px 12px', background:'var(--card)', border:'1px solid var(--rule)', borderRadius:8, color:'var(--ink-4)' }}>
                <Icon d={I.search} size={14}/>
                <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search title or artist…" style={{ border:'none', outline:'none', background:'transparent', fontFamily:'var(--sans)', fontSize:13, color:'var(--ink)', flex:1 }}/>
                {query && <span onClick={()=>setQuery('')} style={{ cursor:'pointer', fontSize:11, fontFamily:'var(--mono)' }}>✕</span>}
              </div>
              <FilterSelect label="Level" value={level} options={LEVELS} onChange={setLevel}/>
              <FilterSelect label="Tag" value={tag} options={allTags} onChange={setTag}/>
              {(level || tag || query) && (
                <button onClick={()=>{ setLevel(null); setTag(null); setQuery(''); }} style={{ ...slStyles.ghost, border:'none', color:'var(--gold-2)', background:'transparent' }}>Clear all</button>
              )}
            </div>

            {/* category tabs */}
            <div style={{ display:'flex', gap:2, borderBottom:'1px solid var(--rule)', marginBottom:0 }}>
              {GENRES.map(g => {
                const active = genre === g;
                const count = g==='All' ? SONG_LIBRARY.length : SONG_LIBRARY.filter(s=>s.genre===g).length;
                return (
                  <button key={g} onClick={()=>setGenre(g)} style={{ background:'transparent', border:'none', padding:'9px 14px', cursor:'pointer', fontFamily:'var(--sans)', fontSize:13, color: active?'var(--ink)':'var(--ink-4)', fontWeight: active?500:400, borderBottom: active?'2px solid var(--gold-2)':'2px solid transparent', marginBottom:-1, display:'flex', alignItems:'center', gap:6 }}>
                    {g}<span style={{ fontFamily:'var(--mono)', fontSize:10, color: active?'var(--gold-2)':'var(--ink-5)' }}>{count}</span>
                  </button>
                );
              })}
            </div>

            {/* table */}
            <div style={{ flex:1, overflowY:'auto', background:'var(--card)', border:'1px solid var(--rule)', borderTop:'none', borderRadius:'0 0 12px 12px', marginBottom:20 }}>
              <table style={{ width:'100%', borderCollapse:'collapse' }}>
                <thead>
                  <tr>
                    <Th col="title" label="Song" sort={sort} onSort={clickSort} style={{ paddingLeft:18 }}/>
                    <Th col="artist" label="Artist" sort={sort} onSort={clickSort}/>
                    <Th col="level" label="Level" sort={sort} onSort={clickSort}/>
                    <Th col="key" label="Key" sort={sort} onSort={clickSort} align="center"/>
                    <Th col="learners" label="Learning" sort={sort} onSort={clickSort} align="right"/>
                    <Th col="mastery" label="Avg. mastery" sort={sort} onSort={clickSort} align="right"/>
                    <Th col="added" label="Added" sort={sort} onSort={clickSort} align="right" style={{ paddingRight:18 }}/>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(s => {
                    const isSel = s.id === selected;
                    return (
                      <tr key={s.id} onClick={()=>setSelected(s.id)} style={{ cursor:'pointer', background: isSel?'var(--gold-tint)':'transparent', borderLeft: isSel?'3px solid var(--gold)':'3px solid transparent' }}
                        onMouseEnter={e=>{ if(!isSel) e.currentTarget.style.background='var(--paper)'; }}
                        onMouseLeave={e=>{ if(!isSel) e.currentTarget.style.background='transparent'; }}>
                        <td style={{ ...tdStyle, paddingLeft:15 }}>
                          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                            <AlbumThumb song={s} size={34}/>
                            <div style={{ minWidth:0 }}>
                              <div style={{ fontFamily:'var(--serif)', fontSize:15, fontStyle:'italic', fontWeight:500, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{s.title}</div>
                              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.08em' }}>{s.genre} · {s.year}</div>
                            </div>
                          </div>
                        </td>
                        <td style={tdStyle}>{s.artist}</td>
                        <td style={tdStyle}><LevelPill level={s.level}/></td>
                        <td style={{ ...tdStyle, textAlign:'center', fontFamily:'var(--mono)', fontWeight:500 }}>{s.key}</td>
                        <td style={{ ...tdStyle, textAlign:'right' }}>
                          <span style={{ display:'inline-flex', alignItems:'center', gap:6, justifyContent:'flex-end' }}>
                            <span style={{ display:'inline-flex' }}>
                              {learnersFor(s).map((l,i)=>(<span key={i} style={{ marginLeft:i? -6:0, border:'1.5px solid var(--card)', borderRadius:'50%' }}><Avatar s={STUDENTS[l.st]} size={18}/></span>))}
                            </span>
                            <span style={{ fontFamily:'var(--mono)', fontSize:12 }}>{s.learners}</span>
                          </span>
                        </td>
                        <td style={{ ...tdStyle, textAlign:'right' }}>
                          <span style={{ display:'inline-flex', alignItems:'center', gap:8 }}>
                            <span style={{ width:52, height:4, background:'var(--rule-2)', borderRadius:99, overflow:'hidden', display:'inline-block' }}>
                              <span style={{ display:'block', width:`${s.mastery}%`, height:'100%', background: s.mastery>=70?'var(--success)': s.mastery>=45?'var(--gold-2)':'var(--danger)', borderRadius:99 }}/>
                            </span>
                            <span style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--ink-3)', width:32, textAlign:'right', display:'inline-block' }}>{s.mastery}%</span>
                          </span>
                        </td>
                        <td style={{ ...tdStyle, textAlign:'right', paddingRight:18, fontFamily:'var(--mono)', fontSize:11.5, color:'var(--ink-4)' }}>{fmtDate(s.added)}</td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr><td colSpan={7} style={{ padding:'48px 0', textAlign:'center', color:'var(--ink-4)' }}>
                      <div style={{ fontFamily:'var(--serif)', fontSize:18, fontStyle:'italic', marginBottom:6 }}>No songs match</div>
                      <div style={{ fontSize:12 }}>Try clearing a filter or changing your search.</div>
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* detail panel */}
          {sel && <SongPanel s={sel} onClose={()=>setSelected(null)}/>}
        </div>
      </div>
    </div>
  );
};

const tdStyle = { padding:'10px 12px', borderBottom:'1px solid var(--rule-2)', fontSize:13, verticalAlign:'middle' };

const Th = ({ col, label, sort, onSort, align='left', style }) => {
  const active = sort.col === col;
  return (
    <th onClick={()=>onSort(col)} style={{ position:'sticky', top:0, zIndex:2, background:'var(--paper)', borderBottom:'1px solid var(--rule)', padding:'10px 12px', textAlign:align, cursor:'pointer', userSelect:'none', fontFamily:'var(--mono)', fontSize:10, fontWeight:500, textTransform:'uppercase', letterSpacing:'.12em', color: active?'var(--gold-2)':'var(--ink-4)', whiteSpace:'nowrap', ...style }}>
      {label}{active && <span style={{ marginLeft:5 }}>{sort.dir===1?'↑':'↓'}</span>}
    </th>
  );
};

const FilterSelect = ({ label, value, options, onChange }) => {
  const [open, setOpen] = React.useState(false);
  return (
    <div style={{ position:'relative' }}>
      <button onClick={()=>setOpen(o=>!o)} style={{ ...slStyles.ghost, borderColor: value?'var(--gold-2)':'var(--rule)', color: value?'var(--gold-2)':'var(--ink-3)', background: value?'var(--gold-tint)':'var(--card)' }}>
        <Icon d={I.filter} size={12}/> {value || label} <Icon d={I.chevronD} size={11}/>
      </button>
      {open && (
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, zIndex:20, background:'var(--card)', border:'1px solid var(--rule)', borderRadius:8, boxShadow:'var(--shadow-md)', minWidth:160, padding:4 }}>
          <div onClick={()=>{ onChange(null); setOpen(false); }} style={{ padding:'7px 10px', borderRadius:6, cursor:'pointer', fontSize:12.5, color:'var(--ink-4)' }}>All</div>
          {options.map(o => (
            <div key={o} onClick={()=>{ onChange(o); setOpen(false); }}
              onMouseEnter={e=>e.currentTarget.style.background='var(--paper)'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}
              style={{ padding:'7px 10px', borderRadius:6, cursor:'pointer', fontSize:12.5, color: value===o?'var(--gold-2)':'var(--ink-2)', fontWeight: value===o?500:400 }}>{o}</div>
          ))}
        </div>
      )}
    </div>
  );
};

const LevelPill = ({ level }) => {
  const c = { Beginner:'var(--success)', Intermediate:'var(--gold-2)', Advanced:'var(--danger)' }[level];
  return <span style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:11.5, color:'var(--ink-3)' }}><span style={{ width:7, height:7, borderRadius:'50%', background:c }}/>{level}</span>;
};

const fmtDate = (iso) => {
  const [y,m,d] = iso.split('-');
  return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m-1] + ' ' + +d + (y!=='2026' ? ' ’'+y.slice(2) : '');
};

const AlbumThumb = ({ song, size=34 }) => (
  <div style={{ width:size, height:size, borderRadius:6, flex:'0 0 auto', background:`linear-gradient(135deg, ${song.grad[0]} 0%, ${song.grad[1]} 60%, ${song.grad[2]} 100%)`, position:'relative', overflow:'hidden', boxShadow:'inset 0 -1px 0 rgba(0,0,0,.2)' }}>
    <svg viewBox="0 0 34 34" width={size} height={size} style={{ position:'absolute', inset:0 }}>
      {[12,8,4].map(r=><circle key={r} cx="17" cy="17" r={r} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="1"/>)}
    </svg>
  </div>
);

// ─── Right detail panel ───────────────────────────────────
const SongPanel = ({ s, onClose }) => {
  const learners = learnersFor(s);
  return (
    <div style={{ flex:'0 0 348px', borderLeft:'1px solid var(--rule)', background:'var(--paper)', display:'flex', flexDirection:'column', minHeight:0 }}>
      <div style={{ flex:1, overflowY:'auto', padding:'20px 22px 24px' }}>
        {/* close + actions */}
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:16 }}>
          <span style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em' }}>Song detail</span>
          <div style={{ flex:1 }}/>
          <button style={{ ...slStyles.ghost, padding:'5px 10px', fontSize:11.5 }}>Open full page</button>
          <button onClick={onClose} style={{ ...slStyles.ghost, padding:'5px 8px' }} aria-label="Close">✕</button>
        </div>

        {/* album art */}
        <div style={{ width:'100%', aspectRatio:'1', borderRadius:10, background:`linear-gradient(135deg, ${s.grad[0]} 0%, ${s.grad[1]} 60%, ${s.grad[2]} 100%)`, position:'relative', overflow:'hidden', boxShadow:'inset 0 -3px 0 rgba(0,0,0,.2), 0 14px 28px -12px rgba(0,0,0,.35)', marginBottom:16 }}>
          <svg viewBox="0 0 160 160" width="100%" height="100%" style={{ position:'absolute', inset:0 }} preserveAspectRatio="xMidYMid slice">
            {[60,50,38,26,14].map(r=><circle key={r} cx="80" cy="80" r={r} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="1"/>)}
            <circle cx="80" cy="80" r="6" fill="rgba(0,0,0,.4)"/>
          </svg>
          <div style={{ position:'absolute', bottom:12, left:14, right:14, color:'#fff', fontFamily:'var(--serif)', fontSize:12, letterSpacing:'.08em', textTransform:'uppercase', textShadow:'0 1px 2px rgba(0,0,0,.4)' }}>{s.album}</div>
        </div>

        {/* title */}
        <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:4 }}>{s.genre} · {s.year}</div>
        <div style={{ fontFamily:'var(--serif)', fontSize:26, fontStyle:'italic', fontWeight:500, letterSpacing:'-0.02em', lineHeight:1.1 }}>{s.title}</div>
        <div style={{ fontFamily:'var(--serif)', fontSize:15, color:'var(--ink-3)', marginTop:4 }}>{s.artist}</div>

        {/* meta grid */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:8, margin:'16px 0' }}>
          {[['Key',s.key],['Capo',s.capo?`fret ${s.capo}`:'—'],['Tempo',`${s.tempo}`],['Length',s.duration]].map(([l,v])=>(
            <div key={l} style={{ padding:'8px 6px', background:'var(--card)', border:'1px solid var(--rule)', borderRadius:8, textAlign:'center' }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:8.5, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em' }}>{l}</div>
              <div style={{ fontFamily:'var(--mono)', fontSize:13, fontWeight:500, marginTop:2 }}>{v}</div>
            </div>
          ))}
        </div>

        {/* tags */}
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:18 }}>
          <LevelPill level={s.level}/>
          {s.tags.map(t=>(<span key={t} style={{ fontFamily:'var(--mono)', fontSize:9.5, padding:'3px 8px', background:'var(--card)', border:'1px solid var(--rule)', borderRadius:99, color:'var(--ink-3)', textTransform:'uppercase', letterSpacing:'.08em' }}>{t}</span>))}
        </div>

        {/* usage stats */}
        <PanelSection title="Usage">
          <div style={{ display:'flex', flexDirection:'column' }}>
            <PanelStat label="Students learning" value={s.learners}/>
            <PanelStat label="Avg. mastery" value={`${s.mastery}%`}/>
            <PanelStat label="In library since" value={fmtDate(s.added)}/>
          </div>
        </PanelSection>

        {/* learners */}
        <PanelSection title="Currently learning">
          <div style={{ display:'flex', flexDirection:'column' }}>
            {learners.map((l,i)=>{
              const st = STUDENTS[l.st];
              return (
                <div key={st.id} style={{ display:'grid', gridTemplateColumns:'1fr auto', gap:8, alignItems:'center', padding:'8px 0', borderBottom: i<learners.length-1?'1px solid var(--rule-2)':'none' }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
                    <Avatar s={st} size={22}/>
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontSize:12.5, fontWeight:500, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{st.name}</div>
                      <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>{l.mins} min practised</div>
                    </div>
                  </div>
                  <StatusPill status={l.stage} compact/>
                </div>
              );
            })}
            {learners.length===0 && <div style={{ padding:'10px 0', fontSize:12, color:'var(--ink-4)', fontStyle:'italic' }}>No one is learning this yet.</div>}
          </div>
        </PanelSection>

        {/* actions */}
        <div style={{ display:'flex', gap:8, marginTop:18 }}>
          <button style={{ ...slStyles.primary, flex:1, justifyContent:'center', padding:'11px' }}>Assign to student</button>
          <button style={{ ...slStyles.ghost, padding:'11px 14px' }}><Icon d={I.play} size={12}/></button>
        </div>
      </div>
    </div>
  );
};

const PanelSection = ({ title, children }) => (
  <div style={{ marginBottom:16 }}>
    <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', paddingBottom:8, borderBottom:'1px solid var(--rule)' }}>{title}</div>
    {children}
  </div>
);

const PanelStat = ({ label, value }) => (
  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', padding:'8px 0', borderBottom:'1px solid var(--rule-2)' }}>
    <span style={{ fontSize:12, color:'var(--ink-3)' }}>{label}</span>
    <span style={{ fontFamily:'var(--serif)', fontSize:16, fontWeight:500 }}>{value}</span>
  </div>
);

Object.assign(window, { SongList, SONG_LIBRARY, learnersFor, GENRES, LEVELS, LevelPill, AlbumThumb, fmtDate });
