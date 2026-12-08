/* ---------- user IDs (no password) and the shared calendar cache, both kept by the worker ----------
   A user ID is the key to a person's fields: type it on any device to open the same calendar.
   Built calendars are shared by crop + variety + place (0.5° grid), so the next person nearby gets one at once. */
const UIDOK=s=>/^[a-z0-9][a-z0-9_-]{2,31}$/.test(s);
const idOn=()=>AI.mode=="worker"&&/^https:\/\//.test(AI.worker||"");
async function idPost(path,body,ms){const r=await fetch(AI.worker.replace(/\/$/,"")+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(ms||20000)});
  const d=await r.json().catch(()=>({}));return{ok:r.ok,status:r.status,d}}
let MYID=store.get("cc_uid",null),IDST="";
function idData(){const o=JSON.parse(snapshot());o.cc_wxlist=store.get("cc_wxlist",[]);return o}
let idT=null,idLast="";
function idSaveSoon(){if(!MYID||!idOn())return;clearTimeout(idT);idT=setTimeout(async()=>{const data=idData(),s=JSON.stringify(data);if(s===idLast)return;
  IDST="saving";paintId();try{const x=await idPost("/user/save",{id:MYID,data},30000);if(x.ok){idLast=s;store.set("cc_uat",x.d.at||Date.now());IDST="saved"}else IDST="error"}catch(e){IDST="error"}paintId()},4000)}
{const _ss=syncSoon;syncSoon=function(){_ss.apply(this,arguments);idSaveSoon()}}
/* put a saved calendar into this browser: fetch weather for its places first, then reload */
async function idApply(data,at){for(const x of (Array.isArray(data.cc_wxlist)?data.cc_wxlist:[]))if(x&&x.k&&!store.get("cc_wx_"+x.k,null))try{await wxEnsure(x.lat,x.lon,x.name)}catch(e){}
  if(Array.isArray(data.cc_wxlist)){const have=new Set(WXL.map(x=>x.k));data.cc_wxlist.forEach(x=>{if(x&&x.k&&!have.has(x.k))WXL.push(x)});store.set("cc_wxlist",WXL)}
  for(const k of SKEYS){if(data[k]!=null)store.set(k,data[k]);else try{localStorage.removeItem(k)}catch(e){}}
  store.set("cc_uat",at||Date.now());store.set("cc_at",at||Date.now());location.reload()}
function idSignOut(){for(const k of [...SKEYS,"cc_uid","cc_uat","cc_at","cc_fid"])try{localStorage.removeItem(k)}catch(e){}store.set("cc_uskip",0);location.reload()}

/* ---------- the ID screen ---------- */
let IDM=null;
const idSuggest=()=>{const a=["maize","wheat","rice","soy","cotton","sorghum","millet","bean","field","harvest","sprout","seed"],b=["plot","row","acre","farm","crop","leaf","root","plant"];
  return a[Math.random()*a.length|0]+"-"+b[Math.random()*b.length|0]+"-"+(100+Math.random()*900|0)};
