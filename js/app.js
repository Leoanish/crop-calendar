/* Crop Calendar · app.js · Startup: event wiring and data loading. */
function drawSecs(){$("secs").innerHTML=Object.entries(SECS).map(([k,v])=>`<button data-sec="${k}" role="tab" title="${esc(tr(v.l))}">${ico(v.i,16)}<span>${esc(tr(v.l))}</span></button>`).join("");drawNav()}
function boot(){useLangTable();LASTS=snapshot();if(S.mode=="records")S.mode="journal";const hm=location.hash.slice(1);if(hm=="records")S.mode="journal";else if(VIEWS.includes(hm))S.mode=hm;else if(innerWidth<700)S.mode="week";
  $("lens").value=LENS;document.body.dataset.lens=LENS;applyTheme();try{matchMedia("(prefers-color-scheme: dark)").addEventListener("change",applyTheme)}catch(e){}
  shell();ensureToolViews();fieldOpts();drawSecs();applyLang();wizEvents();toolEvents();polishEvents();plusEvents();resEvents();drawRail();drawSettings();{const tp=document.querySelector(".top"),sh=()=>document.body.style.setProperty("--toph",tp.offsetHeight+"px");sh();new ResizeObserver(sh).observe(tp)}
  $("n_loc").innerHTML=locOpts();$("n_crop").innerHTML=cropOpts(W[$("n_loc").value].region);
  $("field").onchange=e=>{S.pop=0;NWS=null;QUIZ=null;NDVI=null;YOY=null;S.fid=e.target.value;S.t=null;S.view=null;S.day=null;S.wk=null;render()};
  $("editf").onclick=()=>{$("ebody").innerHTML=sideBody("field");$("f_loc").value=M.f.loc;$("f_crop").innerHTML=cropOpts(W[M.f.loc].region);$("f_crop").value=M.f.crop;$("esheet").hidden=false};$("eclose").onclick=()=>{$("esheet").hidden=true};$("esheet").onclick=e=>{if(e.target.id=="esheet")$("esheet").hidden=true};
  QADD=()=>{$("sheet").hidden=false;$("n_name").value="";$("n_name").focus()};$("addf").onclick=()=>wizOpen();
  $("n_cancel").onclick=()=>{$("sheet").hidden=true};
  $("sheet").onclick=e=>{if(e.target.id=="sheet")$("sheet").hidden=true};
  $("nform").onsubmit=e=>{e.preventDefault();const p=$("n_plant").value;if(!validPlant(p)){$("n_plant").setCustomValidity("Pick a date from March to July, 2024 to 2026.");$("n_plant").reportValidity();return}$("n_plant").setCustomValidity("");const id="f"+Date.now();fields.push({id,name:$("n_name").value.trim()||"My field",crop:pickCrop($("n_crop").value,$("n_loc").value),loc:$("n_loc").value,plant:p,acres:+$("n_acres").value||null,mat:$("n_mat").value,soil:$("n_soil").value});S.fid=id;S.t=null;S.view=null;S.day=null;S.wk=null;$("sheet").hidden=true;fieldOpts();render()};
  const step=k=>{S.pop=0;S.t=Math.max(0,Math.min(+$("tday").max,S.t+k));S.view=null;S.day=null;S.wk=null;render()};$("tback").onclick=()=>step(-7);$("tfwd").onclick=()=>step(7);
  document.addEventListener("keydown",e=>{const rb=e.target.closest&&e.target.closest('[role=button][data-day]');if(rb&&(e.key=="Enter"||e.key==" ")){e.preventDefault();rb.click();return}if(e.key=="Escape"){if(!$("onb").hidden)onb(-1);($("morem")||{}).open=false;$("qres").hidden=true;$("esheet").hidden=true;$("sheet").hidden=true;if(S.pop){S.pop=0;drawPop(false)}}});
  document.addEventListener("submit",e=>{
    const fm=e.target;
    if(fm.id=="fform"){e.preventDefault();const p=$("f_plant").value;if(!validPlant(p,$("f_loc").value)){$("fsaved").textContent="Planting date must be March to July, 2024 to 2026.";return}const f=F();const nl=$("f_loc").value,nc=pickCrop($("f_crop").value,nl);const ch=f.plant!=p||f.loc!=nl||f.crop!=nc||(f.mat||"mid")!=$("f_mat").value;Object.assign(f,{name:$("f_name").value.trim()||f.name,crop:nc,loc:nl,plant:p,acres:+$("f_acres").value||null,mat:$("f_mat").value});if(ch){S.t=null;S.view=null;S.day=null}fieldOpts();render();$("esheet").hidden=true}
    else if(fm.dataset.obs!=null){e.preventDefault();const n=fm.elements.s.value;(obs[M.f.id]=obs[M.f.id]||{})[n]=fm.dataset.obs;render()}
    else if(fm.dataset.rec!=null){e.preventDefault();const o=M.occ[+fm.dataset.rec];if(o){const E=fm.elements;(recs[M.f.id]=recs[M.f.id]||[]).push({id:"r"+Date.now(),key:o.key,d:iso(o.d),job:o.j.t+(o.wk?" "+o.wk:""),p:E.p.value.trim(),r:E.r.value.trim(),u:E.u.value,c:E.c.value?+E.c.value:null});render()}}
    else if(fm.id=="costf"){e.preventDefault();const E=fm.elements;if(!E.d.value||!E.a.value)return;(costs[M.f.id]=costs[M.f.id]||[]).push({id:"c"+Date.now(),d:E.d.value,cat:E.cat.value,item:E.it.value.trim(),a:+E.a.value});render()}
    else if(fm.id=="plotf"){e.preventDefault();const E=fm.elements;TR().plots.push({id:"p"+Date.now(),name:E.name.value.trim(),trt:E.trt.value.trim(),rep:E.rep.value});save();drawTrials();$("plotf").elements.name.focus()}
    else if(fm.id=="colf"){e.preventDefault();const E=fm.elements;TR().cols.push({id:"k"+Date.now(),d:E.d.value||iso(M.T),v:E.v.value.trim()});save();drawTrials()}
    else if(fm.id=="impf"){e.preventDefault();runImport(new FormData(fm))}
    else if(fm.dataset.slog!=null){e.preventDefault();const o=M.occ[+fm.dataset.slog];if(o){const v=parseFloat(fm.elements.v.value),n=fm.elements.n.value.trim();const r=judge(o.j.thr,isNaN(v)?null:v);scout[o.key]={v:isNaN(v)?null:v,n,at:fmt(M.T),...r};done[o.key]=iso(M.T);render()}}
    else if(fm.id=="newtask"){e.preventDefault();const t=$("nt_t").value.trim(),d=$("nt_d").value;if(!t||!d||d.slice(0,4)!=M.Y)return;(mytasks[M.f.id]=mytasks[M.f.id]||[]).push({id:"t"+Date.now(),d,t,done:false});render()}
    else if(fm.dataset.addtask!=null){e.preventDefault();const t=$("addt").value.trim();if(!t)return;(mytasks[M.f.id]=mytasks[M.f.id]||[]).push({id:"t"+Date.now(),d:iso(+fm.dataset.addtask),t,done:false});render()}
  });
  document.addEventListener("change",e=>{const t=e.target,ds=t.dataset||{};
    if(t.id=="f_loc"||t.id=="n_loc"){const sel=$(t.id=="f_loc"?"f_crop":"n_crop"),cur=sel.value;sel.innerHTML=cropOpts(W[t.value].region);sel.value=pickCrop(cur,t.value);if(t.id=="n_loc")$("n_plant").value="2026-"+R.crops[sel.value].plant.default;return}
    if(ds.rvn){const [k,...r]=ds.rvn.split("|"),i=r.join("|");const v=(review[k]||{})[i];if(v){v.n=t.value.trim().slice(0,300);save()}return}
    if(t.id=="acres"){M.f.acres=+t.value||null;save();drawRecords();return}
    if(ds.photo!=null&&t.files&&t.files[0]){const k=ds.photo;$("phmsg").textContent="Adding photo…";addPhoto(t.files[0],k).then(()=>{drawPop(false)}).catch(()=>{const m=$("phmsg");if(m)m.textContent="Couldn't add that photo. Try a smaller one."});return}
    if(t.id=="restore"&&t.files&&t.files[0]){t.files[0].text().then(x=>{const o=JSON.parse(x);for(const k of SKEYS)if(o[k]!=null)store.set(k,o[k]);location.reload()}).catch(()=>{$("bkmsg").textContent="That file isn't a Crop Calendar backup."});return}
    if(t.id=="remind"){store.set("cc_remind",t.checked?1:0);if(t.checked&&DESK)DESK.notification.show({body:"Morning reminders are on. You'll get the day's jobs at 7 AM."}).catch(()=>{});return}
    if(t.id=="cmpa"||t.id=="cmpb"){CMP[t.id=="cmpa"?"a":"b"]=t.value;drawCompareFields();return}
    if(t.id=="f_soil"){M.f.soil=t.value;save();render();return}
    if(t.id=="lens"){LENS=t.value;store.set("cc_lens",LENS);document.body.dataset.lens=LENS;drawView();return}
    if(t.id=="n_crop"){$("n_plant").value="2026-"+R.crops[t.value].plant.default;return}
    if(ds.chk!=null){const o=M.occ[+ds.chk];if(o){if(t.checked)done[o.key]=iso(M.T);else delete done[o.key];render()}}
    else if(ds.mychk!=null){const x=(mytasks[M.f.id]||[]).find(k=>k.id==ds.mychk);if(x){x.done=t.checked;render()}}
    else if(ds.move!=null){const o=M.occ[+ds.move];if(o&&t.value&&t.value.slice(0,4)==M.Y){moved[o.key]=t.value;S.day=fromIso(t.value);S.view=md(S.day).getUTCMonth();render()}}
  });
  document.addEventListener("input",e=>{const t=e.target;if(t.id=="q"){drawSearch();return}if(t.dataset&&t.dataset.tv){TR().vals[t.dataset.tv]=t.value;save();clearTimeout(window._tvT);window._tvT=setTimeout(()=>{const a=document.activeElement&&document.activeElement.dataset.tv;drawTrials();if(a){const el=document.querySelector(`[data-tv="${a}"]`);if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}}},900);return}if(t.dataset&&t.dataset.note){const n=(notes[M.f.id]=notes[M.f.id]||{});if(t.value.trim())n[t.dataset.note]=t.value;else delete n[t.dataset.note];save();$("nsaved").textContent="Saved."}});
  document.addEventListener("click",e=>{
    if(e.target.closest("#drawer")&&!e.target.closest("[data-pday],[data-close]")){}else{const c=e.target.closest("[data-day]");if(c){const same=S.pop&&S.day==+c.dataset.day;S.day=+c.dataset.day;S.pop=1;if((S.mode||"month")=="month")drawMonth();if(!same){$("drawer").classList.remove("on");drawPop(true)}return}}
    const pd=e.target.closest("[data-pday]");if(pd){const nd=Math.max(0,Math.min(M.END,S.day+ +pd.dataset.pday));S.day=nd;if((S.mode||"month")=="month"){S.view=md(nd).getUTCMonth();drawMonth()}drawPop(false);const pin=$("drawer").querySelector(".pin");if(pin&&pin.animate)pin.animate([{opacity:0,transform:`translateX(${+pd.dataset.pday*14}px)`},{opacity:1,transform:"none"}],{duration:220,easing:"ease-out"});return}
    if(!e.target.closest(".qbox"))$("qres").hidden=true;if(!e.target.closest("#morem"))($("morem")||{}).open=false;
    const ob2=e.target.closest("[data-onb]");if(ob2){onb(ob2.dataset.onb=="next"?ONI+1:-1);return}
    if(e.target.id=="help"){($("morem")||{}).open=false;onb(0);return}
    const sc2=e.target.closest("[data-sec]");if(sc2){const k=sc2.dataset.sec;S.mode=SECLAST[k]||SECS[k].m[0][0];S.pop=0;go(drawView);return}
    const vm=e.target.closest("[data-mode]");if(vm){S.mode=vm.dataset.mode;S.pop=0;go(drawView);return}
    const nr=e.target.closest("[data-near]");if(nr){const p=nr.dataset.near;pickNear($(p+"_ll").value,p+"_loc",p+"_crop",p+"_nearmsg");return}
    const ge=e.target.closest("[data-geo]");if(ge){const p=ge.dataset.geo;if(!navigator.geolocation){$(p+"_nearmsg").textContent="Location isn't available here. Type latitude and longitude instead.";return}$(p+"_nearmsg").textContent="Finding you…";navigator.geolocation.getCurrentPosition(pos=>{$(p+"_ll").value=pos.coords.latitude.toFixed(4)+", "+pos.coords.longitude.toFixed(4);pickNear($(p+"_ll").value,p+"_loc",p+"_crop",p+"_nearmsg")},()=>{$(p+"_nearmsg").textContent="Location was blocked here. Type latitude and longitude instead."},{timeout:8000});return}
    const uo=e.target.closest("[data-unobs]");if(uo){delete (obs[M.f.id]||{})[uo.dataset.unobs];render();return}
    const dr=e.target.closest("[data-delrec]");if(dr){recs[M.f.id]=(recs[M.f.id]||[]).filter(x=>x.id!=dr.dataset.delrec);render();return}
    const dc=e.target.closest("[data-delcost]");if(dc){costs[M.f.id]=(costs[M.f.id]||[]).filter(x=>x.id!=dc.dataset.delcost);render();return}
    const dp=e.target.closest("[data-delplot]");if(dp){const t=TR();t.plots=t.plots.filter(x=>x.id!=dp.dataset.delplot);save();drawTrials();return}
    const dk=e.target.closest("[data-delcol]");if(dk){const t=TR();t.cols=t.cols.filter(x=>x.id!=dk.dataset.delcol);save();drawTrials();return}
    const ph=e.target.closest("[data-ph]");if(ph){ph.classList.toggle("big");return}
    if(e.target.id=="exrec"){const r=recs[M.f.id]||[],c=costs[M.f.id]||[];saveFile(`${M.f.name.replace(/[^\w-]+/g,"_")}_records.csv`,csv([["type","date","job or category","product or item","rate","unit","dollars per acre"],...r.map(x=>["application",x.d,x.job,x.p,x.r,x.u,x.c]),...c.map(x=>["cost",x.d,x.cat,x.item,"","",x.a])]),"text/csv").then(ok=>{$("exmsg").textContent=ok?"Downloaded.":"Download was declined."});return}
    if(e.target.id=="exics"){saveFile(`${M.f.name.replace(/[^\w-]+/g,"_")}_jobs.ics`,icsFor(),"text/calendar").then(ok=>{$("exmsg").textContent=ok?"Downloaded. Open it to add the jobs to your calendar.":"Download was declined."});return}
    if(e.target.id=="extr"){saveFile(`${M.f.name.replace(/[^\w-]+/g,"_")}_trial.csv`,trialsCsv(),"text/csv");return}
    if(e.target.id=="backup"){saveFile("crop-calendar-backup.json",snapshot(),"application/json").then(ok=>{$("bkmsg").textContent=ok?"Downloaded.":"Download was declined."});return}
    if(e.target.id=="quiz"){QUIZ=makeQuiz();drawLearn();return}
    const qa=e.target.closest("[data-qa]");if(qa&&QUIZ){const q=QUIZ[+qa.dataset.qa];if(q.pick==null){q.pick=qa.dataset.qv;if(QUIZ.every(x=>x.pick!=null)){const n=QUIZ.filter(x=>x.pick==x.a).length,b=qz[M.f.crop];if(!b||n>=b.best)qz[M.f.crop]={best:n,n:QUIZ.length};save()}drawLearn()}return}
    const pv=e.target.closest("[data-pv]");if(pv){PV=PV==pv.dataset.pv?null:pv.dataset.pv;drawPacks();return}
    const rv=e.target.closest("[data-rv]");if(rv){const k=rv.dataset.rv,i=rv.dataset.rvi,st=rv.dataset.rvs,cur=(review[k]=review[k]||{})[i]||{};review[k][i]=cur.s==st?{}:{s:st,n:st=="flag"?(cur.n||""):"",at:new Date().toISOString().slice(0,10)};save();drawPacks();if(st=="flag"&&cur.s!="flag"){const el=document.querySelector(`[data-rvn="${k}|${i}"]`);if(el)el.focus()}return}
    const rx=e.target.closest("[data-rvx]");if(rx){const k=rx.dataset.rvx,rv2=review[k]||{};saveFile(`${k}_review.csv`,csv([["pack","item","type","name","status","note","date"],...itemsOf(k).map(x=>[R.crops[k].name,x.id,x.kind,x.t,(rv2[x.id]||{}).s||"",(rv2[x.id]||{}).n||"",(rv2[x.id]||{}).at||""])]),"text/csv");return}
    const dpk=e.target.closest("[data-delpack]");if(dpk){const k=dpk.dataset.delpack;if(fields.some(f=>f.crop==k)){dpk.textContent="In use by a field";return}delete packs[k];delete R.crops[k];save();drawPacks();return}
    if(e.target.id=="impadd"){addPack();return}
    if(e.target.id=="sharef"){shareField().then(m=>{$("sharemsg").textContent=m;drawSync()});return}
    const cs=e.target.closest("[data-copyshare]");if(cs&&DB){const [su,sf]=cs.dataset.copyshare.split("|");DB.doc("shared/"+su).get().then(d=>{const v=(JSON.parse((d.data()||{}).list||"[]")).find(x=>x.id==sf);if(!v)return;const f=JSON.parse(v.f);if(!W[f.loc]||!R.crops[f.crop])return;const id="f"+Date.now();fields.push({id,name:String(f.name).slice(0,40)+" (shared)",crop:f.crop,loc:f.loc,plant:String(f.plant).slice(0,10),acres:+f.acres||null,mat:MAT[f.mat]?f.mat:"mid"});try{const dn=JSON.parse(v.done||"{}");for(const k of Object.keys(dn))done[id+k.slice(k.indexOf("|"))]=1;mytasks[id]=(JSON.parse(v.tasks||"[]")||[]).filter(t=>t&&typeof t.t=="string"&&/^\d{4}-\d\d-\d\d$/.test(t.d)).map(t=>({id:"t"+Math.random().toString(36).slice(2),d:t.d,t:String(t.t).slice(0,80),done:!!t.done}))}catch(e){}S.fid=id;S.t=null;S.view=null;fieldOpts();S.mode="month";render()}).catch(()=>{});return}
    const us=e.target.closest("[data-unshare]");if(us&&DB){unshareField(us.dataset.unshare).then(drawSync);return}
    if(e.target.closest("#lang")){LANG=LANG=="es"?"en":"es";store.set("cc_lang",LANG);if(LANG=="en"){location.reload();return}applyLang();render();drawSecs();trDom(document.body);return}
    if(e.target.closest("#wizgo")){wizOpen();return}
    if(e.target.id=="ndvigo"){loadNdvi();return}
    if(e.target.closest("#exyoy")){if(YOY)saveFile(`${M.f.name.replace(/[^\w-]+/g,"_")}_past_seasons.csv`,yoyCsv(),"text/csv");return}
    if(e.target.closest("#exdaily")){saveFile(`${M.f.name.replace(/[^\w-]+/g,"_")}_daily_${M.Y}.csv`,dailyCsv(),"text/csv");return}
    if(e.target.closest("#ownprompt")){const fm=$("impf");if(!fm||!fm.reportValidity())return;OWN_MODE=true;runImport(new FormData(fm));return}
    if(e.target.id=="owncopy"){(navigator.clipboard?navigator.clipboard.writeText(IMP.prompt):Promise.reject()).then(()=>{$("ownmsg").textContent=tr("Copied.")}).catch(()=>{$("ownp").select();$("ownmsg").textContent=tr("Select the text and copy it.")});return}
    if(e.target.id=="owncheck"){let o;try{const raw=$("ownout").value;o=JSON.parse(raw.slice(raw.indexOf("{"),raw.lastIndexOf("}")+1))}catch(x){$("ownmsg").textContent=tr("That isn't valid JSON.");return}OWN_OUT=o;runImport(new FormData($("impf")));return}
    const shp=e.target.closest("[data-sharepk]");if(shp){shp.disabled=true;sharePack(shp.dataset.sharepk).then(m=>{shp.textContent=m;loadAgentPacks()});return}
    const agi=e.target.closest("[data-agin]");if(agi){agi.disabled=true;installAgent(agi.dataset.agin);return}
    const agu=e.target.closest("[data-agun]");if(agu&&DB){unsharePack(agu.dataset.agun).then(()=>{AGP=null;loadAgentPacks()});return}
    if(e.target.id=="trpack"){trPack();return}
    if(e.target.id=="nwsgo"){loadNws();return}
    const wkb=e.target.closest("[data-wk]");if(wkb){const k=+wkb.dataset.wk;if(k==0)S.wk=null,S.day=null;else S.wk=Math.max(0,Math.min(358,S.wk+k));drawWeek();drawPanel();return}
    const fc2=e.target.closest("[data-field]");if(fc2){S.fid=fc2.dataset.field;S.t=null;S.view=null;S.day=null;S.wk=null;S.pop=0;NWS=null;NDVI=null;S.mode=fc2.dataset.keep?"month":"week";fieldOpts();render();return}
    if(e.target.id=="addf2"){$("addf").click();return}
    if(e.target.id=="printplan"){window.print();return}
    if(e.target.closest("#theme")){THEME=document.body.classList.contains("cc-dark")?"light":"dark";store.set("cc_theme",THEME);applyTheme();return}
    const pt=e.target.closest("[data-ptab]");if(pt){S.ptab=pt.dataset.ptab;drawPanel();return}
    const g=e.target.closest("[data-goto]");if(g){S.day=+g.dataset.goto;S.view=md(S.day).getUTCMonth();S.pop=1;$("drawer").classList.remove("on");if(S.mode!="month"){S.mode="month";S.pop=0;drawView();S.pop=1}else drawMonth();drawPop(true);return}
    if(e.target.closest("[data-close]")||e.target.id=="scrim"){S.pop=0;drawPop(false);const c=document.querySelector(`#cal .day[data-day="${S.day}"]`);if(c)c.focus({preventScroll:true});return}
    const um=e.target.closest("[data-unmove]");if(um){const o=M.occ[+um.dataset.unmove];if(o){delete moved[o.key];S.day=o.orig;render()}return}
    const md2=e.target.closest("[data-mydel]");if(md2){mytasks[M.f.id]=(mytasks[M.f.id]||[]).filter(k=>k.id!=md2.dataset.mydel);render();return}
    if(e.target.id=="delf"){const bt=e.target;if(!bt.dataset.sure){bt.dataset.sure=1;bt.textContent=tr("Tap again to delete");bt.classList.add("danger");return}
      $("esheet").hidden=true;const gone=M.f.id,own=fields.filter(f=>isOwn(f)&&f.id!=gone);fields=buildFields(own);store.set("cc_fields",own);S.fid=(own[0]||fields[0]).id;S.t=null;S.view=null;S.day=null;S.wk=null;fieldOpts();render();if(!own.length)wizOpen();return}
    if(e.target.id=="copy"){const txt=keyDates();(navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(()=>{$("copied").textContent="Copied."}).catch(()=>{$("copied").textContent="Copy was blocked. "+txt})}
    if(e.target.id=="notify"&&DESK){const due=M.occ.filter(o=>o.d>=M.T&&o.d<=M.T+2&&!o.chk).map(o=>o.j.t+" ("+fmt(o.d)+")");DESK.notification.show({body:(M.f.name+": "+(due.length?due.join(", "):"nothing due in the next 2 days")).slice(0,300)}).catch(()=>{$("copied").textContent="Notifications are off for this app."})}
    if(e.target.id=="install"&&DESK0)DESK0.install.request().catch(()=>{});
  });
  render();if(!fields.some(isOwn))setTimeout(()=>{if(!fields.some(isOwn))wizOpen()},500);else if(!store.get("cc_onb",0)&&innerWidth>1000)setTimeout(()=>onb(0),900);
}
function icon(){const c=document.createElement("canvas");c.width=c.height=256;const g=c.getContext("2d");g.fillStyle="#1f5f24";g.fillRect(0,0,256,256);g.fillStyle="#fff";g.fillRect(36,52,184,168);g.fillStyle="#f2c230";g.fillRect(36,52,184,48);g.strokeStyle="#2e7d32";g.fillStyle="#2e7d32";g.lineWidth=10;g.beginPath();g.moveTo(128,200);g.lineTo(128,130);g.stroke();g.beginPath();g.ellipse(100,140,26,13,-.5,0,7);g.fill();g.beginPath();g.ellipse(156,132,26,13,.5,0,7);g.fill();return c.toDataURL("image/png")}
/* only the small demo station file loads by default; the old US station records load only if a saved field still uses one */
const NEEDUS=ownFields().some(f=>f.loc&&!/^om_/.test(f.loc)&&f.loc!="tifton");
Promise.all([fetch(NEEDUS?"weather.json":"weather-demo.json").then(r=>{if(!r.ok)throw 0;return r.json()}),fetch("rules.json").then(r=>{if(!r.ok)throw 0;return r.json()})]).then(([w,r])=>{W=w;R=r;worldInit();mergePacks();fields=fields.filter(f=>W[f.loc]&&R.crops[f.crop]&&W[f.loc].yrs[f.plant.slice(0,4)]);if(!fields.some(isOwn))fields=buildFields(fields);if(!fields.find(f=>f.id==S.fid))S.fid=fields[0].id;boot();worldRefresh()}).catch(()=>{$("load").textContent="Couldn't load the weather records or rule packs. Reload the page to try again."});
if(window.claude&&window.claude.use){claude.use("downloads").then(d=>{DL=d}).catch(()=>{});claude.use("sample").then(x=>{SAMPLE_FN=x;if(M&&S.mode=="packs")drawPacks()}).catch(()=>{});claude.use("assets").then(a=>{ASSETS=a}).catch(()=>{});(function w8(){if(M)startSync();else setTimeout(w8,300)})();window.claude.use("desktop").then(d=>{if(!d)return;DESK0=d;if(d.notification){DESK=d;d.app.dock.setIcon(icon()).catch(()=>{});if(M)drawSide()}else if(d.install){d.install.state().then(s=>{if(s=="available")$("install").hidden=false}).catch(()=>{})}}).catch(()=>{})}
