'use strict';
const ARCHETYPES=['Snake-Eye','Fire King','Labrynth','Tenpai Dragon','Ryzeal','Mitsurugi','Branded','Yubel','Voiceless Voice','Memento','Maliss','Dragon Link','Blue-Eyes','Dark Magician','Sky Striker','Purrely','Mermail','Runick','Centur-Ion','Kashtira','Dogmatika','Swordsoul','Tearlaments','Spright','Melodious','Vanquish Soul','Rescue-ACE','Primite','Solfachord','Live Twin','Crystal Beast','Ritual Beast','Unchained','Floowandereeze','Traptrix','Salamangreat','Dinomorphia','Generaider','Tri-Brigade','Infernoble','Orcust','Altergeist','Drytron','Virtual World','Altered/Other'];
const MODES=['Ranked','Evento','Casual'];
const KEY='duelTracker.v1';
let S=load();let tab='log';let draft={mode:'Ranked',first:null};let filt={mode:'',deck:'',n:0};

function load(){try{const d=JSON.parse(localStorage.getItem(KEY));if(d&&d.duels)return d}catch(e){}return{duels:[],decks:[],opp:[],last:{}}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const oppList=()=>[...new Set([...ARCHETYPES,...S.opp])].sort((a,b)=>a.localeCompare(b));
const pct=(w,t)=>t?Math.round(w/t*100):null;
const fmtPct=p=>p==null?'–':p+'%';
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),1400)}
function opts(list,sel,ph){return(ph?`<option value="">${ph}</option>`:'')+list.map(x=>`<option${x===sel?' selected':''}>${esc(x)}</option>`).join('')}
function seg(name,items,cur){return`<div class="seg" data-seg="${name}">${items.map(([v,l])=>`<button data-v="${esc(v)}" class="${String(v)===String(cur)?'on':''}">${esc(l)}</button>`).join('')}</div>`}

/* ---------- Registra ---------- */
function viewLog(){
  const myDeck=draft.myDeck??S.last.myDeck??S.decks[0]??'';
  const recent=S.duels.slice(-1)[0];
  return`<h1>Nuovo duello</h1>
  <div class="card">
    <label>Il mio mazzo</label>
    <select id="myDeck">${opts(S.decks,myDeck,S.decks.length?'':'Aggiungi un mazzo in "Mazzi"')}</select>
    <label>Mazzo avversario</label>
    <input id="oppDeck" list="oppl" placeholder="Scrivi o scegli…" value="${esc(draft.oppDeck||'')}" autocomplete="off">
    <datalist id="oppl">${oppList().map(a=>`<option value="${esc(a)}">`).join('')}</datalist>
    <label>Modalità</label>${seg('mode',MODES.map(m=>[m,m]),draft.mode)}
    <label>Ordine di gioco</label>${seg('first',[['1','Primo'],['0','Secondo'],['','?']],draft.first==null?'':draft.first?1:0)}
    <label>Note (opzionale)</label><input id="note" value="${esc(draft.note||'')}" placeholder="es. Called Nibiru, ho perso al turno 2">
  </div>
  <div class="res"><button class="w" data-r="W">VITTORIA</button><button class="l" data-r="L">SCONFITTA</button></div>
  <div class="row"><button class="btn" data-r="D">Pareggio / Resa</button>${recent?`<button class="btn dan" id="undo">Annulla ultimo</button>`:''}</div>
  ${S.duels.length?`<h2>Ultimi</h2><div class="card">${S.duels.slice(-3).reverse().map(item).join('')}</div>`:''}`;
}
function bindLog(){
  $('#myDeck').onchange=e=>{draft.myDeck=e.target.value};
  $('#oppDeck').oninput=e=>{draft.oppDeck=e.target.value};
  $('#note').oninput=e=>{draft.note=e.target.value};
  document.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>addDuel(b.dataset.r));
  const u=$('#undo');if(u)u.onclick=()=>{S.duels.pop();save();render();toast('Ultimo duello annullato')};
}
function addDuel(r){
  const myDeck=$('#myDeck').value,opp=($('#oppDeck').value||'').trim();
  if(!myDeck){toast('Scegli il tuo mazzo');return}
  if(!opp){toast('Indica il mazzo avversario');return}
  if(!oppList().includes(opp))S.opp.push(opp);
  S.duels.push({id:uid(),ts:Date.now(),myDeck,opp,r,first:draft.first,mode:draft.mode,note:($('#note').value||'').trim()});
  S.last={myDeck};
  draft={mode:draft.mode,first:null,myDeck};
  save();render();toast(r==='W'?'Vittoria registrata 🎉':r==='L'?'Sconfitta registrata':'Pareggio registrato');
}

