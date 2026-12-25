// Lesson Form — Schedule/book a lesson. Editorial style matching SongFormA.
const LessonForm = ({ mode='create' }) => {
  const [student, setStudent] = useStateF(STUDENTS[0].id);
  const [recurring, setRecurring] = useStateF(true);
  const [songs, setSongs] = useStateF(['sg-bb','sg-ls']);
  const cur = STUDENTS.find(s=>s.id===student);

  const toggleSong = (id) => setSongs(s => s.includes(id) ? s.filter(x=>x!==id) : [...s, id]);

  return (
    <FormShell active="lessons">
      <FormHeader crumb="Lessons" current={mode==='edit' ? 'Edit lesson' : 'New lesson'}
        title={<>{mode==='edit' ? 'Edit' : 'Schedule a'} <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>lesson</em>.</>}
        sub="Pick a student, time, and what you'll cover. Songs and notes carry into the live lesson view."
        onCreateLabel={mode==='edit' ? 'Save changes' : 'Schedule lesson'} />

      <div style={{ display:'grid', gridTemplateColumns:'1fr 320px', gap:20 }}>
        <div>
          <SectionF numeral="I · WHO & WHEN" title="Student & time" count={4} populated={4}>
            <div style={{ marginBottom:16 }}>
              <FieldF label="Student" required>
                <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                  {STUDENTS.map(s=>(
                    <button key={s.id} onClick={()=>setStudent(s.id)} style={{
                      display:'flex', alignItems:'center', gap:8, padding:'6px 12px 6px 6px', borderRadius:999,
                      border: student===s.id ? '1px solid var(--gold-2)' : '1px solid var(--rule)',
                      background: student===s.id ? 'var(--gold-tint)' : 'var(--card)', cursor:'pointer',
                    }}>
                      <Avatar s={s} size={22} /><span style={{ fontSize:12, fontWeight: student===s.id ? 500 : 400 }}>{s.name.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </FieldF>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16 }}>
              <FieldF label="Date" required><input style={{ ...FIELD_STYLE_F, background:'var(--gold-tint)', borderColor:'var(--gold-dim)' }} defaultValue="2026-04-30" /></FieldF>
              <FieldF label="Time" required><input style={{ ...FIELD_STYLE_F, fontFamily:'var(--mono)', background:'var(--gold-tint)', borderColor:'var(--gold-dim)' }} defaultValue="4:00 PM" /></FieldF>
              <FieldF label="Duration"><select style={FIELD_STYLE_F} defaultValue="45">{[30,45,60].map(d=><option key={d} value={d}>{d} min</option>)}</select></FieldF>
            </div>
          </SectionF>

          <SectionF numeral="II · FORMAT" title="Location & recurrence" count={2} populated={2}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
              <FieldF label="Format">
                <div style={{ display:'flex', gap:6 }}>
                  {['In-person','Video call'].map((v,i)=>(
                    <span key={v} style={{
                      flex:1, textAlign:'center', padding:'8px', borderRadius:8, fontSize:12, cursor:'pointer',
                      border:'1px solid var(--rule)',
                      background: i===0 ? 'var(--ink)' : 'var(--card)', color: i===0 ? 'var(--paper)' : 'var(--ink-3)',
                    }}>{v}</span>
                  ))}
                </div>
              </FieldF>
              <FieldF label="Repeats">
                <div onClick={()=>setRecurring(!recurring)} style={{
                  display:'flex', alignItems:'center', gap:10, padding:'8px 12px', border:'1px solid var(--rule)',
                  borderRadius:8, cursor:'pointer', background:'var(--card)',
                }}>
                  <div style={{ width:34, height:18, borderRadius:99, background: recurring ? 'var(--gold-2)' : 'var(--rule-2)', position:'relative', flex:'0 0 auto' }}>
                    <div style={{ width:14, height:14, borderRadius:'50%', background:'#fff', position:'absolute', top:2, left: recurring ? 18 : 2, transition:'left .15s' }} />
                  </div>
                  <span style={{ fontSize:12, color:'var(--ink-3)' }}>{recurring ? 'Weekly, same day/time' : 'One-time lesson'}</span>
                </div>
              </FieldF>
            </div>
          </SectionF>

          <SectionF numeral="III · PLAN" title="Songs to cover" count={LESSON_SONGS_LIB.length} populated={songs.length}>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(2, 1fr)', gap:8 }}>
              {LESSON_SONGS_LIB.slice(0,10).map(sg=>{
                const on = songs.includes(sg.id);
                return (
                  <div key={sg.id} onClick={()=>toggleSong(sg.id)} style={{
                    display:'flex', alignItems:'center', gap:10, padding:'8px 12px', borderRadius:8, cursor:'pointer',
                    border: on ? '1px solid var(--gold-2)' : '1px solid var(--rule)',
                    background: on ? 'var(--gold-tint)' : 'var(--card)',
                  }}>
                    <div style={{
                      width:16, height:16, borderRadius:4, flex:'0 0 auto',
                      border: on ? 'none' : '1px solid var(--rule)', background: on ? 'var(--gold-2)' : 'transparent',
                      display:'grid', placeItems:'center',
                    }}>{on && <Icon d={I.check} size={10} stroke="#fff" />}</div>
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontFamily:'var(--serif)', fontStyle:'italic', fontSize:13, fontWeight:500, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{sg.title}</div>
                      <div style={{ fontSize:11, color:'var(--ink-4)' }}>{sg.author} · {sg.key}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionF>

          <SectionF numeral="IV · NOTES" title="Lesson plan notes" count={1} populated={1}>
            <FieldF label="Notes" hint="Carries over to the live lesson view">
              <textarea style={{ ...FIELD_STYLE_F, minHeight:100, resize:'vertical', lineHeight:1.5 }} defaultValue="Open with 10-min warmup. Blackbird: slow to 60 BPM, isolate the pinch. End with Landslide bridge twice at tempo." />
            </FieldF>
          </SectionF>
        </div>

        <div style={{ position:'sticky', top:0, alignSelf:'flex-start' }}>
          <div style={{ background:'var(--card)', border:'1px solid var(--rule)', borderRadius:14, padding:20 }}>
            <div style={{ color:'var(--ink-4)', fontSize:11, textTransform:'uppercase', letterSpacing:'.14em', fontWeight:500, marginBottom:14 }}>Preview</div>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14 }}>
              <Avatar s={cur} size={36} />
              <div>
                <div style={{ fontFamily:'var(--serif)', fontSize:16, fontWeight:500 }}>{cur.name}</div>
                <div style={{ fontSize:12, color:'var(--ink-3)' }}>Apr 30 · 4:00 PM · 45 min</div>
              </div>
            </div>
            <div style={{ paddingTop:12, borderTop:'1px solid var(--rule)' }}>
              <div style={{ fontSize:10, textTransform:'uppercase', letterSpacing:'.12em', color:'var(--ink-4)', fontFamily:'var(--mono)', marginBottom:8 }}>Songs ({songs.length})</div>
              <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {songs.map(id=>{ const sg = songById(id); return sg && (
                  <div key={id} style={{ fontSize:12, fontFamily:'var(--serif)', fontStyle:'italic' }}>{sg.title}</div>
                );})}
              </div>
            </div>
          </div>
        </div>
      </div>
    </FormShell>
  );
};

Object.assign(window, { LessonForm });
