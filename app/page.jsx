'use client';
import { useMemo, useState } from 'react';
import { seedStations, forecast, rebalance, reserve, swapPack, completeCharging, startCharging } from '../lib/model.mjs';

export default function Home() {
  const [stations, setStations] = useState(seedStations);
  const [peak, setPeak] = useState(false);
  const [lang, setLang] = useState('en');
  const [selected, setSelected] = useState('1');
  const [notice, setNotice] = useState('');
  const [holds, setHolds] = useState({});
  const rows = useMemo(() => stations.map(s => ({ ...s, ...forecast(s, { peak }) })).sort((a,b) => ({High:0,Medium:1,Low:2}[a.risk]-({High:0,Medium:1,Low:2}[b.risk]))), [stations, peak]);
  const actions = rebalance(stations, peak);
  const update = (id, fn) => setStations(current => current.map(s => s.id === id ? fn(s) : s));
  const labels = lang === 'hi'
    ? {title:'ड्राइवर पैक रिज़र्व',station:'स्टेशन चुनें',reserve:'पैक रिज़र्व करें',ready:'तैयार पैक',sub:'10 मिनट का होल्ड टोकन'}
    : {title:'Driver reserve',station:'Choose a station',reserve:'Reserve a pack',ready:'ready packs',sub:'10 minute hold token'};
  const reservedCount = id => (holds[id] || []).length;
  function doReserve() {
    const heldCounts = Object.fromEntries(Object.entries(holds).map(([id, tokens]) => [id, tokens.length]));
    const result = reserve(stations, selected, heldCounts, { peak });
    if (result.status === 'held' || result.status === 'redirect') {
      setHolds(current => ({...current, [result.stationId]:[...(current[result.stationId]||[]), result.token]}));
      window.setTimeout(() => setHolds(current => {
        const remaining = (current[result.stationId] || []).filter(token => token !== result.token);
        if (remaining.length) return { ...current, [result.stationId]:remaining };
        const next = { ...current };
        delete next[result.stationId];
        return next;
      }), result.expiresIn * 60 * 1000);
      setNotice(result.status === 'held'
        ? `${result.station} · ${result.token} · held for ${result.expiresIn} min`
        : `Redirected to ${result.station} · ${result.distance} km · ${result.eta} min · ${result.token} · held for ${result.expiresIn} min`);
    } else setNotice(result.status === 'missing' ? 'Choose a valid station and try again.' : 'No ready pack nearby right now.');
  }
  const totalHolds = Object.values(holds).reduce((sum, tokens) => sum + tokens.length, 0);
  return <main className="shell">
    <header className="top"><a className="brand" href="#">SWAP<span>READY</span></a><div className="top-right"><span className="live"><i/> SIMULATION</span><span className="time">GURUGRAM · 18:00</span></div></header>
    <section className="intro"><div><div className="synthetic-badge">SYNTHETIC DEMO · NO LIVE API</div><h1>Keep every swap moving.</h1><p>Station readiness across Gurugram. Forecast, rebalance, and reserve before a driver arrives.</p></div><button className={`surge ${peak?'active':''}`} onClick={()=>setPeak(!peak)} aria-pressed={peak}>{peak?'Peak surge on':'Simulate peak surge'}</button></section>
    <section className="metrics" aria-label="Network summary"><Metric label="NETWORK READY" value={Math.max(0, stations.reduce((n,s)=>n+s.charged,0)-totalHolds)} note="charged packs now"/><Metric label="2H DEMAND" value={`${(rows.reduce((n,s)=>n+s.hourly,0)*2).toFixed(0)}`} note="swaps forecast over 2 hours"/><Metric label="AT RISK" value={rows.filter(s=>s.risk==='High').length.toString().padStart(2,'0')} note="stations need action"/><Metric label="REBALANCE" value={actions.filter(a=>a.from).length.toString().padStart(2,'0')} note="recommended pack moves"/></section>
    <div className="main-grid"><section className="stations"><div className="section-heading"><div><h2>Station network</h2><p>8 stations · ranked by 2h stockout risk</p></div><button className="text-button" onClick={()=>{setStations(seedStations);setHolds({});setPeak(false);setNotice('Network reset to synthetic demo data.');}}>Reset simulation ↺</button></div>
      <div className="station-list">{rows.map(s=><article className="station" key={s.id}><div className="station-name"><span className={`dot ${s.risk.toLowerCase()}`}/><div><h3>{s.name}</h3><small>{s.distance.toFixed(1)} km from hub · {s.swaps} recent swaps</small></div></div><div className="inventory"><b>{Math.max(0,s.charged-reservedCount(s.id))}</b><span>charged</span><b>{s.charging}</b><span>charging</span><b>{s.depleted}</b><span>depleted</span></div><div className="forecast"><strong>{s.minutesToEmpty > 120 ? '120+' : s.minutesToEmpty} <small>min</small></strong><span>to stockout · {s.chargingWithinTwoHours} charging by 2h</span></div><div className={`risk ${s.risk.toLowerCase()}`}>{s.risk} risk</div><button className="icon-button" aria-label={`Simulate swap at ${s.name}`} disabled={s.charged-reservedCount(s.id)<=0} onClick={()=>update(s.id,x=>swapPack(x,reservedCount(s.id)))}>− Swap</button><button className="icon-button charge" aria-label={`Complete charging at ${s.name}`} disabled={s.charging<=0} onClick={()=>update(s.id,completeCharging)}>+ Charge</button><button className="icon-button start-charge" aria-label={`Start charging a depleted pack at ${s.name}`} disabled={s.depleted<=0} onClick={()=>update(s.id,startCharging)}>Start charge</button></article>)}</div>
    </section><aside className="side"><section className="panel actions"><div className="panel-title"><h2>Ops action queue</h2><span>{actions.length} suggested</span></div>{actions.length===0?<p className="quiet">Network stock is balanced for the next two hours.</p>:actions.slice(0,4).map((a,i)=><div className="action" key={i}><span className="action-icon" aria-hidden="true">{a.hold?'Ⅱ':'↗'}</span><div><b>{a.hold?`Prioritize charging at ${a.to}`:`Move ${a.packs} packs · ${a.from} → ${a.to}`}</b><small>{a.reason}</small></div></div>)}</section>
      <section className="panel driver"><div className="panel-title"><h2>{labels.title}</h2><div className="toggle" aria-label="Driver language"><button onClick={()=>setLang('en')} aria-pressed={lang==='en'}>EN</button><button onClick={()=>setLang('hi')} aria-pressed={lang==='hi'}><span lang="hi">हिंदी</span></button></div></div><p className="driver-sub" lang={lang==='hi'?'hi':undefined}>{labels.sub}</p><label htmlFor="station-select" lang={lang==='hi'?'hi':undefined}>{labels.station}</label><select id="station-select" value={selected} onChange={e=>setSelected(e.target.value)}>{stations.map(s=><option value={s.id} key={s.id}>{s.name} · {Math.max(0,s.charged-reservedCount(s.id))} {labels.ready}</option>)}</select><button className="reserve" onClick={doReserve}><span lang={lang==='hi'?'hi':undefined}>{labels.reserve}</span><span aria-hidden="true">→</span></button><p className="notice" aria-live="polite" aria-atomic="true">{notice}</p></section>
      <section className="panel impact"><div className="panel-title"><h2>Illustrative impact</h2><span>simulation estimate</span></div><div className="impact-values"><div><strong>{totalHolds}</strong><span>potential failed trips avoided</span></div><div><strong>{totalHolds * 12}</strong><span>driver minutes saved</span></div></div><p>Assumes each held pack covers one arrival and each avoided failed trip saves 12 minutes. Illustrative only, not measured outcomes.</p></section>
    </aside></div>
    <footer><span>DEMO MODEL · ALL STATION COUNTS ARE SYNTHETIC</span><p>Forecasts use a rule-based demo model and synthetic charging ETAs; no live network or Battery Smart API connection.</p><span className="foot-right">ILLUSTRATIVE ESTIMATES · NOT MEASURED</span></footer>
  </main>;
}
function Metric({label,value,note}) { return <div className="metric"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>; }
