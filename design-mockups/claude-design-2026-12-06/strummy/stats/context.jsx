const TEMPO=[['50',8],['60',21],['70',38],['80',52],['90',61],['100',57],['110',49],['120',55],['130',34],['140',22],['150',13],['160',8],['170+',6]].map(([l,v])=>({l,v}));
const KEYS=[[44,7],[5,4],[46,12],[8,6],[31,31],[24,6],[5,7],[58,13],[6,2],[34,33],[10,3],[9,20]];
const TR_NAMES=['Stand By Me (live)','Hey Joe','Knockin\' on Heaven\'s Door','Dziwny jest ten świat','Little Wing','Let It Be','Feel Good Inc','Zombie (akust.)','Creep (akust.)'];
const TR={
hi:{vals:[64,66,67,69,69,71,72,74,76],sel:3,min:62,max:78,ticks:[64,67,71,74,77],big:['D4','E4','F4','G4','A4','B4','C5','D5','E5','F5','G5'].map((l,i)=>({l,v:[6,14,22,41,58,63,55,44,31,17,9][i]})),bigHi:4,s9:'Wyżej niż 3 z 9 piosenek',s360:'Wyżej niż 27% z 360 piosenek',val:'A4'},
lo:{vals:[45,47,48,50,52,52,53,55,57],sel:4,min:43,max:59,ticks:[45,48,52,55,57],big:['G2','A2','B2','C3','D3','E3','F3','G3','A3','B3'].map((l,i)=>({l,v:[5,13,29,47,66,71,58,39,22,10][i]})),bigHi:5,s9:'Niżej niż 4 z 9 piosenek',s360:'Niżej niż 36% z 360 piosenek',val:'E3'},
bass:{vals:[1.8,2.1,2.4,3,3.6,3.9,4.2,5.5,7.8],sel:7,min:1,max:8.5,ticks:[2,4,6,8],big:['0–1','1–2','2–3','3–4','4–5','5–6','6–7','7–8','8+'].map((l,i)=>({l,v:[12,48,81,86,62,37,19,10,5][i]})),bigHi:5,s9:'Gęstszy bas niż w 7 z 9 piosenek',s360:'Gęstszy bas niż w 85% z 360 piosenek',val:'5,5'}};
const ChartCard=({title,n,value,sentence,table,children,warn})=>{const [tab,setTab]=React.useState('c');return <div className="card" style={{padding:20,minWidth:0}}>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12}}><div><h2 className="h2">{title}</h2><Lbl style={{marginTop:5,color:warn?'var(--gold-2)':undefined}}>{n}</Lbl></div><Seg opts={[['c','Wykres'],['t','Tabela']]} v={tab} on={setTab}/></div>
<div style={{display:'flex',alignItems:'baseline',gap:10,margin:'14px 0 10px'}}><span className="mono" style={{fontSize:22,fontWeight:500}}>{value}</span><span>{sentence}</span></div>
{tab==='c'?children:<div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:'0 20px'}}>{table.map(([l,v,on])=><div key={l} className="mono" style={{display:'flex',justifyContent:'space-between',padding:'5px 0',borderTop:'1px solid var(--rule-2)',fontSize:12,fontWeight:on?600:400}}><span>{l}</span><span>{v}</span></div>)}</div>}</div>};
const KeyChart=({sel=3})=>{const pl=useNaming();const max=71;return <div>
<HiLabel left={(sel+.5)/12*100} text={`Little Wing · ${nn('Eb',pl)} moll`}/>
<div style={{display:'flex',alignItems:'flex-end',gap:6,height:120,borderBottom:'1px solid var(--rule)'}}>{KEYS.map(([d,m],i)=><div key={i} style={{flex:1,display:'flex',flexDirection:'column',justifyContent:'flex-end',height:'100%',gap:1}}>
<div title={`${nn(NOTES[i],pl)} moll: ${m} piosenek`} style={{height:m/max*100+'%',background:i===sel?'var(--ink)':'var(--card)',border:'1px solid '+(i===sel?'var(--ink)':'var(--ink-5)'),borderRadius:'2px 2px 0 0'}}></div>
<div title={`${nn(NOTES[i],pl)} dur: ${d} piosenek`} style={{height:d/max*100+'%',background:'var(--ink-5)'}}></div></div>)}</div>
<div style={{display:'flex',gap:6,marginTop:5}}>{NOTES.map((n,i)=><div key={n} className="mono" style={{flex:1,textAlign:'center',fontSize:10,color:i===sel?'var(--ink)':'var(--ink-4)',fontWeight:i===sel?500:400}}>{nn(n,pl)}</div>)}</div>
<div style={{display:'flex',gap:14,marginTop:10,fontSize:12}} className="mut"><span style={{display:'inline-flex',gap:5,alignItems:'center'}}><i style={{width:10,height:10,background:'var(--ink-5)'}}></i>dur</span><span style={{display:'inline-flex',gap:5,alignItems:'center'}}><i style={{width:10,height:10,border:'1px solid var(--ink-5)'}}></i>moll</span></div></div>};
const TrChart=({d,big,fmt,unit})=>big?<Hist bins={d.big} hi={d.bigHi} hiText={`Little Wing · ${d.val}${unit||''}`} h={84}/>:<Dots vals={d.vals} hi={d.sel} min={d.min} max={d.max} ticks={d.ticks} fmt={fmt} names={TR_NAMES} hiText={`Little Wing · ${d.val}${unit||''}`}/>;
const Context=()=>{const [big,setBig]=React.useState(false);const pl=useNaming();const nm=v=>nn(midi(v),pl);const n=big?'360 piosenek z transkrypcją (podgląd docelowy)':'Tylko 9 piosenek z transkrypcją';
const tt=(d,f)=>big?d.big.map((b,i)=>[b.l,b.v,i===d.bigHi]):d.vals.map((v,i)=>[TR_NAMES[i].slice(0,14),f(v),i===d.sel]);
return <div>
<div style={{display:'flex',alignItems:'center',gap:14,marginBottom:20}}>
<div className="inp" style={{width:380,color:'var(--ink)'}}><Ic n="search" style={{color:'var(--ink-4)'}}/><span style={{fontWeight:500}}>Little Wing</span><span className="mut">Jimi Hendrix</span><span style={{flex:1}}></span><Ic n="x" s={13} style={{color:'var(--ink-4)'}}/></div>
<Cover v={[1,1,1]}/><span className="mut">Rock · Trudny</span><Students n={6}/>
<span style={{flex:1}}></span><span className="lbl">Transkrypcje</span><Seg opts={[[0,'9 dziś'],[1,'360 docelowo']]} v={big?1:0} on={v=>setBig(!!v)}/></div>
<div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:20}}>
<ChartCard title="Tempo" n="424 piosenki z analizą" value="71 BPM" sentence="Szybsza niż 8% repertuaru." table={TEMPO.map((b,i)=>[b.l,b.v,i===2])}><Hist bins={TEMPO} hi={2} hiText="Little Wing · 71 BPM" unit=" BPM"/></ChartCard>
<ChartCard title="Tonacja" n="424 piosenki z analizą" value={<Key k="Ebm"/>} sentence="Ta sama tonacja co 5 innych piosenek." table={KEYS.flatMap(([d,m],i)=>[[nn(NOTES[i],pl)+' dur',d],[nn(NOTES[i],pl)+' moll',m,i===3]])}><KeyChart/></ChartCard>
<ChartCard title="Najwyższy dźwięk wokalu" n={n} warn={!big} value={nn('A4',pl)} sentence={(big?TR.hi.s360:TR.hi.s9)+'.'} table={tt(TR.hi,nm)}><TrChart d={TR.hi} big={big} fmt={nm}/></ChartCard>
<ChartCard title="Najniższy dźwięk wokalu" n={n} warn={!big} value={nn('E3',pl)} sentence={(big?TR.lo.s360:TR.lo.s9)+'.'} table={tt(TR.lo,nm)}><TrChart d={TR.lo} big={big} fmt={nm}/></ChartCard>
<ChartCard title="Nut basu na takt" n={n} warn={!big} value="5,5" sentence={(big?TR.bass.s360:TR.bass.s9)+'.'} table={tt(TR.bass,v=>String(v).replace('.',','))}><TrChart d={TR.bass} big={big} fmt={v=>String(v).replace('.',',')}/></ChartCard>
<div className="card" style={{padding:20,background:'var(--paper)'}}><Lbl>Jak czytać opisy</Lbl>
<div className="mut" style={{marginTop:10,display:'flex',flexDirection:'column',gap:8}}>
<div><b style={{color:'var(--ink)',fontWeight:500}}>Wartości liczbowe:</b> „szybsza niż 45% repertuaru”. Na krańcach „najszybsza w repertuarze” albo „najwolniejsza w repertuarze”.</div>
<div><b style={{color:'var(--ink)',fontWeight:500}}>Tonacja:</b> bez porównania „więcej / mniej”, tylko liczba piosenek w tej samej tonacji.</div>
<div><b style={{color:'var(--ink)',fontWeight:500}}>Mniej niż 30 piosenek:</b> każda piosenka to punkt, opis w liczbach („3 z 9”), bez procentów.</div></div></div>
</div></div>};
Object.assign(window,{TEMPO,KEYS,TR,TR_NAMES,ChartCard,KeyChart,TrChart,Context});