function idOpen(mode){IDM={mode:mode||"new",id:mode=="have"?"":idSuggest(),st:"",msg:"",sug:[]};$("idm").hidden=false;drawId();if(IDM.mode=="new")idCheck()}
function idClose(){$("idm").hidden=true;IDM=null}
function drawId(){const z=IDM,c=$("idmc");if(!z)return;
  if(z.mode=="done"){c.innerHTML=`<h2>${tr("This is your calendar ID")}</h2>
<div class="idbig" id="idbig">${esc(z.id)}</div><button class="btn sm" id="idcopy">${tr("Copy")}</button>
<p class="idwarn"><b>${tr("Please remember this ID or write it down.")}</b> ${tr("It is your unique ID to view your calendar. Type it on any phone or computer to open your fields again. There's no password, so keep it to yourself.")}</p>
<div class="idact"><button class="btn pri" id="idok">${tr("I've saved my ID")}</button></div>`;return}
  const nw=z.mode=="new";
  c.innerHTML=`<h2>${tr("Save your calendar with a user ID")}</h2>
<p class="note">${tr("No password and no email. Your user ID opens your calendar on any device.")}</p>
<div class="idtabs" role="tablist"><button role="tab" aria-selected="${nw}" data-idm="new">${tr("I'm new")}</button><button role="tab" aria-selected="${!nw}" data-idm="have">${tr("I already have an ID")}</button></div>
<label class="idlbl">${nw?tr("Pick a user ID"):tr("Your user ID")}<input id="idin" value="${esc(z.id)}" maxlength="32" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${nw?"maize-plot-482":tr("type your ID")}"></label>
<div class="idmsg ${z.st}" aria-live="polite">${esc(z.msg)}${z.sug.length?`<div class="idsug">${z.sug.map(s=>`<button class="chip" data-idsug="${esc(s)}">${esc(s)}</button>`).join("")}</div>`:""}</div>
${nw?`<p class="note">${tr("Letters, numbers, - or _ (3 to 32). Anyone who knows an ID can open it, so pick one that's hard to guess.")}</p>`:""}
<div class="idact"><button class="lnk" id="idskip">${tr("Skip, keep it in this browser only")}</button><button class="btn pri" id="idgo" ${z.busy?"disabled":""}>${z.busy?tr("One moment…"):nw?tr("Create my ID"):tr("Open my calendar")}</button></div>`}
let idCT=null;
async function idCheck(){const z=IDM;if(!z||z.mode!="new")return;const id=z.id;
  if(!UIDOK(id)){z.st=id?"bad":"";z.msg=id?tr("Use 3 to 32 letters, numbers, - or _, starting with a letter or number."):"";z.sug=[];paintIdMsg();return}
  try{const x=await idPost("/user/check",{id});if(IDM!==z||z.id!==id)return;
    if(!x.ok){z.st="bad";z.msg=x.d.error||tr("Couldn't check the ID.");z.sug=[]}
    else if(x.d.free){z.st="ok";z.msg="✓ "+tr("Available");z.sug=[]}
    else{z.st="bad";z.msg=tr("That ID is taken. Try one of these:");z.sug=x.d.suggest||[]}}
  catch(e){z.st="bad";z.msg=tr("Can't reach the server. Check your connection.");z.sug=[]}paintIdMsg()}
function paintIdMsg(){const z=IDM,m=document.querySelector("#idmc .idmsg");if(!z||!m)return;m.className="idmsg "+z.st;
  m.innerHTML=esc(z.msg)+(z.sug.length?`<div class="idsug">${z.sug.map(s=>`<button class="chip" data-idsug="${esc(s)}">${esc(s)}</button>`).join("")}</div>`:"")}
