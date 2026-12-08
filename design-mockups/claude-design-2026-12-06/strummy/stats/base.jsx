// Statystyki repertuaru: wspólne prymitywy
const IC={
ok:'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-5"/>',err:'<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
rev:'<path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5M12 17.5v.5"/>',exp:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
link:'<path d="M9 15l6-6"/><path d="M8 12l-2 2a3 3 0 0 0 4 4l2-2M16 12l2-2a3 3 0 0 0-4-4l-2 2"/>',wave:'<path d="M3 12h4l2-7 4 14 2-7h6"/>',
notes:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',chevR:'<path d="M9 6l6 6-6 6"/>',chevD:'<path d="M6 9l6 6 6-6"/>',
search:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>',download:'<path d="M12 3v12M7 11l5 4 5-4"/><path d="M4 20h16"/>',edit:'<path d="M4 20h4L18 10l-4-4L4 16Z"/><path d="M13 5l4 4"/>',
arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',users:'<circle cx="9" cy="7" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 3.5a3.5 3.5 0 0 1 0 7M22 21a7 7 0 0 0-5-6.7"/>',
x:'<path d="M6 6l12 12M18 6L6 18"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',home:'<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/>',
book:'<path d="M4 5h13a3 3 0 0 1 3 3v12H7a3 3 0 0 1-3-3z"/>',cal:'<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9h18M8 2.5v4M16 2.5v4"/>',
chart:'<path d="M3 3v18h18M7 14l3-3 4 4 6-6"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',task:'<path d="M9 11l3 3 7-7M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
bell:'<path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 20a2 2 0 0 0 4 0"/>',check:'<path d="M4 12l5 5L20 6"/>',grid:'<path d="M3 6h18M3 10h18M3 14h18M3 18h18M7 3v18M13 3v18M19 3v18"/>',
copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',sort:'<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>'};
const Ic=({n,s=14,w=1.8,style})=><svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,...style}} dangerouslySetInnerHTML={{__html:IC[n]||''}}></svg>;

