/* Crop Calendar · tools.js · Left tools rail: spray check map, morning brief, disease risk, insect timing, frost risk, replant helper, spray check for the selected field. */
Object.assign(ICONS,{wind:'<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8"/>',bug:'<ellipse cx="12" cy="13" rx="5" ry="7"/><path d="M12 6V3M8 4l2 3M16 4l-2 3M7 11H3M21 11h-4M7 16H4M20 16h-3"/>',leaf:'<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l8-8"/>',snow:'<path d="M12 2v20M4.9 6l14.2 12M19.1 6L4.9 18"/>',seed:'<path d="M12 21c-4 0-6-4-6-8 0-5 4-9 6-10 2 1 6 5 6 10 0 4-2 8-6 8z"/><path d="M12 8v10"/>',dry:'<path d="M4 20h16M6 16c2-6 4-9 6-12 2 3 4 6 6 12"/>',dna:'<path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12"/><path d="M8 7h8M8 17h8"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',chev:'<path d="M9 6l6 6-6 6"/>'});
const TOOLS=[["brief","Morning brief","sun"],["spray","Spray check","wind"],["quiz","Quiz","learn"],["disease","Disease risk","leaf"],["insects","Insect timing","bug"],["frost","Frost risk","snow"],["replant","Replant helper","seed"]];
const TOOLK=TOOLS.map(t=>t[0]);
[...TOOLK,"journal","res"].forEach(k=>{if(!VIEWS.includes(k))VIEWS.push(k)});
Object.assign(ES,{"Tools":"Herramientas","Spray check":"Revisión para aplicar","Morning brief":"Resumen de la mañana","Disease risk":"Riesgo de enfermedad","Insect timing":"Fechas de insectos","Frost risk":"Riesgo de helada","Replant helper":"Ayuda para resembrar","Harvest drydown":"Secado para cosecha","Hybrid heat units":"Unidades de calor del híbrido","Go":"Adelante","Caution":"Precaución","Wait":"Esperar","Collapse tools":"Ocultar herramientas","Expand tools":"Mostrar herramientas"});
let TOPEN=store.get("cc_topen",0);
function drawRail(){let r=$("rail");if(!r){r=document.createElement("aside");r.id="rail";r.className="rail";r.setAttribute("aria-label",tr("Tools"));document.body.appendChild(r)}
  const m=S.mode||"month";document.body.classList.toggle("topen",!!TOPEN);
  r.innerHTML=`<button class="rtog" id="rtog" aria-expanded="${!!TOPEN}" title="${tr(TOPEN?"Collapse tools":"Expand tools")}" aria-label="${tr(TOPEN?"Collapse tools":"Expand tools")}">${ico(TOPEN?"chev":"menu",18)}<span>${tr("Tools")}</span></button>
<nav class="rlist">${TOOLS.map(([k,l,i])=>`<button data-mode="${k}" class="rbtn${m==k?" on":""}" aria-current="${m==k}" title="${esc(tr(l))}">${ico(i,18)}<span>${esc(tr(l))}</span></button>`).join("")}</nav>`}
function ensureToolViews(){const vm=document.querySelector(".vmain");if(!vm)return;for(const k of [...TOOLK,"journal","res","srcs"])if(!$("v_"+k)){const d=document.createElement("div");d.id="v_"+k;d.hidden=true;vm.appendChild(d)}}
const thead=(t,sub)=>`<div class="mhead"><h2>${esc(tr(t))}</h2></div>${sub?`<p class="note">${sub}</p>`:""}`;
const LV=[["go","Go"],["cau","Caution"],["wait","Wait"]];

