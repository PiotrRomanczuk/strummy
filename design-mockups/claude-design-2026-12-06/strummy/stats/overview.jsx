const FUN=[
{n:468,l:'Piosenki w repertuarze',pct:100},
{n:374,l:'Z linkiem do nagrania',pct:80,miss:94,missL:'bez linku',un:'Link pozwala uruchomić analizę nagrania w song2logic.'},
{n:424,l:'Z analizą nagrania',pct:91,miss:44,missL:'bez analizy',un:'Odblokowuje tempo, tonację, metrum, akordy, sekcje i progresje oraz porównanie ze Strummy.',note:'Więcej analiz niż linków: co najmniej 50 analiz pochodzi z innego nagrania niż link.'},
{n:9,l:'Z transkrypcją nut',pct:2,miss:415,missL:'czeka',un:'Odblokowuje skalę wokalu, gęstość basu i profil aranżacji.',target:360}];
const FunnelA=()=><div className="card" style={{padding:24}}>
<CardHead title="Pokrycie danych" sub="459 z 468 piosenek czegoś brakuje." right={<Lbl>oś: 0–468 piosenek</Lbl>}/>
<div style={{display:'flex',flexDirection:'column'}}>{FUN.map((f,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'190px minmax(0,1fr) 120px',gap:20,alignItems:'center',padding:'14px 0',borderTop:i?'1px solid var(--rule-2)':'none'}}>
<div><div style={{fontWeight:500}}>{f.l}</div>{f.miss&&<div className="mono mut" style={{fontSize:12,marginTop:2}}>{f.miss} {f.missL}</div>}</div>
<div><div style={{position:'relative',height:22,background:'var(--rule-2)',borderRadius:4}}>
<div style={{width:Math.max(f.pct,1)+'%',height:'100%',background:i===0?'var(--ink-5)':'var(--ink)',borderRadius:4}}></div>
{f.target&&<div title="Docelowo ok. 360" style={{position:'absolute',left:0,top:0,bottom:0,width:f.target/468*100+'%',border:'1px dashed var(--ink-4)',borderRadius:4}}><span className="mono" style={{position:'absolute',right:6,top:3,fontSize:11,color:'var(--ink-3)'}}>docelowo ok. 360</span></div>}</div>
{f.un&&<div className="mut" style={{fontSize:12.5,marginTop:6,display:'flex',gap:6}}><Ic n="arrow" s={13} style={{marginTop:2,color:'var(--gold-2)'}}/><span>{f.un}{f.note&&<span style={{display:'block',color:'var(--ink-4)'}}>{f.note}</span>}</span></div>}</div>
<div style={{textAlign:'right'}}><span style={{font:'500 30px var(--serif)',letterSpacing:'-.02em'}}>{f.n}</span><span className="mono mut" style={{marginLeft:8,fontSize:12}}>{f.pct}%</span></div>
</div>)}</div></div>;
const FunnelB=()=><div className="card" style={{padding:24}}>
<CardHead title="Pokrycie danych" sub="459 z 468 piosenek czegoś brakuje."/>
<div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))'}}>{FUN.map((f,i)=><div key={i} style={{padding:'4px 22px',paddingLeft:i?22:0,borderLeft:i?'1px solid var(--rule)':'none',position:'relative'}}>
{i>0&&<span style={{position:'absolute',left:-11,top:30,width:22,height:22,borderRadius:'50%',background:'var(--card)',border:'1px solid var(--rule)',display:'grid',placeItems:'center',color:'var(--gold-2)'}}><Ic n="chevR" s={12}/></span>}
<Lbl>Krok {i+1}</Lbl>
<div style={{font:'500 44px/1.1 var(--serif)',letterSpacing:'-.03em',marginTop:6}}>{f.n}</div>
<div style={{fontWeight:500,marginTop:2}}>{f.l}</div>
<div style={{margin:'12px 0 6px'}}><Bar v={f.pct} h={8} c={i?'var(--ink)':'var(--ink-5)'}/></div>
<div className="mono mut" style={{fontSize:12}}>{f.pct}%{f.miss?` · ${f.miss} ${f.missL}`:''}{f.target?' · docelowo ok. 360':''}</div>
{f.un&&<div className="mut" style={{fontSize:12.5,marginTop:10}}>{f.un}</div>}
{f.note&&<div style={{fontSize:12,marginTop:6,color:'var(--ink-4)'}}>{f.note}</div>}
</div>)}</div></div>;