async function idGo(){const z=IDM;const id=z.id.trim().toLowerCase();if(!UIDOK(id)){z.st="bad";z.msg=tr("Use 3 to 32 letters, numbers, - or _, starting with a letter or number.");paintIdMsg();return}
  z.busy=1;drawId();
  try{if(z.mode=="new"){const x=await idPost("/user/create",{id});
      if(x.status==409){z.busy=0;z.st="bad";z.msg=tr("That ID is taken. Try one of these:");z.sug=x.d.suggest||[];drawId();return}
      if(!x.ok)throw new Error(x.d.error||("HTTP "+x.status));
      MYID=id;store.set("cc_uid",id);idLast="";idSaveSoon();clearTimeout(idT);
      await idPost("/user/save",{id,data:idData()},30000).then(r=>{if(r.ok){store.set("cc_uat",r.d.at||Date.now());IDST="saved"}}).catch(()=>{});
      z.busy=0;z.mode="done";z.id=id;drawId();paintId()}
    else{const x=await idPost("/user/load",{id},30000);
      if(x.status==404){z.busy=0;z.st="bad";z.msg=tr("No calendar is saved under that ID. Check the spelling.");z.sug=[];drawId();return}
      if(!x.ok)throw new Error(x.d.error||("HTTP "+x.status));
      store.set("cc_uid",id);z.msg=tr("Loading your calendar…");z.st="ok";paintIdMsg();await idApply(x.d.data||{},x.d.at)}}
  catch(e){z.busy=0;z.st="bad";z.msg=String(e.message||e).slice(0,200);drawId()}}
{const m=document.createElement("div");m.className="idm";m.id="idm";m.hidden=true;m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-label","User ID");m.innerHTML=`<div class="idmc" id="idmc"></div>`;document.body.appendChild(m);
  m.addEventListener("click",e=>{const t=e.target.closest("button");if(!t||!IDM)return;
    if(t.dataset.idm){IDM={mode:t.dataset.idm,id:t.dataset.idm=="new"?idSuggest():"",st:"",msg:"",sug:[]};drawId();if(IDM.mode=="new")idCheck();setTimeout(()=>{const i=$("idin");if(i)i.focus()},30)}
    else if(t.dataset.idsug){IDM.id=t.dataset.idsug;$("idin").value=IDM.id;IDM.sug=[];idCheck()}
    else if(t.id=="idgo")idGo();
    else if(t.id=="idskip"){store.set("cc_uskip",1);idClose()}
    else if(t.id=="idok")idClose();
    else if(t.id=="idcopy"){navigator.clipboard&&navigator.clipboard.writeText(IDM.id).then(()=>{t.textContent=tr("Copied")}).catch(()=>{})}});
  m.addEventListener("input",e=>{if(e.target.id!="idin"||!IDM)return;IDM.id=e.target.value.trim().toLowerCase();clearTimeout(idCT);idCT=setTimeout(idCheck,350)});
  m.addEventListener("keydown",e=>{if(e.key=="Enter"&&e.target.id=="idin")idGo()})}

/* ---------- the ID chip in the top bar ---------- */
{const dot=$("syncdot");if(dot){const w=document.createElement("details");w.className="setw idw";w.id="idw";w.innerHTML=`<summary class="idchip" id="idchip"></summary><div class="setm idmenu" id="idmenu"></div>`;dot.after(w)}}
function paintId(){const c=$("idchip"),m=$("idmenu"),w=$("idw");if(!c||!w)return;w.hidden=!idOn();
  if(!MYID){c.innerHTML=`<span>${tr("Save with an ID")}</span>`;c.title=tr("Keep your calendar under a user ID and open it on any device");m.innerHTML=`<p class="note">${tr("Right now your calendar is saved in this browser only.")}</p><button class="btn sm pri" data-ida="new">${tr("Create a user ID")}</button> <button class="btn sm" data-ida="have">${tr("I already have an ID")}</button>`;return}
  c.innerHTML=`<span class="iddot" data-s="${IDST}"></span><span>${esc(MYID)}</span>`;c.title=tr("Your user ID")+": "+MYID;
  m.innerHTML=`<div class="note">${tr("Your user ID")}</div><div class="idbig sm">${esc(MYID)}</div>
<p class="note">${tr("Remember this ID: it's your unique ID to view your calendar on any device.")} ${IDST=="error"?tr("Last save failed; it will try again."):IDST=="saving"?tr("Saving…"):store.get("cc_uat",0)?tr("Saved")+" "+new Date(store.get("cc_uat",0)).toLocaleString()+".":""}</p>
<div class="inline"><button class="btn sm" data-ida="copy">${tr("Copy ID")}</button><button class="btn sm" data-ida="out">${tr("Sign out on this browser")}</button></div>`}
document.addEventListener("click",e=>{const t=e.target.closest("[data-ida]");if(!t)return;const a=t.dataset.ida;
  if(a=="new"||a=="have"){$("idw").open=false;idOpen(a)}
  else if(a=="copy"){navigator.clipboard&&navigator.clipboard.writeText(MYID).then(()=>{t.textContent=tr("Copied")}).catch(()=>{})}
  else if(a=="out"){if(t.dataset.sure){idSignOut();return}t.dataset.sure=1;t.textContent=tr("Tap again: your fields stay saved under")+" "+MYID}});

