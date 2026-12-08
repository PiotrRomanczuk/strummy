// Mobile 390, stany, notki
const Phone=({view,children})=><div className="scr theme-light" style={{width:390,borderRadius:28}}>
<div style={{height:52,display:'flex',alignItems:'center',gap:12,padding:'0 16px',background:'var(--paper)',borderBottom:'1px solid var(--rule)'}}><span style={{width:44,height:44,display:'grid',placeItems:'center',marginLeft:-12}}><Ic n="menu" s={20}/></span><span style={{font:'500 18px var(--serif)',flex:1}}>Statystyki repertuaru</span><NamingSeg/></div>
<div style={{padding:'12px 16px 0'}}><ViewPills view={view}/></div>
<div style={{padding:'16px 16px 28px',display:'flex',flexDirection:'column',gap:14}}>{children}</div></div>;
const MOverview=()=><>
<div className="card" style={{padding:16}}><h2 className="h2">Pokrycie danych</h2><div className="mut" style={{margin:'2px 0 8px'}}>459 z 468 piosenek czegoś brakuje.</div>
{FUN.map((f,i)=><div key={i} style={{padding:'11px 0',borderTop:i?'1px solid var(--rule-2)':'none'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><span style={{fontWeight:500}}>{f.l}</span><span><span style={{font:'500 22px var(--serif)'}}>{f.n}</span> <span className="mono mut" style={{fontSize:11.5}}>{f.pct}%</span></span></div>
<div style={{margin:'6px 0'}}><Bar v={f.pct} h={8} c={i?'var(--ink)':'var(--ink-5)'}/></div>{f.un&&<div className="mut" style={{fontSize:12.5}}>{f.un}{f.target?' Docelowo ok. 360.':''}</div>}</div>)}</div>
<h2 className="h2" style={{marginTop:6}}>Czego brakuje</h2>
<GapGroup g={GAPS[0]} rows={3}/>
{GAPS.slice(1).map(g=><div key={g.t} className="card" style={{padding:'0 16px',minHeight:56,display:'flex',alignItems:'center',gap:10}}><span style={{flex:1,fontWeight:500}}>{g.t}</span><span style={{font:'500 20px var(--serif)'}}>{g.n}</span><Ic n="chevD" s={15} style={{color:'var(--ink-4)'}}/></div>)}</>;
const MDiffCard=({r,muted})=><div style={{border:'1px solid var(--rule)',borderRadius:10,padding:14,background:muted?'var(--paper)':'var(--card)',color:muted?'var(--ink-3)':'inherit'}}>
<div style={{display:'flex',justifyContent:'space-between',gap:10}}><div><div style={{fontWeight:500,color:'var(--ink)'}}>{r.t}</div><div className="mut" style={{fontSize:12}}>{r.a}</div></div><div style={{textAlign:'right'}}><Lbl>{r.type}</Lbl><Students n={r.s}/></div></div>
<div style={{margin:'10px 0'}}><DiffVals r={r}/></div>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,borderTop:'1px solid var(--rule-2)',paddingTop:4,minHeight:44}}>{muted?<span className="tag"><Ic n="exp" s={12}/>{r.why}</span>:<St k={r.k}>{r.v}</St>}<a href="#" style={{display:'inline-flex',gap:5,alignItems:'center',minHeight:44,color:muted?'var(--ink-3)':undefined}}><Ic n="edit" s={13}/>Edytuj</a></div></div>;
const MDiff=()=><>
<div className="hscroll" style={{display:'flex',gap:8,overflowX:'auto',margin:'0 -16px',padding:'0 16px'}}>{DTYPES.slice(0,5).map(([l,c],i)=><span key={l} className={'pill'+(i?'':' on')}>{l}<span className="c">{c}</span></span>)}</div>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><h2 className="h2">Do poprawienia</h2><span className="mono">141</span></div>
<MDiffCard r={DIFF_ERR[0]}/><MDiffCard r={DIFF_ERR[4]}/><a href="#">Pokaż pozostałe 139</a>
<div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',marginTop:8}}><h2 className="h2 mut">Z wytłumaczeniem</h2><span className="mono mut">117</span></div>
<MDiffCard r={DIFF_EXP[1]} muted/><MDiffCard r={DIFF_EXP[0]} muted/></>;
const MProg=()=><>
<div className="card" style={{padding:16}}><h2 className="h2">Ranking progresji</h2><div className="mut" style={{margin:'2px 0 10px'}}>Z nagrań, liczba piosenek.</div>
{RANK.slice(0,5).map(([d,n],i)=><div key={i} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) 70px 26px 14px',gap:10,alignItems:'center',minHeight:44,borderTop:'1px solid var(--rule-2)'}}><Degs d={d}/><Bar v={n} max={58}/><span className="mono" style={{textAlign:'right'}}>{n}</span><Ic n="chevR" s={13} style={{color:'var(--ink-4)'}}/></div>)}
<div style={{borderTop:'1px solid var(--rule-2)',paddingTop:12}}><a href="#">Pokaż wszystkie i znane wzorce</a></div></div>
<div className="inp" style={{color:'var(--ink)',minHeight:44}}><Ic n="search" style={{color:'var(--ink-4)'}}/><span style={{fontWeight:500}}>Knockin' on Heaven's Door</span></div>
<div className="card" style={{padding:16}}><h2 className="h2">Strummy i nagranie</h2>
{PCMP.map((r,i)=><div key={i} style={{padding:'12px 0',borderTop:i?'1px solid var(--rule-2)':'none',marginTop:i?0:6}}>
<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}><div><Lbl style={{marginBottom:5}}>Strummy</Lbl><PSide p={r.s}/></div><div><Lbl style={{marginBottom:5}}>Nagranie</Lbl><PSide p={r.n}/></div></div>
<div style={{marginTop:8,display:'flex',justifyContent:'space-between'}}><St k={r.k}>{r.v}</St><span className="mono mut" style={{fontSize:11.5}}>{r.bars}</span></div></div>)}</div>
<div className="card" style={{padding:16}}><h2 className="h2" style={{marginBottom:12}}>Sekcje</h2><SectionBar compact/></div></>;