// nazwy dźwięków: angielskie (B, Bb) / polskie (H, B)
const NS={pl:false,subs:new Set()};
function useNaming(){const [,f]=React.useState(0);React.useEffect(()=>{const s=()=>f(x=>x+1);NS.subs.add(s);return()=>{NS.subs.delete(s)}},[]);return NS.pl}
const setNaming=v=>{NS.pl=v;NS.subs.forEach(s=>s())};
const nn=(s,pl)=>pl?String(s).replace(/Bb|B/g,m=>m==='Bb'?'B':'H'):String(s);
const N=({children})=>nn(children,useNaming());
const Ch=({c,g})=><span className={'ch'+(g?' g':'')}><N>{c}</N></span>;
const Chs=({cs,degs,g})=><span style={{display:'inline-flex',gap:4,flexWrap:'wrap'}}>{cs.map((c,i)=><span key={i} style={{display:'inline-flex',flexDirection:'column',gap:2}}><Ch c={c} g={g}/>{degs&&<span className="deg">{degs[i]}</span>}</span>)}</span>;
const Degs=({d})=><span className="mono" style={{fontSize:12.5,letterSpacing:'.02em'}}>{d.join(' – ')}</span>;
const Key=({k})=>{const pl=useNaming();if(!k)return '—';const m=/^([A-G][#b]?)(m?)$/.exec(k);return <span className="mono">{nn(m[1],pl)} {m[2]?'moll':'dur'}</span>};
const NOTES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const midi=n=>NOTES[n%12]+(Math.floor(n/12)-1);
const ST={ok:'ok',err:'err',rev:'rev',exp:'exp'};
const St=({k,children})=><span className={'st '+k}><Ic n={k} s={14}/>{children}</span>;
const Lbl=({children,style})=><div className="lbl" style={style}>{children}</div>;
const Seg=({opts,v,on})=><span className="seg">{opts.map(([id,l])=><button key={id} className={v===id?'on':''} onClick={()=>on&&on(id)}>{l}</button>)}</span>;
const Frame=({label,sub,children})=><div><div className="fr-l">{label}</div>{sub?<div className="fr-s">{sub}</div>:<div style={{height:8}}></div>}{children}</div>;
const Cover=({v})=><span style={{display:'inline-flex',gap:5}}>{[['link','Link do nagrania'],['wave','Analiza'],['notes','Transkrypcja']].map(([n,t],i)=><span key={n} title={t+(v[i]?': jest':': brak')} style={{color:v[i]?'var(--ink-2)':'var(--ink-5)'}}><Ic n={n} s={14}/></span>)}</span>;

const VIEWS=[['przeglad','Przegląd'],['diff','Strummy vs nagranie',258],['songs','Piosenki',468],['context','Na tle repertuaru'],['prog','Progresje'],['arr','Profil aranżacji',9]];
const NAV=[['Nauczanie',[['home','Pulpit'],['book','Lekcje'],['notes','Piosenki'],['task','Zadania']]],['Uczniowie',[['users','Uczniowie']]],['Analityka',[['chart','Statystyki repertuaru',1],['list','Statystyki lekcji']]],['Narzędzia',[['cal','Kalendarz'],['grid','Gryf']]]];
const Sidebar=({theme})=><aside style={{width:232,flex:'0 0 232px',background:'var(--paper)',borderRight:'1px solid var(--rule)',padding:'16px 12px',display:'flex',flexDirection:'column',gap:4}}>
<div style={{display:'flex',alignItems:'center',gap:10,padding:'6px 8px 12px'}}><img src={`assets/strummy-mark-${theme==='dark'?'dark':'light'}.svg`} alt="" width="26" height="26"/><div style={{lineHeight:1.1}}><div style={{fontFamily:'var(--serif)',fontWeight:600,fontSize:17}}>Strummy</div><div className="lbl" style={{fontSize:10}}>Admin</div></div></div>
{NAV.map(([g,items])=><div key={g} style={{marginTop:8}}><Lbl style={{padding:'8px 10px 4px',fontSize:10}}>{g}</Lbl>{items.map(([ic,l,on])=><div key={l} style={{display:'flex',alignItems:'center',gap:10,padding:'7px 10px',borderRadius:8,position:'relative',color:on?'var(--ink)':'var(--ink-3)',background:on?'var(--rule-2)':'none',fontWeight:on?500:400}}>{on&&<span style={{position:'absolute',left:-12,top:8,bottom:8,width:3,background:'var(--gold)',borderRadius:'0 3px 3px 0'}}></span>}<Ic n={ic} s={15} w={1.6}/><span>{l}</span></div>)}</div>)}
</aside>;
const TopBar=()=><div style={{height:56,flex:'0 0 56px',borderBottom:'1px solid var(--rule)',background:'var(--paper)',display:'flex',alignItems:'center',gap:12,padding:'0 20px'}}>
<div style={{flex:1,maxWidth:420,display:'flex',alignItems:'center',gap:8,padding:'7px 12px',background:'var(--rule-2)',borderRadius:999,color:'var(--ink-4)'}}><Ic n="search"/><span>Szukaj uczniów, piosenek, lekcji…</span><span className="mono" style={{marginLeft:'auto',fontSize:11,padding:'1px 6px',border:'1px solid var(--rule)',borderRadius:4}}>⌘K</span></div>
<div style={{flex:1}}></div><span className="btn" style={{padding:'7px 10px'}}><Ic n="bell"/></span>
<div style={{width:30,height:30,borderRadius:'50%',background:'var(--ink-2)',color:'var(--paper)',display:'grid',placeItems:'center',fontSize:12,fontWeight:500}}>A</div></div>;
const NamingSeg=()=>{const pl=useNaming();return <Seg opts={[['en','B / Bb'],['pl','H / B']]} v={pl?'pl':'en'} on={v=>setNaming(v==='pl')}/>};
const ViewPills=({view})=><div className="hscroll" style={{display:'flex',gap:8,flexWrap:'nowrap',overflowX:'auto'}}>{VIEWS.map(([id,l,c])=><span key={id} className={'pill'+(id===view?' on':'')}>{l}{c!=null&&<span className="c">{c}</span>}</span>)}</div>;
const PageHead=({view})=><div style={{marginBottom:24}}>
<div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',marginBottom:18}}>
<div><Lbl style={{marginBottom:6}}>Analityka · stan na 16.11.2026</Lbl><h1 className="h1">Statystyki repertuaru</h1></div>
<div style={{display:'flex',alignItems:'center',gap:10}}><span className="lbl">Nazwy dźwięków</span><NamingSeg/><span className="btn"><Ic n="download"/>Eksport CSV</span></div></div>
<ViewPills view={view}/></div>;
const Shell=({view,theme,children})=><div className={'scr '+(theme==='dark'?'theme-dark':'theme-light')} style={{width:1440,display:'flex'}}><Sidebar theme={theme}/><div style={{flex:1,minWidth:0,display:'flex',flexDirection:'column'}}><TopBar/><div style={{padding:'28px 32px 40px'}}><PageHead view={view}/>{children}</div></div></div>;
const CardHead=({title,right,sub})=><div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:16,marginBottom:18}}><div><h2 className="h2">{title}</h2>{sub&&<div className="mut" style={{marginTop:4}}>{sub}</div>}</div><div style={{flexShrink:0,whiteSpace:'nowrap'}}>{right}</div></div>;
const Bar=({v,max=100,h=6,c='var(--ink-5)'})=><div style={{height:h,background:'var(--rule-2)',borderRadius:h}}><div style={{width:Math.max(v/max*100,v?1:0)+'%',height:'100%',background:c,borderRadius:h}}></div></div>;
const Students=({n})=><span className="mono mut" style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:12}} title="Uczniów grających tę piosenkę"><Ic n="users" s={12}/>{n}</span>;