const GAPS=[
{t:'Brak nagrania',n:94,todo:'Dodaj link do YouTube w edycji piosenki.',rows:[['Jolka, Jolka pamiętasz','Budka Suflera',7],['Dziwny jest ten świat','Czesław Niemen',5],['Kocham wolność','Chłopcy z Placu Broni',5],['Przeżyj to sam','Lombard',4],['Baśka','Wilki',3],['Sen o Warszawie','Czesław Niemen',2]]},
{t:'Jest nagranie, brak analizy',n:13,todo:'Uruchom song2logic dla tych piosenek.',rows:[['Whisky','Dżem',6],['Autobiografia','Perfect',5],['Riptide','Vance Joy',4],['Come As You Are','Nirvana',3],['Wish You Were Here','Pink Floyd',3],['Zegarmistrz światła','Tadeusz Woźniak',1]]},
{t:'Czeka na transkrypcję',n:415,todo:'Kolejka song2logic; przybywa z każdym przebiegiem.',rows:[['Wonderwall','Oasis',9],['Zombie','The Cranberries',7],['Stand By Me','Ben E. King',5],['Hallelujah','Leonard Cohen',4],['Creep','Radiohead',3],['Let It Be','The Beatles',3]]}];
const GapGroup=({g,rows=6})=><div className="card" style={{padding:'20px 20px 14px',minWidth:0}}>
<div style={{display:'flex',alignItems:'baseline',justifyContent:'space-between',gap:10}}><h2 className="h2" style={{fontSize:18}}>{g.t}</h2><span style={{font:'500 26px var(--serif)'}}>{g.n}</span></div>
<div className="mut" style={{margin:'4px 0 12px',fontSize:12.5}}>{g.todo}</div>
<div style={{display:'flex',justifyContent:'space-between'}}><Lbl>Piosenka</Lbl><Lbl>Uczniów</Lbl></div>
{g.rows.slice(0,rows).map(([t,a,s])=><a key={t} href="#" style={{display:'flex',alignItems:'center',gap:10,padding:'9px 0',borderTop:'1px solid var(--rule-2)',color:'inherit',marginTop:t===g.rows[0][0]?6:0}}>
<div style={{flex:1,minWidth:0}}><div style={{fontWeight:500,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{t}</div><div className="mut" style={{fontSize:12}}>{a}</div></div><Students n={s}/><Ic n="chevR" s={13} style={{color:'var(--ink-4)'}}/></a>)}
<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',borderTop:'1px solid var(--rule-2)',paddingTop:10}}><a href="#">Pokaż pozostałe {g.n-Math.min(rows,g.rows.length)}</a><a href="#" style={{display:'inline-flex',gap:5,alignItems:'center',color:'var(--ink-3)'}}><Ic n="download" s={13}/>CSV</a></div></div>;
const METERS=[['4/4',361],['3/4',28],['6/8',24],['12/8',11]];
const Overview=()=><div>
<div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) 300px',gap:20,alignItems:'start'}}>
<FunnelA/>
<div style={{display:'flex',flexDirection:'column',gap:20}}>
<div className="card" style={{padding:20}}><Lbl>Strummy vs nagranie</Lbl><div style={{font:'500 30px var(--serif)',margin:'6px 0 2px'}}>258 <span className="mut" style={{font:'400 14px var(--sans)'}}>z 424 zmierzonych</span></div><div className="mut" style={{fontSize:12.5,marginBottom:10}}>ma co najmniej jedną rozbieżność.</div><a href="#" style={{display:'inline-flex',alignItems:'center',gap:5}}>Zobacz rozbieżności<Ic n="arrow" s={13}/></a></div>
<div className="card" style={{padding:20}}><div style={{display:'flex',justifyContent:'space-between',marginBottom:10}}><Lbl>Metrum z nagrań</Lbl><Lbl>424 piosenki</Lbl></div>
{METERS.map(([m,v])=><div key={m} title={`${m}: ${v} piosenek`} style={{display:'grid',gridTemplateColumns:'38px 1fr 34px',gap:10,alignItems:'center',padding:'5px 0'}}><span className="mono">{m}</span><Bar v={v} max={361}/><span className="mono mut" style={{textAlign:'right',fontSize:12}}>{v}</span></div>)}</div>
</div></div>
<div style={{display:'flex',alignItems:'baseline',justifyContent:'space-between',margin:'32px 0 14px'}}><h2 className="h2">Czego brakuje</h2><span className="mut">W każdej grupie najpierw piosenki grane przez najwięcej uczniów.</span></div>
<div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:20}}>{GAPS.map(g=><GapGroup key={g.t} g={g}/>)}</div>
</div>;
Object.assign(window,{FUN,FunnelA,FunnelB,GAPS,GapGroup,Overview,METERS});