const StCard=({l,children})=><div><Lbl style={{marginBottom:8,color:'#6b665f'}}>{l}</Lbl><div className="card" style={{padding:20,width:520}}>{children}</div></div>;
const Empty=({icon,title,text,action})=><div style={{textAlign:'center',padding:'22px 10px'}}><span style={{color:'var(--ink-4)'}}><Ic n={icon} s={26} w={1.5}/></span><div style={{font:'500 18px var(--serif)',margin:'8px 0 4px'}}>{title}</div><div className="mut" style={{maxWidth:340,margin:'0 auto 12px'}}>{text}</div>{action}</div>;
const States=()=><div className="theme-light" style={{display:'grid',gridTemplateColumns:'520px 520px',gap:28,color:'var(--ink)',fontSize:13,lineHeight:1.45}}>
<StCard l="Ładowanie"><div className="sk" style={{width:160,height:20,marginBottom:16}}></div>{[100,80,91,12].map((w,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'130px 1fr 50px',gap:16,alignItems:'center',padding:'10px 0'}}><div className="sk" style={{height:12}}></div><div className="sk" style={{height:18,width:w+'%'}}></div><div className="sk" style={{height:18}}></div></div>)}</StCard>
<StCard l="Pusty: piosenka bez analizy"><Empty icon="wave" title="Brak analizy nagrania" text="Whisky (Dżem) ma link do nagrania, ale song2logic jeszcze jej nie przeanalizował. Po analizie pojawi się tu tempo, tonacja i progresje." action={<a href="#">Wróć do listy braków</a>}/></StCard>
<StCard l="Pusty: filtr bez wyników"><Empty icon="search" title="Brak piosenek dla tych filtrów" text="Folk · Trudny · tylko z rozbieżnościami." action={<span className="btn">Wyczyść filtry</span>}/></StCard>
<StCard l="Mało danych: 9 transkrypcji"><div style={{display:'flex',justifyContent:'space-between'}}><h2 className="h2">Nut basu na takt</h2><Lbl style={{color:'var(--gold-2)'}}>Tylko 9 piosenek</Lbl></div><div style={{margin:'12px 0 8px'}}><span className="mono" style={{fontSize:20,fontWeight:500}}>7,8</span> <span>Najgęstszy bas w repertuarze.</span></div><Dots vals={TR.bass.vals} hi={8} min={1} max={8.5} ticks={[2,4,6,8]} fmt={v=>String(v).replace('.',',')} names={TR_NAMES} hiText="Feel Good Inc · 7,8"/></StCard>
<StCard l="Progresja odgadnięta z listy akordów (brak tekstu)"><Lbl style={{marginBottom:6}}>Strummy (lista akordów)</Lbl><div style={{border:'1px dashed var(--ink-5)',borderRadius:8,padding:12}}><Degs d={['I','IV','V']}/><div style={{marginTop:5}}><Chs cs={['A','D','E']}/></div></div><div style={{marginTop:10}}><St k="rev">Kolejność niepewna</St><div className="mut" style={{marginTop:4}}>Strummy zna tylko listę akordów. Kolejność dopasowano do najbliższej progresji z nagrania. Dodaj tekst z akordami, aby ją potwierdzić.</div></div></StCard>
<StCard l="Pusty: piosenka bez transkrypcji (Profil aranżacji)"><Empty icon="notes" title="Czeka na transkrypcję" text="Wonderwall jest w kolejce song2logic. Transkrypcję ma na razie 9 piosenek." action={<a href="#">Zobacz 9 piosenek z transkrypcją</a>}/></StCard>
</div>;

