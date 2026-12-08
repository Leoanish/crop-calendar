/* ---------- phone calendar: every job, stage and milestone of your fields as calendar events ----------
   Download a .ics file once, or subscribe to a link that stays up to date (Google Calendar, Apple Calendar, Outlook). */
const icsEsc=s=>String(s||"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
const icsFold=l=>{const out=[];let cur="",n=0;for(const ch of l){const b=new TextEncoder().encode(ch).length;if(n+b>73){out.push(cur);cur=" ";n=1}cur+=ch;n+=b}out.push(cur);return out.join("\r\n")};
const icsDay=d=>isoOf(j1()+d*DAY).replace(/-/g,"");
function icsText(onlyId){const ev=[],stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+Z$/,"Z");
  const add=(uid,d,d2,sum,desc,alarm)=>{ev.push(["BEGIN:VEVENT",`UID:${uid}@cropcalendar`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${icsDay(d)}`,`DTEND;VALUE=DATE:${icsDay((d2||d)+1)}`,icsFold("SUMMARY:"+icsEsc(sum)),desc?icsFold("DESCRIPTION:"+icsEsc(desc)):"",
    "TRANSP:TRANSPARENT",...(alarm?["BEGIN:VALARM","ACTION:DISPLAY",icsFold("DESCRIPTION:"+icsEsc(sum)),"TRIGGER;RELATED=START:PT7H","END:VALARM"]:[]),"END:VEVENT"].filter(Boolean).join("\r\n"))};
  eachField((f,m)=>{if(!isOwn(f)||(onlyId&&f.id!=onlyId))return;const nm=f.name,src=k=>k&&R.sources[k]&&R.sources[k].u?"\n"+tr("Source")+": "+R.sources[k].u:"";
    add(`${f.id}-plant`,m.P,0,`🌱 ${tr("Planting")} · ${nm}`,`${m.C.name}`,false);
    m.stages.forEach((s,i)=>{if(s.med>m.END)return;add(`${f.id}-st${i}`,s.med,0,`◆ ${s.n} · ${nm}`,[`${tr("Day")} ${s.med-m.P} ${tr("after planting")}.`,s.d,s.rv?tr("Second check")+": "+s.rv:""].filter(Boolean).join("\n")+src(s.src),false)});
    (m.subs||[]).forEach((x,i)=>add(`${f.id}-ms${i}`,x.med,0,`◇ ${x.n} · ${nm}`,`${tr("Day")} ${x.med-m.P} · ${x.st}${x.d?"\n"+x.d:""}`,false));
    m.occ.forEach(o=>{if(o.chk)return;const j=o.j;add(`${f.id}-${String(o.key||j.t+"-"+(o.n||1)).replace(/[^\w-]/g,"_")}`,o.d,0,`${j.t}${o.wk?" "+o.wk:""} · ${nm}`,[j.d,j.why?tr("Why")+": "+j.why:"",o.note||""].filter(Boolean).join("\n")+src(j.src),true)})});
  return["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Crop Calendar//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH",icsFold("X-WR-CALNAME:"+icsEsc(onlyId&&M&&M.f?tr("Crop Calendar")+" · "+M.f.name:tr("Crop Calendar"))),"X-PUBLISHED-TTL:PT6H",...ev,"END:VCALENDAR",""].join("\r\n")}
function icsDownload(){const f=M&&M.f;if(!f||!isOwn(f))return;const blob=new Blob([icsText(f.id)],{type:"text/calendar"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`crop-calendar-${f.name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}.ics`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
/* the subscription: one secret link for all your fields, refreshed whenever your calendar changes */
const icsOn=()=>AI.mode=="worker"&&/^https:\/\//.test(AI.worker||"");
function icsToken(){let t=store.get("cc_ics",null);if(!t){const a=new Uint8Array(16);crypto.getRandomValues(a);t=[...a].map(x=>x.toString(36).padStart(2,"0")).join("").slice(0,26);store.set("cc_ics",t)}return t}
const icsUrl=()=>AI.worker.replace(/\/$/,"")+"/ics/"+icsToken()+".ics";
let icsT=null,icsLast="";
async function icsPush(force){if(!icsOn()||!store.get("cc_ics",null)||!fields.some(isOwn))return false;const ics=icsText(null),body=ics.replace(/DTSTAMP:\S+\r\n/g,"");if(!force&&body===icsLast)return true;
  try{await aiPost("/ics/put",{token:icsToken(),ics},20000);icsLast=body;return true}catch(e){return false}}
{const _ss=syncSoon;syncSoon=function(){_ss.apply(this,arguments);if(store.get("cc_ics",null)){clearTimeout(icsT);icsT=setTimeout(()=>icsPush(false),20000)}}}
setTimeout(()=>{if(store.get("cc_ics",null))icsPush(false)},8000);
function icsPanel(){const f=M&&M.f,own=f&&isOwn(f),sub=!!store.get("cc_ics",null),u=sub?icsUrl():"";
  return`<div class="psec">${tr("Phone calendar")}</div><p class="note">${tr("Put every job, stage and milestone in Google Calendar, Apple Calendar or Outlook, with a 7 AM reminder on job days. Checked-off jobs are left out.")}</p>
<div class="icsg"><div class="icsc"><b>${tr("Subscribe")}</b> <span class="note">${tr("stays up to date as your calendar changes; all your fields")}</span>
${!icsOn()?`<p class="note">${tr("Needs the Crop Calendar server, which isn't connected.")}</p>`:sub?`<div class="inline"><a class="btn sm pri" href="${esc(u.replace(/^https:/,"webcal:"))}">${tr("iPhone / Mac")}</a><a class="btn sm" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(u.replace(/^https:/,"webcal:"))}" target="_blank" rel="noopener">${tr("Google Calendar")}</a><button class="btn sm" data-ics="copy">${tr("Copy link")}</button></div><p class="note icsu">${esc(u)}</p><p class="note">${tr("Keep this link private: anyone with it can see your field calendar. Calendar apps refresh it every few hours.")} <button class="lnk" data-ics="new">${tr("Make a new link")}</button></p>`
  :`<button class="btn sm pri" data-ics="on" ${fields.some(isOwn)?"":"disabled"}>${tr("Create my calendar link")}</button>`}</div>
<div class="icsc"><b>${tr("Download once")}</b> <span class="note">${own?esc(f.name):tr("open one of your fields first")}</span><div class="inline"><button class="btn sm" data-ics="dl" ${own?"":"disabled"}>${tr("Download .ics file")}</button></div><p class="note">${tr("A snapshot: it won't change if your calendar does.")}</p></div></div><p class="note" id="icsmsg" aria-live="polite"></p>`}
{const _ds=drawSync;drawSync=async function(){await _ds.apply(this,arguments);const sv=$("v_sync");if(!sv||sv.querySelector("#icsbox"))return;const box=document.createElement("div");box.id="icsbox";box.innerHTML=icsPanel();const bk=[...sv.querySelectorAll(".psec")].find(x=>/Backup|Copia|Cópia/i.test(x.textContent));if(bk)sv.insertBefore(box,bk);else sv.appendChild(box)}}
document.addEventListener("click",async e=>{const b=e.target.closest&&e.target.closest("[data-ics]");if(!b)return;const a=b.dataset.ics,msg=t=>{const m=$("icsmsg");if(m)m.textContent=t};
  if(a=="dl"){icsDownload();msg(tr("Downloaded. Open the file on your phone or computer to add the events."));return}
  if(a=="copy"){navigator.clipboard&&navigator.clipboard.writeText(icsUrl()).then(()=>{b.textContent=tr("Copied")});return}
  if(a=="on"||a=="new"){if(a=="new")store.set("cc_ics",null);icsToken();b.disabled=true;msg(tr("Creating your link…"));const ok=await icsPush(true);if(!ok){msg(tr("Couldn't create the link. Try again in a minute."));if(a=="on")store.set("cc_ics",null)}
    const box=$("icsbox");if(box)box.innerHTML=icsPanel();if(ok)msg(tr("Your calendar link is ready. Tap iPhone / Mac or Google Calendar to subscribe."))}});
/* a shortcut in the settings menu */
{const _st=drawSettings;drawSettings=function(){_st.apply(this,arguments);const m=$("setm");if(m&&!m.querySelector("[data-icsgo]"))m.insertAdjacentHTML("beforeend",`<button class="btn sm" data-icsgo style="justify-self:start">📅 ${tr("Add to phone calendar")}</button>`)}}
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("[data-icsgo]")){const w=$("setw");if(w)w.open=false;S.mode="sync";render()}});