/* ---------- spray check ---------- */
let SPD=0,SPK=null,SPKF=null;
function windAt(k,Y,d){const w=W[k].wind;if(!w||!w.yrs[Y])return{ws:null,wg:null};return{ws:w.yrs[Y].ws[d],wg:w.yrs[Y].wg[d]}}
function sprayDay(k,Y,d){const L=W[k],a=L.yrs[Y];if(!a||a.hi[d]==null)return null;const hi=a.hi[d],lo=a.lo[d],pr=(a.pr[d]||0)/100,pr1=((a.pr[d+1]||0))/100,{ws,wg}=windAt(k,Y,d),R2=[];let lv=0;const add=(l,t,s)=>{R2.push({l,t,s});lv=Math.max(lv,l)};
  if(ws==null)add(1,`No wind record for this day at ${esc(L.wind?L.wind.name:"the nearest airport")}. Check wind at the field before spraying.`,"");
  else if(ws<3)add(1,`Calm air (average ${ws.toFixed(1)} mph). Still air goes with temperature inversions that carry drift a long way; spray mid-day once the wind picks up.`,"unldrift");
  else if(ws<=10)add(0,`Average wind ${ws.toFixed(1)} mph, inside the 3 to 10 mph range for most herbicides.`,"ugadrift");
  else add(2,`Average wind ${ws.toFixed(1)} mph. Above 10 mph: don't spray.`,"unldrift");
  if(wg!=null){if(wg>=25)add(2,`Gusts to ${wg} mph. Drift in gusts is likely all day.`,"claude");else if(wg>=18)add(1,`Gusts to ${wg} mph. Watch the wind and stop if gusts carry spray off target.`,"claude")}
  if(hi>=95)add(1,`High of ${hi}°F. Volatile products (dicamba, 2,4-D) can move as vapor in the upper 80s and 90s; spray early and check the label's temperature limit.`,"unldrift");
  else if(hi>=88)add(1,`High of ${hi}°F. Volatility rises in the upper 80s; spray in the morning if the product is volatile.`,"unldrift");
  else if(hi<50)add(1,`High of only ${hi}°F. Many herbicides work slowly in cool weather.`,"claude");
  else add(0,`High of ${hi}°F: no temperature problem.`,"");
  if(pr>=.1)add(2,`${pr.toFixed(2)} in of rain on the day: wash-off and wet leaves.`,"claude");
  else if(pr1>=.25)add(1,`${pr1.toFixed(2)} in of rain the next day. Check the product's rain-free period.`,"claude");
  else add(0,"No rain on the day or the next day.","");
  if(ws!=null&&ws<5&&hi-lo>=24)add(1,`Big day to night swing (${hi}° / ${lo}°) with light wind: inversion likely at dawn and dusk.`,"unldrift");
  return{k,lv,hi,lo,pr,ws,wg,R:R2}}
