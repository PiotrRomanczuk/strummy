// Auth screens — sign in · magic link sent · role select.
// Each presented as a centered card on the ivory background.

const AuthCard = ({ children, width = 440 }) => (
  <div style={{
    width, background:'var(--card)', border:'1px solid var(--rule)',
    borderRadius:14, padding:'40px 36px',
    boxShadow:'0 24px 60px -28px rgba(26,22,19,.15)',
  }}>
    {/* brand */}
    <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:28 }}>
      <div style={{
        width:32, height:32, borderRadius:8,
        background:'linear-gradient(135deg, var(--gold) 0%, var(--gold-2) 100%)',
        display:'grid', placeItems:'center', color:'#fff',
        boxShadow:'inset 0 -1px 0 rgba(0,0,0,.15)',
      }}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
          <path d="M5 19c0-3 2-5 4-6s2-4 5-4 5 3 5 3-2 2-5 2-3 2-5 3-4 2-4 2z"/>
        </svg>
      </div>
      <div style={{ fontFamily:'var(--serif)', fontSize:21, fontWeight:500, letterSpacing:'-0.01em' }}>Strummy</div>
    </div>
    {children}
  </div>
);

const AuthBg = ({ width, height, children }) => (
  <div style={{
    width, height, background:'var(--ivory)',
    display:'grid', placeItems:'center',
    borderRadius:'var(--radius-lg)', overflow:'hidden',
    fontFamily:'var(--sans)', color:'var(--ink)',
    position:'relative',
  }}>
    {/* faint staff lines decorative */}
    <div style={{ position:'absolute', inset:0, opacity:0.6, pointerEvents:'none' }}>
      <StaffLines width="100%" height={height || 700} count={5} color="var(--rule-2)"/>
    </div>
    <div style={{ position:'relative', zIndex:1 }}>{children}</div>
  </div>
);

// ─── 1. Sign in ─────────────────────────────────────────
const AuthSignIn = ({ width = 1280, height = 800 }) => (
  <AuthBg width={width} height={height}>
    <AuthCard>
      <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:6 }}>Welcome back</div>
      <h1 style={{ margin:'0 0 8px', fontFamily:'var(--serif)', fontWeight:400, fontSize:34, letterSpacing:'-0.02em', lineHeight:1 }}>
        Sign <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>in</em>.
      </h1>
      <p style={{ margin:'0 0 24px', fontSize:13, color:'var(--ink-4)', lineHeight:1.55 }}>
        Pop in your email — we'll send a one-click magic link. No passwords.
      </p>

      <label style={authLabel}>Email</label>
      <input defaultValue="sarah.chen@strummy.app" style={authInput}/>

      <button style={{
        marginTop:18, width:'100%', padding:'13px 16px', borderRadius:8, border:'none',
        background:'var(--ink)', color:'var(--paper)', fontSize:14, fontWeight:500, cursor:'pointer',
        display:'flex', alignItems:'center', justifyContent:'center', gap:8,
      }}>
        <Icon d={LI.email} size={14} stroke="var(--paper)"/> Send magic link
      </button>

      <div style={{ display:'flex', alignItems:'center', gap:12, margin:'24px 0 16px' }}>
        <span style={{ flex:1, height:1, background:'var(--rule)' }}/>
        <span style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.12em' }}>or</span>
        <span style={{ flex:1, height:1, background:'var(--rule)' }}/>
      </div>

      <button style={authBtnSecondary}>
        <span style={{ width:18, height:18, borderRadius:'50%', background:'#fff', display:'inline-grid', placeItems:'center', fontFamily:'var(--serif)', fontWeight:700, fontSize:12, color:'#4285F4', border:'1px solid var(--rule)' }}>G</span>
        Continue with Google
      </button>
      <button style={{ ...authBtnSecondary, marginTop:8 }}>
        <span style={{ width:18, height:18 }}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M17 1.5c-1.4.1-3.1 1-4 2-.9 1-1.7 2.5-1.5 4 1.5.1 3.1-.8 4-1.8.9-1 1.6-2.5 1.5-4.2zm5 16c-.7 1.6-1.1 2.3-2 3.7-1.3 2-3.1 4.4-5.4 4.4-2 0-2.6-1.3-5.4-1.3s-3.4 1.3-5.4 1.3c-2.3 0-4-2.3-5.3-4.2-3.6-5.4-4-11.8-1.8-15.2 1.6-2.4 4.1-3.8 6.5-3.8 2.4 0 4 1.3 6 1.3 2 0 3.2-1.3 6-1.3 2.1 0 4.4 1.2 6 3.2-5.3 2.9-4.4 10.4 1.8 11.9z"/></svg>
        </span>
        Continue with Apple
      </button>

      <div style={{ marginTop:24, paddingTop:18, borderTop:'1px solid var(--rule)', fontSize:12, color:'var(--ink-4)', textAlign:'center' }}>
        New to Strummy?{' '}
        <span style={{ color:'var(--gold-2)', fontWeight:500, cursor:'pointer' }}>Start your studio →</span>
      </div>
    </AuthCard>
  </AuthBg>
);