/* ---------- Storico ---------- */
function item(d){
  const o=d.first==null?'':d.first?' · 1°':' · 2°';
  return`<div class="item" data-id="${d.id}"><div class="badge ${d.r}">${d.r==='W'?'V':d.r==='L'?'S':'P'}</div>
  <div class="t"><div>${esc(d.myDeck)} <small>vs</small> ${esc(d.opp)}</div><small>${new Date(d.ts).toLocaleString('it-IT',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})} · ${esc(d.mode)}${o}${d.note?' · '+esc(d.note):''}</small></div></div>`;
}
function viewHistory(){
  const l=[...S.duels].reverse();
  return`<h1>Storico</h1>${l.length?`<div class="card">${l.map(item).join('')}</div><p class="empty">Tocca un duello per eliminarlo</p>`:'<div class="empty">Nessun duello ancora</div>'}`;
}
function bindHistory(){document.querySelectorAll('.item[data-id]').forEach(el=>el.onclick=()=>{if(confirm('Eliminare questo duello?')){S.duels=S.duels.filter(d=>d.id!==el.dataset.id);save();render()}})}

/* ---------- Stats ---------- */
function filtered(){let l=S.duels;if(filt.mode)l=l.filter(d=>d.mode===filt.mode);if(filt.deck)l=l.filter(d=>d.myDeck===filt.deck);if(filt.n)l=l.slice(-filt.n);return l}
function rec(l){const w=l.filter(d=>d.r==='W').length,lo=l.filter(d=>d.r==='L').length,dr=l.length-w-lo,dec=w+lo;return{w,l:lo,d:dr,t:l.length,wr:pct(w,dec)}}
function streak(l){let s=0,k=null;for(let i=l.length-1;i>=0;i--){const r=l[i].r;if(r==='D')continue;if(k==null)k=r;if(r!==k)break;s++}return k?{k,s}:null}
function group(l,f){const m={};l.forEach(d=>(m[f(d)]??=[]).push(d));return Object.entries(m).map(([k,v])=>({k,v,...rec(v)})).sort((a,b)=>b.t-a.t)}
function chart(l){
  const pts=[];let w=0,n=0;l.forEach(d=>{if(d.r==='D')return;n++;if(d.r==='W')w++;pts.push(w/n*100)});
  if(pts.length<2)return'';
  const W=320,H=110,p=18,x=i=>p+i*(W-2*p)/(pts.length-1),y=v=>H-p-v/100*(H-2*p);
  const path=pts.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join('');
  return`<svg viewBox="0 0 ${W} ${H}" width="100%"><line x1="${p}" x2="${W-p}" y1="${y(50)}" y2="${y(50)}" stroke="#2c3556" stroke-dasharray="3"/><text x="2" y="${y(50)+3}">50</text><text x="2" y="${y(100)+3}">100</text><text x="2" y="${y(0)+3}">0</text><path d="${path}" fill="none" stroke="#6c8cff" stroke-width="2"/></svg>`;
}
function tbl(rows,head){
  return`<table><tr><th>${head}</th><th>Duelli</th><th>V-S</th><th>WR</th></tr>${rows.map(r=>`<tr><td>${esc(r.k)}<div class="bar"><i style="width:${r.wr??0}%"></i></div></td><td>${r.t}</td><td>${r.w}-${r.l}</td><td class="${r.wr==null?'':r.wr>=50?'W':'L'}">${fmtPct(r.wr)}</td></tr>`).join('')}</table>`;
}
function viewStats(){
  const l=filtered(),R=rec(l),f=rec(l.filter(d=>d.first===true)),s=rec(l.filter(d=>d.first===false)),st=streak(l);
  const decksUsed=[...new Set(S.duels.map(d=>d.myDeck))];
  const head=`<h1>Statistiche</h1><div class="card"><div class="row">
    <select id="fMode">${opts(MODES,filt.mode,'Modalità')}</select>
    <select id="fDeck">${opts(decksUsed,filt.deck,'Mazzo')}</select>
    <select id="fN">${[[0,'Tutto'],[20,'Ultimi 20'],[50,'Ultimi 50'],[100,'Ultimi 100']].map(([v,t])=>`<option value="${v}"${filt.n===v?' selected':''}>${t}</option>`).join('')}</select></div></div>`;
  if(!l.length)return head+'<div class="empty">Nessun dato per questi filtri</div>';
  const byOpp=group(l,d=>d.opp),byMy=group(l,d=>d.myDeck);
  const mu=byMy.length&&!filt.deck?'':'';
  return head+`<div class="grid">
   <div class="stat"><span>Win rate</span><b class="${R.wr>=50?'W':'L'}">${fmtPct(R.wr)}</b><span>${R.w}V · ${R.l}S${R.d?` · ${R.d}P`:''}</span></div>
   <div class="stat"><span>Serie attuale</span><b class="${st?st.k:''}">${st?st.s+(st.k==='W'?'V':'S'):'–'}</b><span>${R.t} duelli</span></div>
   <div class="stat"><span>WR giocando 1°</span><b>${fmtPct(f.wr)}</b><span>${f.w}-${f.l}</span></div>
   <div class="stat"><span>WR giocando 2°</span><b>${fmtPct(s.wr)}</b><span>${s.w}-${s.l}</span></div></div>
   <h2>Andamento win rate</h2><div class="card">${chart(l)||'<div class="empty">Servono almeno 2 duelli</div>'}</div>
   ${byMy.length>1?`<h2>I miei mazzi</h2><div class="card">${tbl(byMy,'Mazzo')}</div>`:''}
   <h2>Mazzi avversari</h2><div class="card">${tbl(byOpp,'Archetipo')}</div>
   <h2>Meta (frequenza avversari)</h2><div class="card">${byOpp.slice(0,8).map(r=>`<div class="row" style="margin:6px 0"><span>${esc(r.k)}</span><span class="fit">${pct(r.t,l.length)}%</span></div>`).join('')}</div>`;
}
function bindStats(){
  $('#fMode')&&($('#fMode').onchange=e=>{filt.mode=e.target.value;render()});
  $('#fDeck')&&($('#fDeck').onchange=e=>{filt.deck=e.target.value;render()});
  $('#fN')&&($('#fN').onchange=e=>{filt.n=+e.target.value;render()});
}

