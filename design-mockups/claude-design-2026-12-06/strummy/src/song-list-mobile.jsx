// Song List — mobile phone view. Reuses SONG_LIBRARY etc. from song-list.jsx.
// Search, genre chips, sort + filter bottom sheets, tap row -> detail sheet.

const mStyles = {
  chip: { flex:'0 0 auto', padding:'8px 14px', borderRadius:99, border:'1px solid var(--rule)', background:'var(--card)', color:'var(--ink-3)', fontSize:13, fontFamily:'var(--sans)', cursor:'pointer', display:'inline-flex', alignItems:'center', gap:6, minHeight:34 },
  chipActive: { background:'var(--ink)', borderColor:'var(--ink)', color:'var(--paper)', fontWeight:500 },
  sheetBtn: { display:'flex', alignItems:'center', justifyContent:'space-between', width:'100%', padding:'13px 14px', borderRadius:10, border:'none', background:'transparent', fontFamily:'var(--sans)', fontSize:15, color:'var(--ink-2)', cursor:'pointer', minHeight:46 },
};

const SORT_OPTIONS = [
  { id:'title',    label:'Title A–Z',        cmp:(a,b)=>a.title.localeCompare(b.title) },
  { id:'artist',   label:'Artist A–Z',       cmp:(a,b)=>a.artist.localeCompare(b.artist) },
  { id:'learners', label:'Most learners',    cmp:(a,b)=>b.learners-a.learners },
  { id:'mastery',  label:'Highest mastery',  cmp:(a,b)=>b.mastery-a.mastery },
  { id:'masteryL', label:'Needs work first', cmp:(a,b)=>a.mastery-b.mastery },
  { id:'added',    label:'Recently added',   cmp:(a,b)=>b.added.localeCompare(a.added) },
];