// ─── 2. Magic link sent ─────────────────────────────────
const AuthMagicLinkSent = ({ width = 1280, height = 800 }) => (
  <AuthBg width={width} height={height}>
    <AuthCard>
      <div style={{
        width:64, height:64, borderRadius:'50%',
        background:'var(--gold-tint)', display:'grid', placeItems:'center',
        marginBottom:18, border:'1px solid var(--gold-dim)',
      }}>
        <Icon d={LI.email} size={28} stroke="var(--gold-2)" strokeWidth={1.4}/>
      </div>
      <h1 style={{ margin:'0 0 8px', fontFamily:'var(--serif)', fontWeight:400, fontSize:30, letterSpacing:'-0.02em', lineHeight:1.1 }}>
        Check your inbox.
      </h1>
      <p style={{ margin:'0 0 4px', fontSize:14, color:'var(--ink-3)', lineHeight:1.55 }}>
        We sent a magic link to
      </p>
      <p style={{ margin:'0 0 24px', fontFamily:'var(--mono)', fontSize:14, color:'var(--ink)', fontWeight:500 }}>
        sarah.chen@strummy.app
      </p>

      <div style={{
        padding:'14px 16px', background:'var(--paper)',
        border:'1px solid var(--rule)', borderRadius:10,
      }}>
        <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:8 }}>What happens next</div>
        <ol style={{ margin:0, paddingLeft:20, fontSize:13, color:'var(--ink-2)', lineHeight:1.65 }}>
          <li>Open the email from <strong style={{ fontWeight:500 }}>hello@strummy.app</strong></li>
          <li>Click <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>"Sign in to Strummy"</em></li>
          <li>You'll land back here, signed in.</li>
        </ol>
      </div>

      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginTop:22 }}>
        <button style={{ background:'none', border:'none', color:'var(--ink-4)', fontSize:13, cursor:'pointer', textDecoration:'underline' }}>
          ← Use a different email
        </button>
        <button style={{ background:'none', border:'none', color:'var(--gold-2)', fontSize:13, cursor:'pointer', fontWeight:500 }}>
          Resend link
        </button>
      </div>

      <div style={{ marginTop:24, padding:'10px 12px', background:'var(--gold-tint)', border:'1px solid var(--gold-dim)', borderRadius:8, fontSize:12, color:'var(--ink-3)', lineHeight:1.5 }}>
        <strong style={{ color:'var(--ink-2)', fontWeight:500 }}>Not seeing it?</strong>{' '}
        Magic links can take up to a minute. Check spam, or try Google sign-in.
      </div>
    </AuthCard>
  </AuthBg>
);

