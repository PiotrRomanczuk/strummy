// ścieżka: [udział taktów %, nut/takt, najniższy, najwyższy] dla piosenek A, B, C; rep = zakres w 9 transkrypcjach
const ARR_SONGS=[['A','Knockin\' on Heaven\'s Door','var(--ink-4)'],['B','Little Wing','var(--ink)'],['C','Feel Good Inc','var(--gold)']];
const TRACKS=[
['Wokal',[[78,4.2,50,67],[61,3.8,52,69],[72,6.9,47,66]],[45,76],8],
['Bas',[[96,2.1,31,50],[92,5.5,27,51],[98,7.8,27,58]],[27,58],8],
['Gitara',[[100,6.4,40,76],[100,11.2,39,82],[34,3.1,51,70]],[39,82],12],
['Pianino',[[42,2.8,48,72],null,[18,1.9,55,74]],[41,84],12],
['Stopa',[[88,1.9],[84,2.2],[100,3.6]],null,4],
['Werbel',[[86,1.8],[90,2.9],[97,2.1]],null,4],
['Hi-hat',[[74,5.6],[81,6.8],[99,7.9]],null,8],
['Ride',[[12,0.9],[38,3.4],null],null,8],
['Crash',[[9,0.2],[22,0.4],[14,0.3]],null,1],
['Tomy',[[4,0.3],[31,1.2],[6,0.4]],null,4],
['Reszta',[[21,1.4],[8,0.6],[64,4.8]],[36,88],8]];
const pc=v=>(v-24)/(88-24)*100;
const Track=({t})=>{const [name,rows,rep,max]=t;return <div className="card" style={{padding:'16px 16px 12px',minWidth:0}}>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginBottom:8}}><span style={{font:'500 17px var(--serif)'}}>{name}</span></div>
<div style={{display:'grid',gridTemplateColumns:'14px 56px minmax(0,1fr)'+(rep?' minmax(0,1.2fr)':''),columnGap:10,rowGap:7,alignItems:'center'}}>
<span></span><Lbl style={{fontSize:9.5}}>Gra</Lbl><Lbl style={{fontSize:9.5}}>Nut / takt</Lbl>{rep&&<Lbl style={{fontSize:9.5}}>Zakres</Lbl>}
{rows.map((r,i)=>{const [l,title,c]=ARR_SONGS[i];return r?<React.Fragment key={i}>
<span className="mono" style={{fontSize:11,fontWeight:500}} title={title}>{l}</span>
<span className="mono" style={{fontSize:12}} title={`${title}: gra w ${r[0]}% taktów`}>{r[0]}%</span>
<div style={{display:'grid',gridTemplateColumns:'1fr 30px',gap:6,alignItems:'center'}} title={`${title}: ${r[1]} nut na takt`}><Bar v={r[1]} max={max} h={5} c={c}/><span className="mono" style={{fontSize:11.5,textAlign:'right'}}>{String(r[1]).replace('.',',')}</span></div>
{rep&&<div title={`${title}: ${midi(r[2])}–${midi(r[3])}`} style={{position:'relative',height:5,background:'var(--rule-2)',borderRadius:3}}><div style={{position:'absolute',left:pc(rep[0])+'%',width:pc(rep[1])-pc(rep[0])+'%',top:-3,bottom:-3,border:'1px dashed var(--ink-5)',borderRadius:3}}></div><div style={{position:'absolute',left:pc(r[2])+'%',width:pc(r[3])-pc(r[2])+'%',top:0,bottom:0,background:c,borderRadius:3}}></div></div>}
</React.Fragment>:<React.Fragment key={i}><span className="mono" style={{fontSize:11,fontWeight:500}}>{l}</span><span style={{gridColumn:'2 / -1',fontSize:12,color:'var(--ink-4)'}}>nie gra</span></React.Fragment>})}</div>
{rep&&<div className="mono" style={{display:'flex',justifyContent:'flex-end',fontSize:10,color:'var(--ink-4)',marginTop:8}}>repertuar: <N>{midi(rep[0])}</N>–<N>{midi(rep[1])}</N></div>}</div>};
const Arrangement=()=><div>
<div style={{display:'flex',alignItems:'center',gap:10,marginBottom:8,flexWrap:'wrap'}}>
{ARR_SONGS.map(([l,t,c])=><span key={l} className="pill" style={{color:'var(--ink)'}}><span className="mono" style={{fontWeight:500}}>{l}</span><i style={{width:14,height:5,borderRadius:3,background:c}}></i>{t}<Ic n="x" s={12} style={{color:'var(--ink-4)'}}/></span>)}
<div className="inp" style={{width:230,opacity:.6}}><Ic n="search"/>Najwyżej 3 piosenki</div>
<span style={{flex:1}}></span><span className="st rev"><Ic n="exp"/>Tło: tylko 9 piosenek z transkrypcją</span></div>
<div className="mut" style={{marginBottom:18}}>„Gra” to udział taktów, w których ścieżka gra. Przerywana ramka to zakres dźwięków tej ścieżki w całym repertuarze (oś C1–E6).</div>
<div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:16}}>{TRACKS.map(t=><Track key={t[0]} t={t}/>)}
<div style={{border:'1px dashed var(--rule)',borderRadius:10,padding:16}} className="mut"><Lbl style={{marginBottom:8}}>Piosenki z transkrypcją (9)</Lbl>{TR_NAMES.join(' · ')}</div></div></div>;
Object.assign(window,{ARR_SONGS,TRACKS,Track,Arrangement});
