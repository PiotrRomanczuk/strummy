// Assignment Form — dedicated full-page create/edit. Editorial style matching SongFormA.
const AssignmentForm = ({ mode='create' }) => {
  const [students, setStudents] = useStateF(['s1']);
  const [songId, setSongId] = useStateF('sg-bb');
  const [submissionType, setSubmissionType] = useStateF(1);
  const song = songById(songId);

  const toggleStudent = (id) => setStudents(s => s.includes(id) ? s.filter(x=>x!==id) : [...s, id]);

  return (
    <FormShell active="assign">
      <FormHeader crumb="Assignments" current={mode==='edit' ? 'Edit assignment' : 'New assignment'}
        title={<>New <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>assignment</em>.</>}
        sub="Assign a song or drill to one or more students, with a due date and practice target."
        onCreateLabel="Send assignment" />

      <div style={{ display:'grid', gridTemplateColumns:'1fr 320px', gap:20 }}>
        <div>
          <SectionF numeral="I · WHO" title="Students" count={STUDENTS.length} populated={students.length}>
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              {STUDENTS.map(s=>{
                const on = students.includes(s.id);
                return (
                  <button key={s.id} onClick={()=>toggleStudent(s.id)} style={{
                    display:'flex', alignItems:'center', gap:8, padding:'6px 12px 6px 6px', borderRadius:999,
                    border: on ? '1px solid var(--gold-2)' : '1px solid var(--rule)',
                    background: on ? 'var(--gold-tint)' : 'var(--card)', cursor:'pointer',
                  }}>
                    <Avatar s={s} size={22} /><span style={{ fontSize:12, fontWeight: on ? 500 : 400 }}>{s.name.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </SectionF>

          <SectionF numeral="II · WHAT" title="Song or drill" count={1} populated={1}>
            <FieldF label="Song / drill" required>
              <select value={songId} onChange={e=>setSongId(e.target.value)} style={{ ...FIELD_STYLE_F, background:'var(--gold-tint)', borderColor:'var(--gold-dim)' }}>
                {LESSON_SONGS_LIB.map(sg=><option key={sg.id} value={sg.id}>{sg.title} — {sg.author}</option>)}
              </select>
            </FieldF>
            <div style={{ marginTop:16 }}>
              <FieldF label="Task description" required>
                <textarea style={{ ...FIELD_STYLE_F, minHeight:80, resize:'vertical', lineHeight:1.5 }} defaultValue="Bars 1–8 from memory, alternating bass clean at 60 BPM. Submit 3 takes." />
              </FieldF>
            </div>
          </SectionF>

          <SectionF numeral="III · WHEN" title="Due date & target" count={2} populated={2}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
              <FieldF label="Due date" required><input style={{ ...FIELD_STYLE_F, background:'var(--gold-tint)', borderColor:'var(--gold-dim)' }} defaultValue="2026-04-30" /></FieldF>
              <FieldF label="Daily target">
                <select style={FIELD_STYLE_F} defaultValue="10">
                  {[5,10,15,20].map(m=><option key={m} value={m}>{m} min/day</option>)}
                </select>
              </FieldF>
            </div>
          </SectionF>

          <SectionF numeral="IV · PROOF" title="Submission type" count={1} populated={1}>
            <FieldF label="How should they submit?">
              <div style={{ display:'flex', gap:6 }}>
                {['Self-report','Audio recording','Video','Note'].map((t,i)=>(
                  <span key={t} onClick={()=>setSubmissionType(i)} style={{
                    padding:'8px 12px', borderRadius:8, fontSize:12, cursor:'pointer',
                    background: submissionType===i ? 'var(--ink)' : 'var(--card)',
                    color: submissionType===i ? 'var(--paper)' : 'var(--ink-3)',
                    border:'1px solid', borderColor: submissionType===i ? 'var(--ink)' : 'var(--rule)',
                  }}>{t}</span>
                ))}
              </div>
            </FieldF>
          </SectionF>
        </div>

        <div style={{ position:'sticky', top:0, alignSelf:'flex-start' }}>
          <div style={{ background:'var(--card)', border:'1px solid var(--rule)', borderRadius:14, padding:20 }}>
            <div style={{ color:'var(--ink-4)', fontSize:11, textTransform:'uppercase', letterSpacing:'.14em', fontWeight:500, marginBottom:14 }}>Preview</div>
            <div style={{ fontFamily:'var(--serif)', fontStyle:'italic', fontSize:20, fontWeight:500, marginBottom:6 }}>{song ? song.title : '—'}</div>
            <div style={{ fontSize:12, color:'var(--ink-3)', marginBottom:14 }}>{song ? song.author : ''}</div>
            <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:14 }}>
              {students.map(id=>{ const s = STUDENTS.find(x=>x.id===id); return s && (
                <span key={id} style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'3px 10px 3px 4px', background:'var(--paper)', border:'1px solid var(--rule)', borderRadius:999, fontSize:11 }}>
                  <Avatar s={s} size={16} />{s.name.split(' ')[0]}
                </span>
              );})}
            </div>
            <div style={{ paddingTop:12, borderTop:'1px solid var(--rule)', fontSize:12, color:'var(--ink-3)' }}>
              Due <strong style={{ color:'var(--ink-2)' }}>Apr 30</strong> · 10 min/day
            </div>
          </div>
        </div>
      </div>
    </FormShell>
  );
};

Object.assign(window, { AssignmentForm });