/* ---------- Mazzi / Impostazioni ---------- */
function viewSettings(){
  return`<h1>I miei mazzi</h1><div class="card">
   <div class="row"><input id="newDeck" placeholder="Nome mazzo (es. Snake-Eye)"><button class="btn pri fit" id="addDeck">Aggiungi</button></div>
   ${S.decks.map(d=>`<div class="item"><div class="t">${esc(d)}</div><button class="btn dan fit" data-del="${esc(d)}">Rimuovi</button></div>`).join('')}</div>
   <h2>Dati</h2><div class="card"><p style="margin-top:0;color:var(--mut);font-size:14px">I dati restano sul tuo dispositivo. Esporta un backup per non perderli.</p>
   <div class="row"><button class="btn" id="exp">Esporta JSON</button><button class="btn" id="expCsv">Esporta CSV</button><button class="btn" id="imp">Importa</button></div>
   <input type="file" id="file" accept="application/json" hidden></div>`;
}
function dl(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function bindSettings(){
  const add=()=>{const v=$('#newDeck').value.trim();if(!v)return;if(!S.decks.includes(v))S.decks.push(v);save();render()};
  $('#addDeck').onclick=add;$('#newDeck').onkeydown=e=>{if(e.key==='Enter')add()};
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{S.decks=S.decks.filter(d=>d!==b.dataset.del);save();render()});
  $('#exp').onclick=()=>dl('duel-tracker-backup.json',JSON.stringify(S),'application/json');
  $('#expCsv').onclick=()=>dl('duelli.csv',['data,mio_mazzo,avversario,risultato,ordine,modalita,note',...S.duels.map(d=>[new Date(d.ts).toISOString(),d.myDeck,d.opp,d.r,d.first==null?'':d.first?'primo':'secondo',d.mode,d.note].map(x=>`"${String(x??'').replace(/"/g,'""')}"`).join(','))].join('\n'),'text/csv');
  $('#imp').onclick=()=>$('#file').click();
  $('#file').onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{try{const d=JSON.parse(t);if(!Array.isArray(d.duels))throw 0;if(confirm(`Importare ${d.duels.length} duelli? Sostituisce i dati attuali.`)){S={duels:d.duels,decks:d.decks||[],opp:d.opp||[],last:{}};save();render();toast('Importato')}}catch(_){toast('File non valido')}})};
}

/* ---------- Router ---------- */
function render(){
  const v=$('#view');
  v.innerHTML={log:viewLog,history:viewHistory,stats:viewStats,settings:viewSettings}[tab]();
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  document.querySelectorAll('[data-seg]').forEach(g=>g.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    if(g.dataset.seg==='mode')draft.mode=b.dataset.v;else draft.first=b.dataset.v===''?null:b.dataset.v==='1';
    g.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
  }));
  ({log:bindLog,history:bindHistory,stats:bindStats,settings:bindSettings})[tab]();
}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render();scrollTo(0,0)});
render();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