function drawSpray(){}/* replaced by a newer version further on */
/* ---------- morning brief ---------- */
function briefRows(){return eachField((f,m)=>{const T=m.T,due=m.occ.filter(o=>!o.chk&&o.d>=T-2&&o.d<=T+1),pi=phaseAt(T),st=pi>=0?m.stages[pi]:null,nx=m.stages.find(s=>!s.endp&&s.med>T),sp=sprayDay(f.loc,m.Y,T),wn=wxNote(T);return{f,m,due,st,nx,sp,wn}})}
function briefText(){return briefRows().map(r=>`${r.f.name} (${r.m.C.name}), ${fmtw(r.m.T)}: ${r.st?r.st.n:"Planted"}. ${r.due.length?"Jobs: "+r.due.map(o=>o.j.t).join(", ")+".":"No jobs due."} Spray: ${r.sp?LV[r.sp.lv][1]:"no data"}.${r.nx?` Next: ${r.nx.n} in about ${r.nx.med-r.m.T} days.`:""}`).join("\n")}
function drawBrief(){const rows=briefRows(),col=l=>["var(--go)","var(--cau)","var(--bad)"][l];
  $("v_brief").innerHTML=`${thead("Morning brief")}<div class="inline" style="margin-bottom:12px"><button class="btn sm" id="brcopy">${ico("copy",14)} ${tr("Copy as text")}</button>${DESK?`<button class="btn sm" id="brnote">${tr("Send to my desktop")}</button>`:""}<span class="note" id="brmsg" aria-live="polite"></span></div>
<div class="brl">${rows.map(r=>`<article class="brc" style="--stc:${r.st?stC(r.m.stages.indexOf(r.st)):PLANT}"><header>${plantSvg(r.m.C.base,r.st?r.st.n:"planting",.6,44)}<div><b>${esc(r.f.name)}</b><small>${esc(tr(r.m.C.name))} · ${fmtw(r.m.T)} · ${esc(tr(r.st?r.st.n:"Planted"))}</small></div>${r.sp?`<span class="spv sm lv${r.sp.lv}" title="Spray check">${ico("wind",12)} ${tr(LV[r.sp.lv][1])}</span>`:""}</header>
<ul>${r.due.length?r.due.map(o=>`<li><span class="kd k-${o.j.k}">${KN[o.j.k]||""}</span> ${esc(o.j.t)}${o.d<r.m.T?` <em class="warn">${tr("overdue")}</em>`:o.d>r.m.T?` <em>${tr("tomorrow")}</em>`:""}</li>`).join(""):`<li class="note">${tr("No jobs due.")}</li>`}${r.wn?`<li>${r.wn.i} ${esc(r.wn.t)}</li>`:""}${(()=>{const b=sprayWeek(r.f.loc,r.m.Y,r.m.T).best;return b?`<li class="brsp">${ico("wind",13)} ${tr("Best day to spray")}: <b>${b.i==0?tr("Today"):fmtw(b.d)}</b> <span class="note">${tr(LV[b.o.lv][1])}${b.o.ws!=null?" · "+Math.round(b.o.ws)+" mph":""}</span></li>`:""})()}${r.nx?`<li class="note">${tr("Next:")} ${esc(tr(r.nx.n))} ${tr("in about")} ${r.nx.med-r.m.T} ${tr("days")}</li>`:""}</ul></article>`).join("")}</div>`}

/* ---------- disease risk (simple weather index) ---------- */
const DZ={peanut:[{n:"Leaf spot",after:30,hot:0},{n:"White mold",after:60,hot:1}],cotton:[{n:"Target spot",stage:/bloom/i,hot:0}],corn:[{n:"Southern rust",stage:/V12|Tassel/i,ga:1,hot:0},{n:"Gray leaf spot",stage:/V12|Tassel/i,ne:1,hot:0}],soybean:[{n:"Frogeye leaf spot",stage:/R1|R3/i,hot:0}],sorghum:[{n:"Anthracnose and grain mold",stage:/Boot|bloom/i,hot:0}]};
function dzIndex(m,d,hot){let wet=0,warm=0;for(let k=d-13;k<=d;k++){const p=m.act.pr[k]||0,lo=m.act.lo[k],hi=m.act.hi[k];if(lo==null)continue;if(p>=5)wet++;if(lo>=65&&(!hot||hi>=88))warm++}return{wet,warm,score:wet*(warm>=7?1.5:warm>=4?1:.5)}}
function drawDisease(){const {m}={m:M},b=M.C.base,ga=M.L.region=="GA",L2=(DZ[b]||[]).filter(x=>!(x.ga&&!ga)&&!(x.ne&&ga));
  const act=x=>{if(x.after!=null)return M.T-M.P>=x.after;const s=M.stages.find(s=>x.stage.test(s.n));return s?M.T>=s.med-7:false};
  const rows=L2.map(x=>{const on=act(x),ix=dzIndex(M,M.T,x.hot),lv=!on?-1:ix.score>=6?2:ix.score>=3?1:0;
    const spark=Array.from({length:30},(_,i)=>dzIndex(M,M.T-29+i,x.hot).score);return{x,on,ix,lv,spark}});
  const col=l=>l<0?"var(--grey)":["var(--go)","var(--cau)","var(--bad)"][l],lab=l=>l<0?"Not yet":["Low","Moderate","High"][l];
  $("v_disease").innerHTML=`${thead("Disease risk",`${esc(M.f.name)}: a simple weather index from the last 14 days at ${esc(M.L.name)}: wet days (0.05 in or more of rain) weighted by warm nights (lows 65°F or above). This is Claude's index, not a validated model. Use it as a nudge to scout, and check UGA Peanut Rx or your state's disease advisories.`)}
<div class="dzl">${rows.length?rows.map(r=>`<div class="dzc" style="--lc:${col(r.lv)}"><div class="dzh"><b>${esc(r.x.n)}</b><span class="spv sm" style="background:${col(r.lv)}">${lab(r.lv)}</span></div><div class="dzn"><span><b>${r.ix.wet}</b> wet days</span><span><b>${r.ix.warm}</b> warm nights</span><span class="note">last 14 days</span></div><svg viewBox="0 0 300 40" class="dzs" aria-label="Index over 30 days">${(()=>{const mx=Math.max(8,...r.spark);return`<path d="M${r.spark.map((v,i)=>(i*10).toFixed(0)+","+(38-v/mx*34).toFixed(1)).join("L")}" class="dzp"/><line x1="0" x2="300" y1="${38-6/mx*34}" y2="${38-6/mx*34}" class="dzt"/>`})()}</svg><p class="note">${r.on?(r.lv>=1?"Weather has favored this disease. Scout the lower canopy this week.":"Weather hasn't favored it lately."):"Not a concern at this crop stage yet."}</p></div>`).join(""):`<p class="note">No disease index for this crop yet.</p>`}</div>`}