// ─── 3. Role select ─────────────────────────────────────
const AuthRoleSelect = ({ width = 1280, height = 800 }) => {
  const [role, setRole] = React.useState('teacher');
  return (
    <AuthBg width={width} height={height}>
      <AuthCard width={520}>
        <div style={{ fontFamily:'var(--mono)', fontSize:11, color:'var(--ink-4)', textTransform:'uppercase', letterSpacing:'.14em', marginBottom:6 }}>One last thing</div>
        <h1 style={{ margin:'0 0 8px', fontFamily:'var(--serif)', fontWeight:400, fontSize:30, letterSpacing:'-0.02em', lineHeight:1.05 }}>
          How will you use <em style={{ fontStyle:'italic', color:'var(--gold-2)' }}>Strummy</em>?
        </h1>
        <p style={{ margin:'0 0 22px', fontSize:13, color:'var(--ink-4)', lineHeight:1.55 }}>
          Pick the role that best matches you. You can switch later, or add more if needed.
        </p>

        {[
          { k:'teacher', title:'I teach guitar', sub:'Run lessons, track students, manage assignments and song library.', icon:'M12 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0z' },
          { k:'student', title:'I take lessons', sub:'Practice, track progress, receive assignments, see your repertoire.', icon:'M3 21h18M5 21v-9l7-5 7 5v9M9 21v-6h6v6' },
          { k:'parent',  title:'I\u2019m a parent or guardian', sub:'See your child\u2019s practice, upcoming lessons, and notes from their teacher.', icon:'M14 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-6 8a7 7 0 0 1 12 0M4 8h.01M4 14h.01M4 20h.01' },
        ].map(opt => {
          const selected = role === opt.k;
          return (
            <div key={opt.k} onClick={()=>setRole(opt.k)} style={{
              display:'flex', alignItems:'flex-start', gap:14,
              padding:'14px 16px', marginBottom:8,
              border: selected ? '1.5px solid var(--gold-2)' : '1px solid var(--rule)',
              background: selected ? 'var(--gold-tint)' : 'var(--paper)',
              borderRadius:10, cursor:'pointer',
              transition:'all .15s',
            }}>
              <div style={{
                width:36, height:36, borderRadius:8, flex:'0 0 36px',
                background: selected ? 'var(--gold-2)' : 'var(--card)',
                border: selected ? 'none' : '1px solid var(--rule)',
                display:'grid', placeItems:'center',
                color: selected ? '#fff' : 'var(--ink-3)',
              }}>
                <Icon d={opt.icon} size={18} stroke={selected?'#fff':'var(--ink-3)'}/>
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontFamily:'var(--serif)', fontSize:16, fontWeight:500, letterSpacing:'-0.01em', marginBottom:2 }}>
                  {opt.title}
                </div>
                <div style={{ fontSize:12, color:'var(--ink-3)', lineHeight:1.5 }}>{opt.sub}</div>
              </div>
              <div style={{
                width:18, height:18, borderRadius:'50%',
                border: selected ? '5px solid var(--gold-2)' : '1.5px solid var(--rule)',
                marginTop:8, background: selected ? 'var(--card)' : 'transparent',
              }}/>
            </div>
          );
        })}

        <button style={{
          marginTop:14, width:'100%', padding:'13px 16px', borderRadius:8, border:'none',
          background:'var(--ink)', color:'var(--paper)', fontSize:14, fontWeight:500, cursor:'pointer',
        }}>
          Continue as {role === 'teacher' ? 'a teacher' : role === 'student' ? 'a student' : 'a parent'}
        </button>
      </AuthCard>
    </AuthBg>
  );
};

// Shared
const authLabel = {
  display:'block', fontFamily:'var(--mono)', fontSize:10, color:'var(--ink-4)',
  textTransform:'uppercase', letterSpacing:'.12em', marginBottom:6,
};
const authInput = {
  width:'100%', padding:'12px 14px', border:'1px solid var(--rule)', borderRadius:8,
  background:'var(--paper)', fontFamily:'var(--sans)', fontSize:14, color:'var(--ink)',
  boxSizing:'border-box',
};
const authBtnSecondary = {
  width:'100%', padding:'11px 14px', borderRadius:8, border:'1px solid var(--rule)',
  background:'var(--card)', color:'var(--ink-2)', fontSize:13, cursor:'pointer',
  display:'inline-flex', alignItems:'center', justifyContent:'center', gap:10,
  fontFamily:'var(--sans)',
};

Object.assign(window, { AuthSignIn, AuthMagicLinkSent, AuthRoleSelect });