const SongListMobile = () => {
  const [query, setQuery] = React.useState('');
  const [genre, setGenre] = React.useState('All');
  const [level, setLevel] = React.useState(null);
  const [sortId, setSortId] = React.useState('title');
  const [sheet, setSheet] = React.useState(null); // 'sort' | 'filter' | null
  const [selected, setSelected] = React.useState(null);

  const rows = React.useMemo(() => {
    const sorter = SORT_OPTIONS.find(o=>o.id===sortId).cmp;
    return SONG_LIBRARY.filter(s =>
      (genre === 'All' || s.genre === genre) &&
      (!level || s.level === level) &&
      (!query || (s.title + ' ' + s.artist).toLowerCase().includes(query.toLowerCase()))
    ).sort(sorter);
  }, [query, genre, level, sortId]);

  const sel = SONG_LIBRARY.find(s => s.id === selected) || null;
  const sortLabel = SORT_OPTIONS.find(o=>o.id===sortId).label;

  return (
    <div style={{ position:'relative', height:'100%', display:'flex', flexDirection:'column', background:'var(--ivory)', color:'var(--ink)', fontFamily:'var(--sans)', fontSize:14, overflow:'hidden' }}>
      {/* header */}
      <div style={{ padding:'10px 18px 0' }}>
        <div style={{ display:'flex', alignItems:'baseline', gap:8 }}>
          <h1 style={{ margin:0, fontFamily:'var(--serif)', fontWeight:400, fontSize:28, letterSpacing:'-0.02em' }}>Songs</h1>
          <span style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--ink-4)' }}>{rows.length} of {SONG_LIBRARY.length}</span>
          <div style={{ flex:1 }}/>
          <button aria-label="Add song" style={{ width:38, height:38, borderRadius:'50%', border:'none', background:'var(--ink)', color:'var(--paper)', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer' }}><Icon d={I.plus} size={15} stroke="var(--paper)"/></button>
        </div>
        {/* search */}
        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 14px', background:'var(--card)', border:'1px solid var(--rule)', borderRadius:12, color:'var(--ink-4)', margin:'12px 0 10px' }}>
          <Icon d={I.search} size={15}/>
          <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search title or artist…" style={{ border:'none', outline:'none', background:'transparent', fontFamily:'var(--sans)', fontSize:15, color:'var(--ink)', flex:1, minWidth:0 }}/>
          {query && <span onClick={()=>setQuery('')} style={{ cursor:'pointer', fontFamily:'var(--mono)', fontSize:13, padding:4 }}>✕</span>}
        </div>
      </div>

      {/* chips: sort + filter + genres */}
      <div style={{ display:'flex', gap:8, overflowX:'auto', padding:'2px 18px 12px', WebkitOverflowScrolling:'touch', scrollbarWidth:'none' }}>
        <button onClick={()=>setSheet('sort')} style={{ ...mStyles.chip, borderColor:'var(--gold-2)', color:'var(--gold-2)', background:'var(--gold-tint)' }}>
          <Icon d={I.chevronD} size={12}/> {sortLabel}
        </button>
        <button onClick={()=>setSheet('filter')} style={{ ...mStyles.chip, ...(level?{ borderColor:'var(--gold-2)', color:'var(--gold-2)', background:'var(--gold-tint)' }:{}) }}>
          <Icon d={I.filter} size={12}/> {level || 'Level'}
        </button>
        <span style={{ flex:'0 0 auto', width:1, background:'var(--rule)', margin:'4px 2px' }}></span>
        {GENRES.map(g => (
          <button key={g} onClick={()=>setGenre(g)} style={{ ...mStyles.chip, ...(genre===g?mStyles.chipActive:{}) }}>{g}</button>
        ))}
      </div>

      {/* list */}
      <div style={{ flex:1, overflowY:'auto', padding:'0 14px 24px' }}>
        <div style={{ background:'var(--card)', border:'1px solid var(--rule)', borderRadius:14, overflow:'hidden' }}>
          {rows.map((s,i) => (
            <div key={s.id} onClick={()=>setSelected(s.id)} style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', minHeight:64, borderBottom: i<rows.length-1?'1px solid var(--rule-2)':'none', cursor:'pointer' }}>
              <AlbumThumb song={s} size={44}/>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontFamily:'var(--serif)', fontSize:16, fontStyle:'italic', fontWeight:500, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{s.title}</div>
                <div style={{ fontSize:12.5, color:'var(--ink-4)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', marginTop:2 }}>{s.artist} · <span style={{ fontFamily:'var(--mono)', fontSize:11 }}>{s.key}</span></div>
              </div>
              <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:4, flex:'0 0 auto' }}>
                <span style={{ fontFamily:'var(--mono)', fontSize:12, color:'var(--ink-3)' }}>{s.mastery}%</span>
                <span style={{ width:44, height:4, background:'var(--rule-2)', borderRadius:99, overflow:'hidden', display:'inline-block' }}>
                  <span style={{ display:'block', width:`${s.mastery}%`, height:'100%', background: s.mastery>=70?'var(--success)': s.mastery>=45?'var(--gold-2)':'var(--danger)', borderRadius:99 }}></span>
                </span>
                <span style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)' }}>{s.learners} learning</span>
              </div>
              <Icon d={I.chevronR || 'M9 6l6 6-6 6'} size={14} style={{ color:'var(--ink-5)', flex:'0 0 auto' }}/>
            </div>
          ))}
          {rows.length===0 && (
            <div style={{ padding:'44px 20px', textAlign:'center', color:'var(--ink-4)' }}>
              <div style={{ fontFamily:'var(--serif)', fontSize:18, fontStyle:'italic', marginBottom:6 }}>No songs match</div>
              <div style={{ fontSize:13 }}>Try clearing a filter or changing your search.</div>
            </div>
          )}
        </div>
      </div>

      {/* sort / filter sheets */}
      {sheet && (
        <Sheet onClose={()=>setSheet(null)} title={sheet==='sort'?'Sort by':'Filter by level'}>
          {sheet==='sort' && SORT_OPTIONS.map(o=>(
            <button key={o.id} onClick={()=>{ setSortId(o.id); setSheet(null); }} style={{ ...mStyles.sheetBtn, background: sortId===o.id?'var(--gold-tint)':'transparent', color: sortId===o.id?'var(--gold-2)':'var(--ink-2)', fontWeight: sortId===o.id?500:400 }}>
              {o.label}{sortId===o.id && <Icon d={I.check || 'M5 13l4 4L19 7'} size={15}/>}
            </button>
          ))}
          {sheet==='filter' && [null, ...LEVELS].map(l=>(
            <button key={l||'all'} onClick={()=>{ setLevel(l); setSheet(null); }} style={{ ...mStyles.sheetBtn, background: level===l?'var(--gold-tint)':'transparent', color: level===l?'var(--gold-2)':'var(--ink-2)', fontWeight: level===l?500:400 }}>
              {l || 'All levels'}{level===l && <Icon d={I.check || 'M5 13l4 4L19 7'} size={15}/>}
            </button>
          ))}
        </Sheet>
      )}

      {/* detail sheet */}
      {sel && <MobileSongDetail s={sel} onClose={()=>setSelected(null)}/>}
    </div>
  );
};

const Sheet = ({ title, onClose, children }) => (
  <div style={{ position:'absolute', inset:0, zIndex:40, display:'flex', flexDirection:'column', justifyContent:'flex-end' }}>
    <div onClick={onClose} style={{ position:'absolute', inset:0, background:'rgba(26,22,19,.35)' }}></div>
    <div style={{ position:'relative', background:'var(--paper)', borderRadius:'18px 18px 0 0', padding:'8px 12px 28px', boxShadow:'0 -8px 30px rgba(26,22,19,.18)' }}>
      <div style={{ width:36, height:4, borderRadius:99, background:'var(--rule)', margin:'4px auto 10px' }}></div>
      <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', padding:'0 14px 8px' }}>{title}</div>
      {children}
    </div>
  </div>
);