/* ---------- insect timing ---------- */
function drawInsects(){const sc=M.occ.filter(o=>o.j.k=="scout"),up=sc.filter(o=>o.d>=M.T).slice(0,8),dd=M.C.jobs.filter(j=>j.ddx);
  const ddc=dd.map(j=>{const x=j.ddx,s0=doy(x.from);let a=0;for(let d=s0;d<=M.T;d++){const h=M.act.hi[d],l=M.act.lo[d];if(h==null)continue;a+=Math.min(x.cap,Math.max(x.base,(h+l)/2))-x.base}const o=M.occ.find(o=>o.j==j);const pc=Math.min(100,a/x.target*100);
    return`<div class="dzc"><div class="dzh"><b>${esc(j.t)}</b><span class="note">${Math.round(a).toLocaleString()} of ${x.target.toLocaleString()} degree days</span></div><div class="sb-prog" style="--stc:var(--wheat)"><i style="width:${pc}%"></i></div><p class="note">Base ${x.base}°F, counted from ${esc(x.from)}. ${o?`Expected around <b>${fmt(o.d)}</b>.`:""} ${srcLink(j.src)}</p></div>`}).join("");
  $("v_insects").innerHTML=`${thead("Insect timing",`${esc(M.f.name)}: degree-day insect models in this pack, and the scouting visits coming up.`)}${ddc||`<p class="note">This pack has no degree-day insect model yet. Its scouting jobs are timed by crop stage.</p>`}
<div class="psec">Scouting ahead</div>${up.length?`<div class="brl">${up.map(o=>`<button class="spfr" data-goto="${o.d}"><i style="background:var(--kc,#3aa)"></i><b>${esc(o.j.t)}${o.wk?" · week "+o.wk:""}</b><span class="note">${fmtw(o.d)}</span>${o.j.thr?`<small>Threshold: ${esc(typeof o.j.thr=="string"?o.j.thr:(o.j.thr.t||o.j.thr.u||""))}</small>`:""}</button>`).join("")}</div>`:`<p class="note">No scouting left this season.</p>`}`}

