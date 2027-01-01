const DIFF_ERR=[
{t:'Zombie',a:'The Cranberries',s:7,type:'Tempo',from:'120 BPM',to:'84 BPM',k:'err',v:'Inne tempo (−30%)'},
{t:'Hallelujah',a:'Leonard Cohen',s:4,type:'Długość',from:'4:39',to:'6:53',k:'err',v:'Niezgodna (+2:14)'},
{t:'Hallelujah',a:'Leonard Cohen',s:4,type:'Akordy',k:'rev',v:'5 z 6 akordów słychać (83%)',chS:['C','Am','F','G','E7','Dm'],chN:['C','Am','F','G','E'],dg:['I','vi','IV','V','III']},
{t:'Let It Be',a:'The Beatles',s:3,type:'Tonacja',from:<Key k="G"/>,to:<Key k="C"/>,k:'err',v:'Inna tonacja'},
{t:'Sweet Home Alabama',a:'Lynyrd Skynyrd',s:3,type:'Akordy',k:'err',v:'2 z 5 akordów słychać (40%)',chS:['D','C','G','Am','Em'],chN:['D','C','G','F'],dg:['I','bVII','IV','bIII']},
{t:'Stand By Me',a:'Ben E. King',s:5,type:'Kapodaster',from:'brak',to:'sugerowany 2 (G Em C D)',k:'rev',v:'Do sprawdzenia'}];
const DIFF_EXP=[
{t:'Wonderwall',a:'Oasis',s:9,type:'Tempo',from:'87 BPM',to:'174 BPM',why:'Podwójne tempo',v:'Ten sam puls liczony dwa razy szybciej'},
{t:'Little Wing',a:'Jimi Hendrix',s:6,type:'Akordy',why:'Strój −1 półton',v:<span>0% <Ic n="arrow" s={11}/> 86% po przesunięciu o −1 półton</span>,chS:['Em','G','Am','Bm','Bb','C','D'],chN:['F#','Ebm','Abm','C#','Bbm','B','E'],dgText:'i III iv v VI VII w obu wersjach'},
{t:'Feel Good Inc',a:'Gorillaz',s:4,type:'Akordy',why:'Strój −1 półton',v:<span>0% <Ic n="arrow" s={11}/> 100% po przesunięciu o −1 półton</span>,chS:['Em','Am','B7'],chN:['Ebm','Abm','Bb7'],dg:['i','iv','V']},
{t:'Creep',a:'Radiohead',s:3,type:'Tonacja',from:<Key k="Em"/>,to:<Key k="G"/>,why:'Tonacja równoległa',v:'Te same dźwięki, inna tonika'},
{t:'Wish You Were Here',a:'Pink Floyd',s:3,type:'Tonacja',from:<Key k="G"/>,to:<Key k="Em"/>,why:'Niska pewność (0,41)',v:'Analiza niepewna tonacji'},
{t:'Hey Joe',a:'Jimi Hendrix',s:5,type:'Tonacja',from:<span><Key k="C"/>, kapo 4</span>,to:<Key k="E"/>,why:'Kapodaster 4',v:'Zgodna po uwzględnieniu kapodastra'}];
const DiffVals=({r})=>r.chS?<div style={{display:'grid',gridTemplateColumns:'64px 1fr',rowGap:5,alignItems:'center'}}>
<Lbl>Strummy</Lbl><Chs cs={r.chS}/><Lbl>Nagranie</Lbl><Chs cs={r.chN}/><Lbl>Stopnie</Lbl><span>{r.dg?<Degs d={r.dg}/>:<span className="mono" style={{fontSize:12.5}}>{r.dgText}</span>}</span></div>
:<div className="mono" style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}><span>{r.from}</span><Ic n="arrow" s={13} style={{color:'var(--ink-4)'}}/><span style={{fontWeight:500}}>{r.to}</span></div>;
const DCOLS='minmax(0,220px) 86px minmax(0,1fr) minmax(0,250px) 130px';
const DiffRow=({r,muted})=><div style={{display:'grid',gridTemplateColumns:DCOLS,gap:16,alignItems:'center',padding:'13px 20px',borderTop:'1px solid var(--rule-2)',color:muted?'var(--ink-3)':'inherit'}}>
<div style={{minWidth:0}}><div style={{fontWeight:500,color:muted?'var(--ink-2)':'var(--ink)'}}>{r.t}</div><div style={{fontSize:12,display:'flex',gap:8}} className="mut"><span>{r.a}</span><Students n={r.s}/></div></div>
<Lbl>{r.type}</Lbl><DiffVals r={r}/>
<div>{muted?<><span className="tag"><Ic n="exp" s={12}/>{r.why}</span><div style={{fontSize:12,marginTop:4}}>{r.v}</div></>:<St k={r.k}>{r.v}</St>}</div>
<a href="#" style={{display:'inline-flex',alignItems:'center',gap:5,justifySelf:'end',color:muted?'var(--ink-3)':undefined}}><Ic n="edit" s={13}/>Edytuj piosenkę</a></div>;
const DiffHead=()=><div style={{display:'grid',gridTemplateColumns:DCOLS,gap:16,padding:'0 20px 10px'}}>{['Piosenka','Pole','Strummy → nagranie','Werdykt',''].map(h=><Lbl key={h}>{h}</Lbl>)}</div>;
const DTYPES=[['Wszystkie',258],['Tempo',71],['Tonacja',96],['Długość',48],['Akordy',59],['Kapodaster',112]];
const Diff=()=><div>
<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:16,marginBottom:18}}>
<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{DTYPES.map(([l,c],i)=><span key={l} className={'pill'+(i?'':' on')}>{l}<span className="c">{c}</span></span>)}</div>
<span className="btn"><Ic n="sort"/>Używane w lekcjach najpierw<Ic n="chevD" s={12}/></span></div>
<div className="card" style={{padding:'20px 0 0',marginBottom:20}}>
<div style={{padding:'0 20px'}}><CardHead title="Do poprawienia" sub="Wartość w Strummy nie zgadza się z nagraniem i nie ma na to wytłumaczenia." right={<span style={{font:'500 26px var(--serif)'}}>141 <span className="mut" style={{font:'400 13px var(--sans)'}}>piosenek</span></span>}/></div>
<DiffHead/>{DIFF_ERR.map((r,i)=><DiffRow key={i} r={r}/>)}
<div style={{padding:'12px 20px',borderTop:'1px solid var(--rule-2)'}}><a href="#">Pokaż pozostałe 135</a></div></div>
<div style={{border:'1px solid var(--rule)',borderRadius:10,background:'var(--paper)',padding:'20px 0 0'}}>
<div style={{padding:'0 20px'}}><CardHead title="Z wytłumaczeniem" sub="Różnica wynika ze stroju, kapodastra, tonacji równoległej, liczenia tempa albo niskiej pewności analizy. Zwykle nic nie trzeba zmieniać." right={<span className="mut" style={{font:'500 26px var(--serif)'}}>117 <span style={{font:'400 13px var(--sans)'}}>piosenek</span></span>}/>
<div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:16}}>{[['Strój −1 półton',9],['Inne przesunięcie',23],['Kapodaster',31],['Tonacja równoległa',22],['Połowa / podwójne tempo',19],['Niska pewność tonacji',13]].map(([l,c])=><span key={l} className="tag">{l}<span className="mono">{c}</span></span>)}</div></div>
<DiffHead/>{DIFF_EXP.map((r,i)=><DiffRow key={i} r={r} muted/>)}
<div style={{padding:'12px 20px',borderTop:'1px solid var(--rule-2)'}}><a href="#" style={{color:'var(--ink-3)'}}>Pokaż pozostałe 111</a></div></div>
</div>;
Object.assign(window,{DIFF_ERR,DIFF_EXP,DiffVals,DiffRow,Diff,DTYPES});