/* ---------- on start: load newer data saved from another device, or ask for an ID once ---------- */
async function idStart(){paintId();if(!idOn())return;
  if(MYID){try{const x=await idPost("/user/load",{id:MYID},30000);
      if(x.ok){const at=x.d.at||0;if(at>store.get("cc_uat",0)+1000&&x.d.data&&Object.keys(x.d.data).length){await idApply(x.d.data,at);return}
        idLast=JSON.stringify(x.d.data||{});IDST="saved";idSaveSoon()}
      else if(x.status==404){IDST="error"}}catch(e){IDST="error"}paintId();return}
  if(!store.get("cc_uskip",0))setTimeout(()=>idOpen("new"),400)}
setTimeout(idStart,0);

/* ---------- shared calendar cache ---------- */
function cacheKey(crop,variety,loc){const L=W[loc];if(!L||L.lat==null)return null;const r=v=>(Math.round(v*2)/2).toFixed(1);
  return["v3",String(crop).trim().toLowerCase(),String(variety||"").trim().toLowerCase(),r(L.lat),r(L.lon)].join("|")}
async function cacheGet(crop,variety,loc){const key=cacheKey(crop,variety,loc);if(!key||!idOn())return null;
  try{const x=await idPost("/cache/get",{key},10000);if(!x.ok||!x.d.hit||!x.d.pack||!x.d.pack.pk||!x.d.pack.C)return null;
    const L=W[loc],k="w_"+String(crop).toLowerCase().replace(/[^a-z0-9]+/g,"").slice(0,12)+"_"+Date.now().toString(36);const C=JSON.parse(JSON.stringify(x.d.pack.C).split(x.d.pack.pk).join(k));
    if(!C.stages||!C.stages.length)return null;
    C.place=loc;C.name=`${String(C.name||crop).replace(/\s*\(.*\)$/,"")} (${L.name.split(",")[0]})`;C.made={...(C.made||{}),quick:false,cached:Date.now()};
    packs[k]=C;mergePacks();save2();return k}catch(e){return null}}
async function cachePut(pk,C0){const C=C0||packs[pk];if(!C||!C.place||!C.made||C.made.quick||leafBad(C)||anchorBad(C))return;const key=cacheKey(C.crop||C.name,C.variety||"",C.place);if(!key||!idOn())return;
  try{await idPost("/cache/put",{key,pack:{pk,C}},15000)}catch(e){}}
{const _wp=wzPlan;wzPlan=async function(){const z=WZ;if(!z||!z.loc||!z.ct||!z.ct.trim())return _wp.apply(this,arguments);
  const have=Object.entries(R.crops).find(([k,C])=>C.place==z.loc&&C.crop&&C.crop.toLowerCase()==z.ct.trim().toLowerCase()&&(C.variety||"")==(z.vr||"").trim());
  if(!have&&idOn()){z.busy=tr("Looking for a calendar already built near here…");z.err="";drawWiz();
    const k=await cacheGet(z.ct.trim(),(z.vr||"").trim(),z.loc);if(WZ!==z)return;
    if(k){z.busy="";z.crop=k;z.plant="";z.i=2;drawWiz();return}z.busy=""}
  return _wp.apply(this,arguments)}}
{const _rb=rebuildPack;rebuildPack=async function(pk){const ok=await _rb.apply(this,arguments);if(ok)cachePut(pk,REFINE&&REFINE.pk==pk&&REFINE.next||null);return ok}}
{const d=$("syncdot");if(d&&idOn())d.hidden=true}