/* ---------- frost risk ---------- */
function drawFrost(){const ns=M.stages.filter(s=>!s.endp),last=ns.at(-1),ys=M.L.good.map(String);
  const ff=ys.map(y=>{const a=M.L.yrs[y];if(!a)return null;for(let d=200;d<366;d++)if(a.lo[d]!=null&&a.lo[d]<=32)return d;return 400}).filter(x=>x!=null).sort((a,b)=>a-b);
  const sp=ys.map(y=>{const a=M.L.yrs[y];if(!a)return null;let l=null;for(let d=0;d<180;d++)if(a.lo[d]!=null&&a.lo[d]<=32)l=d;return l}).filter(x=>x!=null).sort((a,b)=>a-b);
  const pBefore=d=>ff.filter(x=>x<=d).length/Math.max(1,ff.length),pAfter=d=>sp.filter(x=>x>=d).length/Math.max(1,sp.length),med=a=>a[Math.floor(a.length/2)];
  const pm=pBefore(last.med),pl=pBefore(last.hi),pp=pAfter(M.P),lvl=p=>p>=.3?2:p>=.1?1:0,col=l=>["var(--go)","var(--cau)","var(--bad)"][l];
  const X=d=>(Math.max(0,Math.min(100,(d-60)/(335-60)*100))).toFixed(1)+"%";
  $("v_frost").innerHTML=`${thead("Frost risk",`${esc(M.f.name)} at ${esc(M.L.name)}, using ${ff.length} past seasons of recorded lows (32°F or below).`)}
<div class="frl"><div class="dzc" style="--lc:${col(lvl(pp))}"><div class="dzh"><b>Frost after planting</b><span class="spv sm" style="background:${col(lvl(pp))}">${Math.round(pp*100)}%</span></div><p class="note">Share of past springs with a freeze on or after ${fmt(M.P)}. Last spring freeze, median: ${sp.length?fmt(med(sp)):"none"}.</p></div>
<div class="dzc" style="--lc:${col(lvl(pm))}"><div class="dzh"><b>Freeze before ${esc(last.n)}</b><span class="spv sm" style="background:${col(lvl(pm))}">${Math.round(pm*100)}%</span></div><p class="note">Most likely ${esc(last.n)}: ${fmt(last.med)}. First fall freeze, median: ${ff.length?fmt(med(ff)):"none"}. If it comes late (${fmt(last.hi)}), the chance is ${Math.round(pl*100)}%.</p></div></div>
<div class="frbar" role="img" aria-label="Freeze dates and crop season"><div class="frs" style="left:${X(M.P)};width:calc(${X(last.med)} - ${X(M.P)})"><span>Season</span></div>${sp.map(d=>`<i class="frd sp" style="left:${X(d)}"></i>`).join("")}${ff.filter(d=>d<366).map(d=>`<i class="frd" style="left:${X(d)}"></i>`).join("")}${["03-01","05-01","07-01","09-01","11-01"].map(s=>`<span class="frt" style="left:${X(doy(s))}">${fmt(doy(s))}</span>`).join("")}</div><p class="note">Each tick is one past year's last spring freeze (left) or first fall freeze (right).</p>`}