const MobileSongDetail = ({ s, onClose }) => {
  const learners = learnersFor(s);
  return (
    <div style={{ position:'absolute', inset:0, zIndex:50, display:'flex', flexDirection:'column', justifyContent:'flex-end' }}>
      <div onClick={onClose} style={{ position:'absolute', inset:0, background:'rgba(26,22,19,.4)' }}></div>
      <div style={{ position:'relative', background:'var(--paper)', borderRadius:'20px 20px 0 0', maxHeight:'88%', display:'flex', flexDirection:'column', boxShadow:'0 -10px 40px rgba(26,22,19,.25)' }}>
        <div style={{ width:36, height:4, borderRadius:99, background:'var(--rule)', margin:'10px auto 0', flex:'0 0 auto' }}></div>
        <div style={{ flex:1, overflowY:'auto', padding:'14px 20px 26px' }}>
          {/* header row */}
          <div style={{ display:'flex', gap:14, alignItems:'center', marginBottom:16 }}>
            <AlbumThumb song={s} size={72}/>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--gold-2)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:3 }}>{s.genre} · {s.year}</div>
              <div style={{ fontFamily:'var(--serif)', fontSize:22, fontStyle:'italic', fontWeight:500, lineHeight:1.1 }}>{s.title}</div>
              <div style={{ fontFamily:'var(--serif)', fontSize:14, color:'var(--ink-3)', marginTop:3 }}>{s.artist}</div>
            </div>
            <button onClick={onClose} aria-label="Close" style={{ alignSelf:'flex-start', width:32, height:32, borderRadius:'50%', border:'1px solid var(--rule)', background:'var(--card)', color:'var(--ink-3)', cursor:'pointer', fontSize:13 }}>✕</button>
          </div>

          {/* meta grid */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:8, marginBottom:14 }}>
            {[['Key',s.key],['Capo',s.capo?`fret ${s.capo}`:'—'],['Tempo',`${s.tempo}`],['Length',s.duration]].map(([l,v])=>(
              <div key={l} style={{ padding:'9px 4px', background:'var(--card)', border:'1px solid var(--rule)', borderRadius:10, textAlign:'center' }}>
                <div style={{ fontFamily:'var(--mono)', fontSize:8.5, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em' }}>{l}</div>
                <div style={{ fontFamily:'var(--mono)', fontSize:13, fontWeight:500, marginTop:2 }}>{v}</div>
              </div>
            ))}
          </div>

          {/* tags */}
          <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:18 }}>
            <LevelPill level={s.level}/>
            {s.tags.map(t=>(<span key={t} style={{ fontFamily:'var(--mono)', fontSize:9.5, padding:'4px 9px', background:'var(--card)', border:'1px solid var(--rule)', borderRadius:99, color:'var(--ink-3)', textTransform:'uppercase', letterSpacing:'.08em' }}>{t}</span>))}
          </div>

          {/* usage */}
          <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', paddingBottom:8, borderBottom:'1px solid var(--rule)' }}>Usage</div>
          {[['Students learning', s.learners],['Avg. mastery', `${s.mastery}%`],['In library since', fmtDate(s.added)]].map(([l,v])=>(
            <div key={l} style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', padding:'9px 0', borderBottom:'1px solid var(--rule-2)' }}>
              <span style={{ fontSize:13, color:'var(--ink-3)' }}>{l}</span>
              <span style={{ fontFamily:'var(--serif)', fontSize:16, fontWeight:500 }}>{v}</span>
            </div>
          ))}

          {/* learners */}
          <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', padding:'18px 0 8px', borderBottom:'1px solid var(--rule)' }}>Currently learning</div>
          {learners.map((l,i)=>{
            const st = STUDENTS[l.st];
            return (
              <div key={st.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 0', borderBottom: i<learners.length-1?'1px solid var(--rule-2)':'none' }}>
                <Avatar s={st} size={30}/>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:14, fontWeight:500 }}>{st.name}</div>
                  <div style={{ fontFamily:'var(--mono)', fontSize:10.5, color:'var(--ink-4)' }}>{l.mins} min practised</div>
                </div>
                <StatusPill status={l.stage} compact/>
              </div>
            );
          })}
          {learners.length===0 && <div style={{ padding:'12px 0', fontSize:13, color:'var(--ink-4)', fontStyle:'italic' }}>No one is learning this yet.</div>}

          {/* actions */}
          <div style={{ display:'flex', gap:8, marginTop:20 }}>
            <button style={{ flex:1, padding:'14px', borderRadius:12, border:'none', background:'var(--ink)', color:'var(--paper)', fontFamily:'var(--sans)', fontSize:15, fontWeight:500, cursor:'pointer' }}>Assign to student</button>
            <button style={{ padding:'14px 18px', borderRadius:12, border:'1px solid var(--rule)', background:'var(--card)', color:'var(--ink-3)', cursor:'pointer' }}><Icon d={I.play} size={14}/></button>
          </div>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { SongListMobile });
