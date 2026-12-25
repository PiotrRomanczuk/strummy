// m: znacznik zgodności pola: ok / err / rev / exp / null (brak pomiaru)
const SONGS=[
{t:'Wonderwall',a:'Oasis',cat:'Rock',lv:'Łatwy',s:9,cov:[1,1,0],tempo:[87,174,'exp'],key:['Em','F#m','exp'],capo:[2,2,'ok'],len:['4:18','4:19','ok'],ch:[100,'ok'],sel:0},
{t:'Knockin\' on Heaven\'s Door',a:'Bob Dylan',cat:'Folk',lv:'Łatwy',s:8,cov:[1,1,1],tempo:[69,69,'ok'],key:['G','G','ok'],capo:[0,0,'ok'],len:['2:30','2:31','ok'],ch:[100,'ok'],sel:1},
{t:'Zombie',a:'The Cranberries',cat:'Rock',lv:'Łatwy',s:7,cov:[1,1,0],tempo:[120,84,'err'],key:['Em','Em','ok'],capo:[0,0,'ok'],len:['5:06','5:07','ok'],ch:[100,'ok']},
{t:'Little Wing',a:'Jimi Hendrix',cat:'Rock',lv:'Trudny',s:6,cov:[1,1,1],tempo:[71,71,'ok'],key:['Em','Ebm','exp'],capo:[0,0,'ok'],len:['2:25','2:26','ok'],ch:[0,'exp'],sel:1,open:1},
{t:'Whisky',a:'Dżem',cat:'Blues',lv:'Średni',s:6,cov:[1,0,0],tempo:[96],key:['G'],capo:[0],len:['5:12'],ch:[]},
{t:'Hey Joe',a:'Jimi Hendrix',cat:'Blues',lv:'Średni',s:5,cov:[1,1,1],tempo:[84,84,'ok'],key:['C','E','exp'],capo:[4,4,'ok'],len:['3:30','3:30','ok'],ch:[100,'ok']},
{t:'Stand By Me',a:'Ben E. King',cat:'Pop',lv:'Łatwy',s:5,cov:[1,1,0],tempo:[118,118,'ok'],key:['A','A','ok'],capo:[0,2,'rev'],len:['2:58','2:59','ok'],ch:[100,'ok']},
{t:'Feel Good Inc',a:'Gorillaz',cat:'Pop',lv:'Średni',s:4,cov:[1,1,1],tempo:[139,139,'ok'],key:['Em','Ebm','exp'],capo:[0,0,'ok'],len:['3:41','3:42','ok'],ch:[0,'exp'],sel:1},
{t:'Hallelujah',a:'Leonard Cohen',cat:'Folk',lv:'Średni',s:4,cov:[1,1,0],tempo:[56,56,'ok'],key:['C','C','ok'],capo:[0,0,'ok'],len:['4:39','6:53','err'],ch:[83,'rev']},
{t:'Creep',a:'Radiohead',cat:'Rock',lv:'Łatwy',s:3,cov:[1,1,0],tempo:[92,92,'ok'],key:['Em','G','exp'],capo:[0,0,'ok'],len:['3:56','3:58','ok'],ch:[100,'ok']},
{t:'Dziwny jest ten świat',a:'Czesław Niemen',cat:'Blues',lv:'Trudny',s:5,cov:[0,1,0],tempo:[60,62,'ok'],key:['Am','Am','ok'],capo:[0,0,'ok'],len:['3:34','3:36','ok'],ch:[86,'ok']},
{t:'Jolka, Jolka pamiętasz',a:'Budka Suflera',cat:'Pop',lv:'Średni',s:7,cov:[0,0,0],tempo:[104],key:['Am'],capo:[0],len:['6:10'],ch:[]}];
const MK={ok:['ok','var(--success)','Zgodne'],err:['err','var(--danger)','Błąd'],rev:['rev','var(--gold-2)','Do sprawdzenia'],exp:['exp','var(--ink-4)','Z wytłumaczeniem']};
const Mark=({m,s=13})=>m?<span title={MK[m][2]} style={{color:MK[m][1],display:'inline-flex'}}><Ic n={MK[m][0]} s={s}/></span>:<span style={{color:'var(--ink-5)'}}>–</span>;
const Legend=()=><div style={{display:'flex',gap:16,fontSize:12}} className="mut">{Object.values(MK).map(([ic,c,l])=><span key={l} style={{display:'inline-flex',gap:5,alignItems:'center'}}><span style={{color:c,display:'inline-flex'}}><Ic n={ic} s={13}/></span>{l}</span>)}</div>;
const Box=({on})=><span style={{width:16,height:16,borderRadius:4,border:'1.5px solid '+(on?'var(--ink)':'var(--ink-5)'),background:on?'var(--ink)':'var(--card)',color:'var(--paper)',display:'grid',placeItems:'center'}}>{on&&<Ic n="check" s={11} w={3}/>}</span>;
const Filters=()=><div style={{display:'flex',alignItems:'center',gap:10,marginBottom:16,flexWrap:'wrap'}}>
<div className="inp" style={{width:240}}><Ic n="search"/>Szukaj tytułu lub wykonawcy</div>
{['Wszystkie','Rock','Pop','Blues','Folk'].map((c,i)=><span key={c} className={'pill'+(i?'':' on')}>{c}</span>)}
<span className="btn">Poziom: wszystkie<Ic n="chevD" s={12}/></span><span className="btn"><Box/>Tylko z rozbieżnościami</span>
<span style={{flex:1}}></span><Legend/></div>;
const capo=v=>v==null?'–':v===0?'–':v;
const AC='28px minmax(0,1fr) 50px 56px 58px 46px 60px 66px 80px 40px 52px 46px 62px 68px 48px';
const TH=({children,r,sort})=><div className="lbl" style={{whiteSpace:'nowrap',overflow:'hidden',textAlign:r?'right':'left',display:'flex',justifyContent:r?'flex-end':'flex-start',gap:3,alignItems:'center'}}>{children}{sort&&<Ic n="chevD" s={10}/>}</div>;
const Pair=({v,fmt=x=>x})=><><div className="mono" style={{textAlign:'right'}}>{fmt(v[0])}</div><div className="mono" style={{display:'flex',gap:5,alignItems:'center',justifyContent:'flex-end',fontWeight:v[2]&&v[2]!=='ok'?500:400}}>{v.length>1?<>{v[2]!=='ok'&&<Mark m={v[2]} s={12}/>}{fmt(v[1])}</>:<span style={{color:'var(--ink-5)'}}>–</span>}</div></>;
const TableA=()=>{const row={display:'grid',gridTemplateColumns:AC,columnGap:12,alignItems:'center',padding:'0 16px'};const grp={borderBottom:'1px solid var(--rule)',paddingBottom:5,textAlign:'center'};
return <div className="card" style={{padding:'14px 0 0'}}>
<div style={{...row,marginBottom:6}}><div style={{gridColumn:'span 5'}}></div>{['Tempo','Tonacja','Kapodaster','Długość'].map(g=><Lbl key={g} style={{...grp,gridColumn:'span 2',color:'var(--ink-3)'}}>{g}</Lbl>)}<div style={{gridColumn:'span 2'}}></div></div>
<div style={{...row,paddingBottom:9}}><div></div><TH>Piosenka</TH><TH>Kat.</TH><TH>Poziom</TH><TH>Dane</TH>{[0,1,2,3].map(i=><React.Fragment key={i}><TH r>Str.</TH><TH r>{i===2?'Sug.':'Nagr.'}</TH></React.Fragment>)}<TH r>Akordy</TH><TH r sort>Ucz.</TH></div>
{SONGS.map(s=><div key={s.t} style={{...row,minHeight:46,borderTop:'1px solid var(--rule-2)',background:s.sel?'var(--paper)':'none'}}>
<Box on={s.sel}/><div style={{minWidth:0}}><div style={{fontWeight:500,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{s.t}</div><div className="mut" style={{fontSize:12}}>{s.a}</div></div>
<span className="mut">{s.cat}</span><span className="mut">{s.lv}</span><Cover v={s.cov}/>
<Pair v={s.tempo}/><Pair v={s.key} fmt={k=><N>{k}</N>}/><Pair v={s.capo} fmt={capo}/><Pair v={s.len}/>
<div className="mono" style={{display:'flex',gap:5,justifyContent:'flex-end',alignItems:'center'}}>{s.ch.length?<>{s.ch[1]!=='ok'&&<Mark m={s.ch[1]} s={12}/>}{s.ch[0]}%</>:<span style={{color:'var(--ink-5)'}}>–</span>}</div>
<div className="mono" style={{textAlign:'right'}}>{s.s}</div></div>)}
<div style={{padding:'12px 16px',borderTop:'1px solid var(--rule-2)',display:'flex',justifyContent:'space-between'}} className="mut"><span>12 z 468 piosenek · Str. = Strummy, Nagr. = nagranie, Sug. = kapodaster sugerowany z nagrania</span><a href="#">Pokaż kolejne 50</a></div></div>};
const BC='28px minmax(0,1fr) 80px 80px 70px 90px 100px 130px 80px 24px';
const Detail=({s})=><div style={{gridColumn:'1 / -1',margin:'0 -16px',padding:'16px 16px 18px 56px',background:'var(--paper)',borderTop:'1px solid var(--rule-2)'}}>
<div style={{display:'grid',gridTemplateColumns:'repeat(4,150px) minmax(0,1fr)',gap:24}}>
{[['Tempo',s.tempo,x=>x+' BPM'],['Tonacja',s.key,k=><Key k={k}/>],['Kapodaster',s.capo,x=>x||'brak'],['Długość',s.len,x=>x]].map(([l,v,f])=><div key={l}><Lbl style={{marginBottom:6}}>{l}</Lbl>
<div className="mono" style={{display:'grid',gridTemplateColumns:'62px 1fr',rowGap:3}}><span className="mut" style={{fontFamily:'var(--sans)',fontSize:12}}>Strummy</span><span>{f(v[0])}</span><span className="mut" style={{fontFamily:'var(--sans)',fontSize:12}}>Nagranie</span><span style={{fontWeight:500}}>{f(v[1])}</span></div>
<div style={{marginTop:6}}><St k={v[2]}>{v[2]==='ok'?'Zgodne':'Przesunięta o −1 półton'}</St></div></div>)}
<div><Lbl style={{marginBottom:6}}>Akordy</Lbl><div style={{display:'grid',gridTemplateColumns:'62px 1fr',rowGap:5,alignItems:'center'}}><span className="mut" style={{fontSize:12}}>Strummy</span><Chs cs={['Em','G','Am','Bm','Bb','C','D']}/><span className="mut" style={{fontSize:12}}>Nagranie</span><Chs cs={['F#','Ebm','Abm','C#','Bbm','B','E']}/></div>
<div style={{marginTop:8,display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}><span className="tag"><Ic n="exp" s={12}/>Strój −1 półton</span><span className="mono mut" style={{fontSize:12}}>0% → 86% po przesunięciu</span></div></div></div>
<div style={{marginTop:14,display:'flex',gap:18}}><a href="#" style={{display:'inline-flex',gap:5,alignItems:'center'}}><Ic n="edit" s={13}/>Edytuj piosenkę</a><a href="#">Na tle repertuaru</a><a href="#">Progresje</a></div></div>;
const TableB=()=>{const row={display:'grid',gridTemplateColumns:BC,columnGap:14,alignItems:'center',padding:'0 16px'};
return <div className="card" style={{padding:'14px 0 0'}}>
<div style={{...row,paddingBottom:9}}><div></div><TH>Piosenka</TH><TH>Kategoria</TH><TH>Poziom</TH><TH>Dane</TH><TH r>Tempo</TH><TH>Tonacja</TH><TH>T · K · D · A</TH><TH r sort>Uczniów</TH><div></div></div>
{SONGS.map(s=><div key={s.t} style={{...row,minHeight:46,borderTop:'1px solid var(--rule-2)'}}>
<Box/><div style={{minWidth:0}}><div style={{fontWeight:500}}>{s.t}</div><div className="mut" style={{fontSize:12}}>{s.a}</div></div>
<span className="mut">{s.cat}</span><span className="mut">{s.lv}</span><Cover v={s.cov}/>
<div className="mono" style={{textAlign:'right'}}>{s.tempo[1]||s.tempo[0]}</div><div>{<Key k={s.key[1]||s.key[0]}/>}</div>
<div style={{display:'flex',gap:14}}><Mark m={s.tempo[2]}/><Mark m={s.key[2]}/><Mark m={s.len[2]}/><Mark m={s.ch[1]}/></div>
<div className="mono" style={{textAlign:'right'}}>{s.s}</div><Ic n={s.open?'chevD':'chevR'} s={14} style={{color:'var(--ink-4)'}}/>
{s.open&&<Detail s={s}/>}</div>)}
<div style={{padding:'12px 16px',borderTop:'1px solid var(--rule-2)',display:'flex',justifyContent:'space-between'}} className="mut"><span>12 z 468 piosenek · T tempo, K tonacja, D długość, A akordy</span><a href="#">Pokaż kolejne 50</a></div></div>};

// Szuflada porównania
const CMP=[
{t:'Knockin\' on Heaven\'s Door',a:'Bob Dylan',tempo:69,key:'G',capo:'brak',meter:'4/4',len:'2:31',voc:[50,67],bass:[31,50],bpn:2.1,ch:['G','D','Am','C'],pr:[['I','V','ii'],['I','V','IV']]},
{t:'Little Wing',a:'Jimi Hendrix',tempo:71,key:'Ebm',capo:'brak (strój −1)',meter:'4/4',len:'2:26',voc:[52,69],bass:[27,51],bpn:5.5,ch:['Ebm','F#','Abm','Bbm','B','C#','E'],pr:[['i','III','iv'],['v','VI','VII']]},
{t:'Feel Good Inc',a:'Gorillaz',tempo:139,key:'Ebm',capo:'brak (strój −1)',meter:'4/4',len:'3:42',voc:[47,66],bass:[27,58],bpn:7.8,ch:['Ebm','Abm','Bb7'],pr:[['i','iv'],['i','iv','V']]}];
const Range=({r,lo=24,hi=84,c='var(--ink)'})=><div><div style={{position:'relative',height:6,background:'var(--rule-2)',borderRadius:3}}><div style={{position:'absolute',left:(r[0]-lo)/(hi-lo)*100+'%',width:(r[1]-r[0])/(hi-lo)*100+'%',top:0,bottom:0,background:c,borderRadius:3}}></div></div><div className="mono" style={{marginTop:4,fontSize:12}}><N>{midi(r[0])}</N> – <N>{midi(r[1])}</N></div></div>;
const Compare=()=>{const rows=[['Tempo',s=><span className="mono">{s.tempo} BPM</span>],['Tonacja',s=><Key k={s.key}/>],['Kapodaster',s=>s.capo],['Metrum',s=><span className="mono">{s.meter}</span>],['Długość',s=><span className="mono">{s.len}</span>],['Skala wokalu',s=><Range r={s.voc}/>],['Skala basu',s=><Range r={s.bass}/>],['Nut basu na takt',s=><div style={{display:'grid',gridTemplateColumns:'1fr 34px',gap:10,alignItems:'center'}}><Bar v={s.bpn} max={8} c="var(--ink)"/><span className="mono">{String(s.bpn).replace('.',',')}</span></div>],['Akordy',s=><Chs cs={s.ch}/>],['Progresje',s=><div style={{display:'flex',flexDirection:'column',gap:3}}>{s.pr.map((p,i)=><Degs key={i} d={p}/>)}</div>]];
return <div className="card" style={{marginTop:20,borderTop:'2px solid var(--ink)',padding:'18px 20px 8px'}}>
<CardHead title="Porównanie" sub="3 zaznaczone piosenki. Skale dźwięków na wspólnej osi C1–C6." right={<div style={{display:'flex',gap:8}}><span className="btn"><Ic n="copy"/>Kopiuj link</span><span className="btn"><Ic n="notes"/>Profil aranżacji</span><span className="btn" style={{padding:'7px 9px'}}><Ic n="x"/></span></div>}/>
<div style={{display:'grid',gridTemplateColumns:'150px repeat(3,minmax(0,1fr))',columnGap:24}}>
<div></div>{CMP.map(s=><div key={s.t} style={{paddingBottom:10}}><div style={{font:'500 16px var(--serif)'}}>{s.t}</div><div className="mut" style={{fontSize:12}}>{s.a}</div></div>)}
{rows.map(([l,f])=><React.Fragment key={l}><Lbl style={{borderTop:'1px solid var(--rule-2)',padding:'11px 0'}}>{l}</Lbl>{CMP.map(s=><div key={s.t} style={{borderTop:'1px solid var(--rule-2)',padding:'9px 0'}}>{f(s)}</div>)}</React.Fragment>)}
</div></div>};
const Songs=({variant})=><div><Filters/>{variant==='A'?<><TableA/>
<div style={{display:'flex',alignItems:'center',gap:12,marginTop:20,marginBottom:-8}}><span style={{fontWeight:500}}>Zaznaczono 3 z 3</span><span className="mut">Odznacz jedną, aby wybrać inną.</span></div><Compare/></>:<TableB/>}</div>;
Object.assign(window,{SONGS,MK,Mark,Legend,Box,TableA,TableB,Compare,CMP,Range,Songs});