const NoteCard=({title,children,w=760})=><div className="note" style={{width:w,background:'#fff',border:'1px solid #e3e0da',borderRadius:14,padding:'32px 36px',font:'400 14.5px/1.55 var(--sans)',color:'#2a2420'}}><div style={{font:'400 30px var(--serif)',letterSpacing:'-.02em',marginBottom:14}}>{title}</div>{children}</div>;
const DesignNote=()=><NoteCard title="Statystyki repertuaru: założenia">
<p>Ekran odpowiada na cztery pytania właściciela: czego brakuje, gdzie Strummy się myli, jak piosenki mają się do siebie i jakie progresje gramy. Każdy widok ma jedno zdanie lub liczbę na górze, a szczegóły niżej.</p>
<h3>Decyzje</h3><ul>
<li><b>Priorytet = użycie w lekcjach.</b> Braki i rozbieżności są sortowane liczbą uczniów grających piosenkę (ikona osób z liczbą).</li>
<li><b>Lejek nie jest ścisłym lejkiem.</b> Analiz (424) jest więcej niż linków (374), więc kroki leżą na wspólnej osi 0–468 i mają dopisek o analizach z innego nagrania.</li>
<li><b>Rozbieżności w dwóch blokach.</b> „Do poprawienia” na białej karcie, „Z wytłumaczeniem” na papierze, wyciszone, z etykietą przyczyny. Niska pewność tonacji i sugerowany kapodaster trafiły tu jako osobne przyczyny i typ filtra.</li>
<li><b>Status zawsze ikoną i słowem.</b> W ciasnych komórkach tabeli sama ikona, z legendą nad tabelą i podpowiedzią.</li>
<li><b>Mało danych.</b> Poniżej 30 piosenek rozkład to punkty, a opis w liczbach („3 z 9”). Od 30 wzwyż histogram i percentyl.</li>
<li><b>Nazwy dźwięków.</b> Przełącznik B/Bb ↔ H/B w nagłówku działa na całej planszy.</li>
<li><b>Panel porównania</b> jako szuflada pod tabelą (nie zabiera szerokości), tryb ciemny pokazany na „Na tle repertuaru”.</li></ul>
<h3>Dane na planszy</h3>
<p>Liczby zbiorcze pochodzą z briefu. Wiersze piosenek, podział 141 / 117, liczniki filtrów, rozkłady, metrum, liczby znanych wzorców i grupa „jest nagranie, brak analizy” (13) są przykładowe i wymagają podmiany na dane z lokalnej kopii.</p>
</NoteCard>;
const DevNote=()=><NoteCard title="Notka dla programisty" w={900}>
<h3 style={{marginTop:0}}>Istniejące komponenty</h3><ul>
<li><b>Powłoka:</b> <code>SidebarNav</code> + <code>TopBar</code> z <code>src/primitives.jsx</code>; nowa pozycja „Statystyki repertuaru” w grupie Analityka.</li>
<li><b>Karta, nagłówek strony, etykieta:</b> <code>Card</code>, <code>SectionLabel</code> ze <code>strummy-ui.jsx</code>; nagłówek jak <code>AdminGreeting</code> (etykieta mono + tytuł serif 34 px).</li>
<li><b>Pigułki filtrów i tabela sortowana:</b> wzorzec z <code>src/song-list.jsx</code>. <b>Lista danych:</b> wiersze grup braków. <b>Odznaki:</b> <code>Badge</code> dla etykiet przyczyn.</li></ul>
<h3>Nowe komponenty</h3><ul>
<li><b>Lejek</b> (<code>FunnelA</code> / <code>FunnelB</code>): kroki {'{'}liczba, etykieta, brakuje, odblokowuje, cel{'}'}. Słupek ma minimum 1% szerokości, żeby 9 z 468 było widać; cel (360) jako przerywany obrys.</li>
<li><b>Histogram z wyróżnieniem</b> (<code>Hist</code>, <code>Dots</code>): etykieta wyróżnienia w osobnym pasie 30 px nad słupkami, przycinana do krawędzi. n &lt; 30: punkty i opis „k z n”; n ≥ 30: koszyki i percentyl. Na krańcach „naj…”, nigdy 0% ani 100%. Tonacja: tylko liczba piosenek w tej samej tonacji. Każda karta ma przełącznik Wykres / Tabela i <code>title</code> na słupkach.</li>
<li><b>Wiersz rozbieżności</b> (<code>DiffRow</code>): piosenka, pole, Strummy → nagranie, werdykt, „Edytuj piosenkę”. Dla akordów trzy linie: Strummy, nagranie, stopnie. Wariant wyciszony z etykietą przyczyny. Na 390 px ten sam model jako karta (<code>MDiffCard</code>).</li>
<li><b>Pasek sekcji z progresją</b> (<code>SectionBar</code>): szerokość segmentu = liczba taktów; pod segmentem stopnie i akordy. Przy wielu sekcjach lub na telefonie tryb <code>compact</code>: litery na pasku, progresje w legendzie pod spodem.</li>
<li><b>Mały wykres ścieżki</b> (<code>Track</code>): do 3 piosenek (A/B/C: litera + kolor), udział taktów, nut na takt, zakres na osi C1–E6 z przerywanym zakresem repertuaru. Ścieżka nieobecna: „nie gra”.</li>
<li><b>Szuflada porównania</b> (<code>Compare</code>): 2–3 kolumny; pola z transkrypcji pokazują „brak transkrypcji”, gdy jej nie ma.</li></ul>
<h3>Zachowanie</h3><ul>
<li><b>Adres:</b> <code>?view=</code>, <code>?song=</code>, <code>?compare=id,id,id</code>, filtry także w adresie. „Kopiuj link” w szufladzie.</li>
<li><b>Dużo danych:</b> grupy braków pokazują 6 wierszy (desktop) lub 3 (mobile), reszta po „Pokaż pozostałe”. Tabela Piosenek stronicowana po 50, sortowanie po stronie serwera.</li>
<li><b>Mało danych:</b> etykieta „Tylko 9 piosenek” w kolorze akcentu przy każdym rozkładzie z transkrypcji; Profil aranżacji pokazuje listę 9 piosenek.</li>
<li><b>Progresja bez tekstu (289 piosenek):</b> kolejność odgadnięta z listy akordów, przerywana ramka i status „Kolejność niepewna”.</li>
<li><b>Eksport CSV:</b> przycisk w nagłówku (bieżący widok z filtrami) i przy każdej grupie braków.</li>
<li><b>Mobile:</b> pigułki widoków przewijane w bok, tabele jako karty, cele dotyku 44 px.</li></ul>
</NoteCard>;
Object.assign(window,{Phone,MOverview,MDiff,MProg,States,DesignNote,DevNote});
