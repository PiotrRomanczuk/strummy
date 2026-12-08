// Student Form — Add/Edit student. Editorial style matching SongFormA.
const StudentForm = ({ mode='create' }) => {
  const [name, setName] = useStateF(mode==='edit' ? 'Emma Johnson' : '');
  const [level, setLevel] = useStateF('beginner');
  const [color, setColor] = useStateF('#c89523');

  const AVATAR_COLORS = ['#c89523','#b84a3a','#3a7d3a','#3a5a7d','#6d4fa0','#c17a3a'];
  const initials = name.trim().split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join('').toUpperCase() || '—';

  return (
    <FormShell active="students">
      <FormHeader crumb="Students" current={mode==='edit' ? 'Edit student' : 'New student'}
        title={<>{mode==='edit' ? 'Edit' : 'Add a'} <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>student</em>.</>}
        sub="Contact info, billing, and lesson schedule. Only name and level are required to get started."
        onCreateLabel={mode==='edit' ? 'Save changes' : 'Add student'} />

      <div style={{ display:'grid', gridTemplateColumns:'1fr 320px', gap:20 }}>
        <div>
          <SectionF numeral="I · IDENTITY" title="Who they are" count={4} populated={2}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
              <FieldF label="Full name" required>
                <input style={{ ...FIELD_STYLE_F, background:'var(--gold-tint)', borderColor:'var(--gold-dim)' }} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Emma Johnson" />
              </FieldF>
              <FieldF label="Instrument" hint="Default: Guitar">
                <select style={FIELD_STYLE_F} defaultValue="Guitar">
                  {['Guitar','Bass','Ukulele','Piano'].map(v=><option key={v}>{v}</option>)}
                </select>
              </FieldF>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16 }}>
              <FieldF label="Level" required>
                <div style={{ display:'flex', gap:6 }}>
                  {['beginner','intermediate','advanced'].map(v => (
                    <button key={v} onClick={()=>setLevel(v)} style={{
                      flex:1, padding:'8px', fontSize:11, borderRadius:8, cursor:'pointer',
                      border:'1px solid var(--rule)',
                      background: level===v ? 'var(--ink)' : 'var(--card)',
                      color: level===v ? 'var(--paper)' : 'var(--ink-3)',
                      textTransform:'capitalize', fontWeight: level===v ? 500 : 400,
                    }}>{v}</button>
                  ))}
                </div>
              </FieldF>
              <FieldF label="Start date">
                <input style={FIELD_STYLE_F} defaultValue="2026-04-23" />
              </FieldF>
              <FieldF label="Avatar color">
                <div style={{ display:'flex', gap:6, alignItems:'center' }}>
                  {AVATAR_COLORS.map(c=>(
                    <button key={c} onClick={()=>setColor(c)} style={{
                      width:22, height:22, borderRadius:'50%', background:c, cursor:'pointer',
                      border: color===c ? '2px solid var(--ink)' : '2px solid transparent',
                    }} />
                  ))}
                </div>
              </FieldF>
            </div>
          </SectionF>

          <SectionF numeral="II · CONTACT" title="Student & parent contact" count={4} populated={1}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
              <FieldF label="Student email">
                <input style={FIELD_STYLE_F} placeholder="student@email.com" />
              </FieldF>
              <FieldF label="Student phone">
                <input style={FIELD_STYLE_F} placeholder="(555) 000-0000" />
              </FieldF>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
              <FieldF label="Parent / guardian name" hint="For students under 18">
                <input style={FIELD_STYLE_F} placeholder="e.g. Karen Johnson" />
              </FieldF>
              <FieldF label="Parent email" required>
                <input style={{ ...FIELD_STYLE_F, background:'var(--gold-tint)', borderColor:'var(--gold-dim)' }} placeholder="parent@email.com" />
              </FieldF>
            </div>
          </SectionF>

          <SectionF numeral="III · SCHEDULE" title="Recurring lesson" count={3} populated={3}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16 }}>
              <FieldF label="Day">
                <select style={FIELD_STYLE_F} defaultValue="Thu">
                  {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><option key={d}>{d}</option>)}
                </select>
              </FieldF>
              <FieldF label="Time">
                <input style={{ ...FIELD_STYLE_F, fontFamily:'var(--mono)' }} defaultValue="4:00 PM" />
              </FieldF>
              <FieldF label="Duration">
                <select style={FIELD_STYLE_F} defaultValue="45">
                  {[30,45,60].map(d=><option key={d} value={d}>{d} min</option>)}
                </select>
              </FieldF>
            </div>
          </SectionF>

          <SectionF numeral="IV · BILLING" title="Rate & notes" count={2} populated={1}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
              <FieldF label="Rate per lesson">
                <div style={{ position:'relative' }}>
                  <span style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'var(--ink-4)', fontSize:13 }}>$</span>
                  <input style={{ ...FIELD_STYLE_F, paddingLeft:22, fontFamily:'var(--mono)' }} defaultValue="65" />
                </div>
              </FieldF>
              <FieldF label="Billing cycle">
                <select style={FIELD_STYLE_F} defaultValue="Monthly">
                  {['Per lesson','Weekly','Monthly'].map(v=><option key={v}>{v}</option>)}
                </select>
              </FieldF>
            </div>
            <FieldF label="Goals / notes" hint="What is this student working toward?">
              <textarea style={{ ...FIELD_STYLE_F, minHeight:90, resize:'vertical', lineHeight:1.5 }} placeholder="e.g. Wants to play at a friend's wedding by June. Focus on fingerpicking repertoire." />
            </FieldF>
          </SectionF>
        </div>

        <div style={{ position:'sticky', top:0, alignSelf:'flex-start' }}>
          <div style={{ background:'var(--card)', border:'1px solid var(--rule)', borderRadius:14, padding:20 }}>
            <div style={{ color:'var(--ink-4)', fontSize:11, textTransform:'uppercase', letterSpacing:'.14em', fontWeight:500, marginBottom:14 }}>Preview</div>
            <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:16 }}>
              <div style={{ width:52, height:52, borderRadius:'50%', background:color, color:'#fff', display:'grid', placeItems:'center', fontSize:18, fontWeight:600 }}>{initials}</div>
              <div>
                <div style={{ fontFamily:'var(--serif)', fontSize:19, fontWeight:500 }}>{name || 'New student'}</div>
                <div style={{ fontSize:12, color:'var(--ink-3)', textTransform:'capitalize' }}>{level}</div>
              </div>
            </div>
            <div style={{ paddingTop:14, borderTop:'1px solid var(--rule)', display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, fontSize:12 }}>
              <div><div style={{ color:'var(--ink-4)', fontFamily:'var(--mono)', fontSize:10, textTransform:'uppercase' }}>Lesson</div><div style={{ fontWeight:500 }}>Thu 4:00 PM</div></div>
              <div><div style={{ color:'var(--ink-4)', fontFamily:'var(--mono)', fontSize:10, textTransform:'uppercase' }}>Rate</div><div style={{ fontWeight:500 }}>$65/mo</div></div>
            </div>
          </div>
        </div>
      </div>
    </FormShell>
  );
};

Object.assign(window, { StudentForm });