/* ---------- replant helper ---------- */
let RP={stand:"",target:"",date:""};
const RPT={corn:[30000,"plants per acre"],cotton:[2,"plants per foot of row"],peanut:[4,"plants per foot of row"],soybean:[100000,"plants per acre"],sorghum:[60000,"plants per acre"]};
function drawReplant(){const b=M.C.base,t=RPT[b]||[1,""];if(!RP.target||RP.f!=M.f.id){RP={f:M.f.id,stand:"",target:t[0],date:iso(Math.min(M.T+7,doy(M.C.plant.to)+14))}}
  const pct=RP.stand&&RP.target?RP.stand/RP.target:null;let cmp="";
  if(RP.date&&validPlant(RP.date)){const tmp={...M.f,id:"__rp",plant:RP.date};fields.push(tmp);const X=cmpModel("__rp");fields.pop();model();const a=M.stages.filter(s=>!s.endp),b2=X?X.ns:[];
    if(X)cmp=`<div class="psec">If you replant on ${fmt(fromIso(RP.date))}</div><div class="tscroll"><table class="tbl cmpt"><thead><tr><th>Stage</th><th>Current stand</th><th>Replanted</th><th>Change</th></tr></thead><tbody>${a.map(s=>{const z=b2.find(x=>x.n==s.n);return`<tr><th>${esc(s.n)}</th><td>${fmt(s.med)}</td><td>${z?fmt(z.med):"–"}</td><td>${z?`+${z.med-s.med} days`:""}</td></tr>`}).join("")}</tbody></table></div><p class="note">The replanted dates use the same station's weather, so they show how much later every job and harvest would fall. ${fromIso(RP.date)>doy(M.C.plant.to)?`<b class="warn">That date is after the recommended planting window (${esc(M.C.plant.label)}).</b>`:""}</p>`}
  $("v_replant").innerHTML=`${thead("Replant helper",`Enter your stand count for ${esc(M.f.name)}. A thin but even stand often yields close to a full one, so compare the yield you'd keep against the later calendar below. Check your state guide's replant table before deciding.`)}
<form class="form rpf" id="rpf"><div class="two"><label>Stand you counted (${esc(t[1])})<input type="number" name="stand" min="0" step="any" value="${esc(RP.stand)}"></label><label>Target stand<input type="number" name="target" min="0" step="any" value="${esc(RP.target)}"></label></div><label>Possible replant date<input type="date" name="date" value="${esc(RP.date)}"></label></form>
${pct!=null?`<div class="dzc" style="--lc:${pct>=.75?"var(--go)":pct>=.5?"var(--cau)":"var(--bad)"}"><div class="dzh"><b>${Math.round(pct*100)}% of target</b></div><p class="note">${pct>=.75?"Usually not worth replanting at this stand if it's even (Claude's rule of thumb).":pct>=.5?"Borderline. Check for gaps and weigh the later dates below.":"Thin stand. Replanting may pay if the date is still in the window."}</p></div>`:""}${cmp}`}

const TOOLDV={res:()=>drawRes(),quiz:()=>drawQuizTool(),journal:()=>drawJournal(),spray:drawSpray,brief:drawBrief,disease:drawDisease,insects:drawInsects,frost:drawFrost,replant:drawReplant};
function toolEvents(){
  document.addEventListener("click",e=>{const t=e.target;
    if(t.closest("#rtog")){TOPEN=TOPEN?0:1;store.set("cc_topen",TOPEN);drawRail();return}
    const sd=t.closest("[data-spd]");if(sd){SPD=+sd.dataset.spd;drawSpray();return}
    const sk=t.closest("[data-spk]");if(sk){SPK=sk.dataset.spk;drawSpray();const c=document.querySelector(".spcard");if(c&&innerWidth<1000)c.scrollIntoView({behavior:"smooth",block:"nearest"});return}
    if(t.closest("#brcopy")){const x=briefText();(navigator.clipboard?navigator.clipboard.writeText(x):Promise.reject()).then(()=>{$("brmsg").textContent="Copied."}).catch(()=>{$("brmsg").textContent="Copy was blocked."});return}
    if(t.closest("#brnote")&&DESK){DESK.notification.show({body:briefText().slice(0,300)}).then(()=>{$("brmsg").textContent="Sent."}).catch(()=>{$("brmsg").textContent="Couldn't send."});return}
    if(t.id=="hybclr"){delete M.f.gddbl;delete M.f.hyb;save();render();return}
  },true);
  document.addEventListener("change",e=>{const fm=e.target.form;if(fm&&fm.id=="rpf"){RP.stand=fm.elements.stand.value;RP.target=fm.elements.target.value;RP.date=fm.elements.date.value;drawReplant()}},true);
  document.addEventListener("keydown",e=>{const k=e.target.closest&&e.target.closest("[data-spk]");if(k&&(e.key=="Enter"||e.key==" ")){e.preventDefault();k.click()}});
  document.addEventListener("keydown",e=>{if((e.key=="Enter")&&e.target.closest&&e.target.closest("#rpf"))e.preventDefault()},true)}