// Histogram z wyróżnieniem: etykieta w osobnym pasie nad słupkami
const HiLabel=({left,text})=><div style={{height:30,position:'relative'}}><div style={{position:'absolute',left:`clamp(70px,${left}%,calc(100% - 70px))`,transform:'translateX(-50%)',top:0,font:'500 12px var(--sans)',whiteSpace:'nowrap'}}>{text}</div><div style={{position:'absolute',left:left+'%',top:19,height:11,borderLeft:'1px solid var(--ink)'}}></div></div>;
const Hist=({bins,hi,hiText,h=120,every=1,unit=''})=>{const max=Math.max(...bins.map(b=>b.v));return <div>
<HiLabel left={(hi+.5)/bins.length*100} text={hiText}/>
<div style={{display:'flex',alignItems:'flex-end',gap:3,height:h,borderBottom:'1px solid var(--rule)'}}>{bins.map((b,i)=><div key={i} title={`${b.l}${unit}: ${b.v} piosenek`} style={{flex:1,height:Math.max(b.v/max*100,1.5)+'%',background:i===hi?'var(--ink)':'var(--ink-5)',borderRadius:'2px 2px 0 0'}}></div>)}</div>
<div style={{display:'flex',gap:3,marginTop:5}}>{bins.map((b,i)=><div key={i} className="mono" style={{flex:1,textAlign:'center',fontSize:10,color:i===hi?'var(--ink)':'var(--ink-4)',fontWeight:i===hi?500:400,whiteSpace:'nowrap'}}>{i%every===0||i===hi?b.l:''}</div>)}</div></div>};
// Mało danych: każda piosenka to punkt na osi
const Dots=({vals,hi,min,max,ticks,fmt=v=>v,hiText,names})=>{const seen={};const pos=v=>(v-min)/(max-min)*100;return <div>
<HiLabel left={pos(vals[hi])} text={hiText}/>
<div style={{position:'relative',height:54,borderBottom:'1px solid var(--rule)'}}>{vals.map((v,i)=>{const k=seen[v]=(seen[v]||0)+1;return <div key={i} title={`${names?names[i]+': ':''}${fmt(v)}`} style={{position:'absolute',left:pos(v)+'%',bottom:4+(k-1)*14,width:11,height:11,marginLeft:-5.5,borderRadius:'50%',background:i===hi?'var(--ink)':'var(--card)',border:'1.5px solid '+(i===hi?'var(--ink)':'var(--ink-4)')}}></div>})}</div>
<div style={{position:'relative',height:18,marginTop:5}}>{ticks.map(t=><span key={t} className="mono" style={{position:'absolute',left:pos(t)+'%',transform:'translateX(-50%)',fontSize:10,color:'var(--ink-4)'}}>{fmt(t)}</span>)}</div></div>};

Object.assign(window,{Ic,useNaming,setNaming,nn,N,Ch,Chs,Degs,Key,midi,NOTES,St,Lbl,Seg,Frame,Cover,VIEWS,ViewPills,NamingSeg,Shell,CardHead,Bar,Students,Hist,Dots,HiLabel});
