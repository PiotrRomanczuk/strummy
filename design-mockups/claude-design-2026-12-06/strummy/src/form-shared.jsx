// Shared field/section chrome for dedicated forms (Student, Lesson, Assignment) — mirrors SongFormA style.
const { useState: useStateF } = React;

const FIELD_STYLE_F = {
  display:'block', width:'100%', padding:'9px 12px',
  background:'var(--card)', border:'1px solid var(--rule)', borderRadius:8,
  fontSize:13, color:'var(--ink)', fontFamily:'var(--sans)', outline:'none',
};
const LABEL_STYLE_F = {
  display:'block', fontSize:11, textTransform:'uppercase', letterSpacing:'.12em',
  color:'var(--ink-3)', fontWeight:500, marginBottom:6,
};

const FieldF = ({ label, required, hint, children, width }) => (
  <div style={{ width }}>
    <div style={{ ...LABEL_STYLE_F, display:'flex', alignItems:'center', gap:4 }}>
      {label}{required && <span style={{ color:'var(--gold-2)' }}>*</span>}
    </div>
    {children}
    {hint && <div style={{ fontSize:11, color:'var(--ink-4)', marginTop:4, fontStyle:'italic' }}>{hint}</div>}
  </div>
);

const SectionF = ({ numeral, title, count, populated, defaultOpen = true, children }) => {
  const [open, setOpen] = useStateF(defaultOpen);
  return (
    <div style={{ background:'var(--card)', border:'1px solid var(--rule)', borderRadius:14, marginBottom:16, overflow:'hidden' }}>
      <div onClick={()=>setOpen(!open)} style={{
        display:'flex', alignItems:'center', gap:14, padding:'16px 22px', cursor:'pointer',
        borderBottom: open ? '1px solid var(--rule)' : 'none',
      }}>
        <div style={{ fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)', letterSpacing:'.14em' }}>{numeral}</div>
        <div style={{ flex:1, fontFamily:'var(--serif)', fontSize:18, fontWeight:500, letterSpacing:'-0.01em' }}>{title}</div>
        {populated != null && (
          <span style={{
            fontSize:11, padding:'2px 8px', borderRadius:999,
            background: populated > 0 ? 'var(--gold-tint)' : 'var(--rule-2)',
            color: populated > 0 ? 'var(--gold-2)' : 'var(--ink-4)', fontFamily:'var(--mono)',
          }}>{populated}/{count}</span>
        )}
        <Icon d={open ? I.chevronD : I.chevron} size={14} style={{ color:'var(--ink-4)' }} />
      </div>
      {open && <div style={{ padding:'18px 22px 22px 22px' }}>{children}</div>}
    </div>
  );
};

const FormShell = ({ active, children }) => (
  <div className="app-viewport" style={{
    width:1440, height:1200, display:'flex', background:'var(--ivory)', color:'var(--ink)',
    fontSize:13, overflow:'hidden', borderRadius:14,
  }}>
    <SidebarNav active={active} />
    <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0 }}>
      <TopBar variant="A" />
      <div style={{ flex:1, overflowY:'auto', padding:'28px 40px 120px', background:'var(--ivory)' }}>
        {children}
      </div>
    </div>
  </div>
);

const FormHeader = ({ crumb, current, title, sub, onCreateLabel='Save' }) => (
  <>
    <div style={{ display:'flex', alignItems:'center', gap:8, color:'var(--ink-4)', fontSize:12, fontFamily:'var(--mono)', marginBottom:14 }}>
      <span>{crumb}</span><Icon d={I.chevron} size={11} /><span style={{ color:'var(--ink-2)' }}>{current}</span>
    </div>
    <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginBottom:24 }}>
      <div>
        <h1 style={{ margin:0, fontFamily:'var(--serif)', fontWeight:400, fontSize:40, letterSpacing:'-0.02em', lineHeight:1 }}>{title}</h1>
        {sub && <div style={{ color:'var(--ink-3)', fontSize:14, marginTop:8, maxWidth:520 }}>{sub}</div>}
      </div>
      <div style={{ display:'flex', gap:10 }}>
        <button style={{ padding:'8px 14px', borderRadius:8, border:'1px solid var(--rule)', background:'var(--card)', color:'var(--ink-2)', fontSize:13, cursor:'pointer' }}>Cancel</button>
        <button style={{ padding:'8px 16px', borderRadius:8, border:'none', background:'var(--ink)', color:'var(--paper)', fontSize:13, cursor:'pointer', fontWeight:500, display:'flex', alignItems:'center', gap:6 }}>
          <Icon d={I.check} size={13} stroke="var(--paper)" />{onCreateLabel}
        </button>
      </div>
    </div>
  </>
);

Object.assign(window, { FieldF, SectionF, FIELD_STYLE_F, LABEL_STYLE_F, FormShell, FormHeader });
