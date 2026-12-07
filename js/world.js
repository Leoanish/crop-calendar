/* Crop Calendar · world.js · v24: any crop, anywhere.
   - Weather for any place on Earth from Open-Meteo (10 years of daily records + 16-day forecast, no key needed).
   - Place search (Open-Meteo geocoding) or exact latitude / longitude.
   - Any crop: Groq-hosted open-weight models read real sources (OpenAlex papers + Groq browser search for
     Extension and ministry guides) and build the stages and jobs for that crop at that place.
   - Live spray hours and the sidebar forecast use Open-Meteo, so they work outside the US too. */

const OMF="https://api.open-meteo.com/v1/forecast",OMA="https://archive-api.open-meteo.com/v1/archive",OMG="https://geocoding-api.open-meteo.com/v1/search";
const WXYRS=10,wxKey=(lat,lon)=>"om_"+(+lat).toFixed(2)+"_"+(+lon).toFixed(2);
const isoOf=t=>new Date(t).toISOString().slice(0,10);
let WXL=store.get("cc_wxlist",[]);if(!Array.isArray(WXL))WXL=[];
const WXBUSY={};

/* ---------- weather: Open-Meteo -> the same shape as the NOAA station records ---------- */
function wxBuild(k,raw){
  const s0=Date.parse(raw.start+"T00:00:00Z"),n=raw.hi.length,y0=+raw.start.slice(0,4),yl=+raw.last.slice(0,4);
  const yrs={},good=[],wy={};
  for(let y=y0;y<=yl+1;y++){const off=Math.round((Date.UTC(y,0,1)-s0)/DAY),hi=[],lo=[],pr=[],ws=[],wg=[];
    for(let d=0;d<730;d++){const i=off+d,ok=i>=0&&i<n&&raw.hi[i]!=null;hi.push(ok?raw.hi[i]:null);lo.push(ok?raw.lo[i]:null);pr.push(ok?raw.pr[i]:null);ws.push(ok?raw.ws[i]:null);wg.push(ok?raw.wg[i]:null)}
    yrs[y]={hi,lo,pr,fill:[]};wy[y]={ws,wg};if(hi.every(v=>v!=null))good.push(y)}
  let use=good.length?good:Object.keys(yrs).map(Number).filter(y=>yrs[y].hi.slice(0,365).every(v=>v!=null));
  const norm={hi:[],lo:[],pr:[]};
  for(let d=0;d<730;d++){for(const v of ["hi","lo","pr"]){const a=use.map(y=>yrs[y][v][d]).filter(x=>x!=null);norm[v].push(a.length?a.reduce((p,q)=>p+q,0)/a.length:(d>=365&&norm[v][d-365]!=null?norm[v][d-365]:null))}}
  for(const v of ["hi","lo","pr"])for(let d=0;d<730;d++)if(norm[v][d]==null)norm[v][d]=norm[v][d-1]!=null?norm[v][d-1]:(v=="pr"?0:60);
  const fcst={};(raw.fc||[]).forEach(x=>{fcst[x.d]=x});
  W[k]={id:"Open-Meteo",name:raw.name,last:raw.last.replace(/-/g,""),good:use,norm,yrs,region:"WORLD",lat:raw.lat,lon:raw.lon,tz:raw.tz||"",om:1,fcst,at:raw.at,
    wind:{id:"Open-Meteo",name:"Open-Meteo",km:0,yrs:wy}};
  return W[k]}
async function wxFetch(lat,lon,name){
  const k=wxKey(lat,lon),y=new Date().getUTCFullYear(),start=(y-WXYRS)+"-01-01",endA=isoOf(Date.now()-7*DAY);
  const dv="temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max";
  const q=`latitude=${(+lat).toFixed(4)}&longitude=${(+lon).toFixed(4)}&temperature_unit=fahrenheit&precipitation_unit=inch&wind_speed_unit=mph&timezone=auto`;
  const js=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(45000)});const d=await r.json().catch(()=>({}));if(!r.ok||d.error)throw new Error(d.reason||("Open-Meteo "+r.status));return d};
  const [a,f]=await Promise.all([js(`${OMA}?${q}&daily=${dv}&start_date=${start}&end_date=${endA}`),js(`${OMF}?${q}&daily=${dv},precipitation_probability_max,weather_code&past_days=14&forecast_days=16`)]);
  const day={};const put=(D,i,src)=>{const t=D.time[i];if(D.temperature_2m_max[i]==null)return;day[t]={hi:Math.round(D.temperature_2m_max[i]),lo:Math.round(D.temperature_2m_min[i]),pr:Math.round((D.precipitation_sum[i]||0)*100),ws:D.wind_speed_10m_max[i]==null?null:Math.round(D.wind_speed_10m_max[i]),wg:D.wind_gusts_10m_max[i]==null?null:Math.round(D.wind_gusts_10m_max[i])}};
  a.daily.time.forEach((t,i)=>put(a.daily,i));
  const today=f.daily.time[14]||f.daily.time[0],fc=[];
  f.daily.time.forEach((t,i)=>{if(t<today)put(f.daily,i);else if(f.daily.temperature_2m_max[i]!=null)fc.push({d:t,hi:Math.round(f.daily.temperature_2m_max[i]),lo:Math.round(f.daily.temperature_2m_min[i]),pr:f.daily.precipitation_probability_max?Math.round(f.daily.precipitation_probability_max[i]||0):0,ws:Math.round(f.daily.wind_speed_10m_max[i]||0),wc:f.daily.weather_code?f.daily.weather_code[i]:null})});
  const ts=Object.keys(day).sort();if(!ts.length)throw new Error(tr("No weather records for this place."));
  const raw={lat:+(+lat).toFixed(4),lon:+(+lon).toFixed(4),name:name||`${(+lat).toFixed(2)}, ${(+lon).toFixed(2)}`,tz:f.timezone||"",start:ts[0],last:ts.at(-1),hi:[],lo:[],pr:[],ws:[],wg:[],fc,at:Date.now()};
  for(let t=Date.parse(ts[0]+"T00:00:00Z"),e=Date.parse(raw.last+"T00:00:00Z");t<=e;t+=DAY){const x=day[isoOf(t)];for(const v of ["hi","lo","pr","ws","wg"])raw[v].push(x?x[v]:null)}
  store.set("cc_wx_"+k,raw);if(!WXL.some(x=>x.k==k)){WXL.push({k,lat:raw.lat,lon:raw.lon,name:raw.name});store.set("cc_wxlist",WXL)}
  return wxBuild(k,raw)}
async function wxEnsure(lat,lon,name,force){const k=wxKey(lat,lon);if(W[k]&&!force&&Date.now()-(W[k].at||0)<6*36e5)return W[k];
  if(WXBUSY[k])return WXBUSY[k];WXBUSY[k]=wxFetch(lat,lon,name||(W[k]&&W[k].name)).finally(()=>{delete WXBUSY[k]});return WXBUSY[k]}
function worldInit(){R.regions=R.regions||{};R.regions.WORLD=tr("Your places");R.counties=R.counties||{};
  WXL.forEach(x=>{const raw=store.get("cc_wx_"+x.k,null);if(raw&&raw.hi)try{wxBuild(x.k,raw)}catch(e){}})}
/* refresh stale places in the background, then redraw if the open field changed */
function worldRefresh(){const seen=new Set();fields.forEach(f=>{const L=W[f.loc];if(!L||!L.om||seen.has(f.loc))return;seen.add(f.loc);
  if(Date.now()-(L.at||0)>6*36e5)wxEnsure(L.lat,L.lon,L.name,true).then(()=>{if(M&&M.f.loc==f.loc){S.t=null;try{render()}catch(e){}}}).catch(()=>{})})}

/* ---------- place search ---------- */
async function geoSearch(q){const r=await fetch(`${OMG}?name=${encodeURIComponent(q)}&count=8&language=${LANG||"en"}&format=json`,{signal:AbortSignal.timeout(15000)});const d=await r.json().catch(()=>({}));
  return(d.results||[]).map(x=>({name:x.name,admin1:x.admin1||"",country:x.country||"",cc:x.country_code||"",lat:x.latitude,lon:x.longitude,elev:x.elevation}))}
const placeLabel=p=>[p.name,p.admin1&&p.admin1!=p.name?p.admin1:"",p.country].filter(Boolean).join(", ");

/* why a worker call failed with no readable answer */
async function workerWhy(){const o=location.origin,w=AI.worker.replace(/\/$/,"");
  try{const r=await fetch(w+"/health",{signal:AbortSignal.timeout(15000)});const h=await r.json();
    if(!h.keyConfigured)return tr("The worker has no Groq key. In the worker folder run: npx wrangler secret put GROQ_API_KEY");
    return tr("The worker is up, but the request was cut off before Groq answered. Try again in a minute.")}
  catch(e){return tr("The page can't reach the worker.")+" "+tr("Either it is down, or it doesn't allow this page")+` (${o}). `+tr("Open")+` ${w}/health `+tr("to check, and make sure ALLOWED_ORIGINS in worker/wrangler.toml includes")+` ${o}`}}
/* ---------- one model call: hosted worker (/groq), the visitor's own Groq key, or Claude inside the artifact ---------- */
const clean=t=>String(t||"").replace(/【[^】]*】/g,"");
async function gq(messages,o={}){
  if(AI.mode=="worker"&&/^https:\/\//.test(AI.worker)){let d;try{d=await aiPost("/groq",{messages,browse:!!o.browse,json:!!o.json,max_tokens:o.max||2500},o.browse?170000:110000)}
    catch(e){if(/HTTP 404|not found/i.test(String(e.message)))throw new Error(tr("Your worker is out of date. In the worker folder run: npx wrangler deploy"));
      if(e instanceof TypeError){/* no readable answer: retry once, then say why */
        try{d=await aiPost("/groq",{messages,browse:!!o.browse,json:!!o.json,max_tokens:o.max||2500},o.browse?170000:110000)}
        catch(e2){if(!(e2 instanceof TypeError))throw e2;throw new Error(await workerWhy())}}
      else throw e}
    return{text:clean(d.text),model:d.model||""}}
  if(AI.mode=="key"&&/^gsk_/.test(AI.key||"")){const pref=AI.gmodel||"openai/gpt-oss-120b";
    let models=[pref,"openai/gpt-oss-120b","openai/gpt-oss-20b","llama-3.3-70b-versatile"].filter((m,i,a)=>a.indexOf(m)==i);if(o.browse)models=models.filter(m=>m.startsWith("openai/gpt-oss"));let last="";
    for(const model of models){const body={model,messages,temperature:.2,max_completion_tokens:o.max||2500};if(model.startsWith("openai/gpt-oss"))body.reasoning_effort="low";
      if(o.browse){body.tools=[{type:"browser_search"}];body.tool_choice="required"}else if(o.json)body.response_format={type:"json_object"};
      const r=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+AI.key},body:JSON.stringify(body),signal:AbortSignal.timeout(170000)});
      const d=await r.json().catch(()=>({}));if(r.ok){const m=d.choices&&d.choices[0]&&d.choices[0].message;return{text:clean(m&&m.content),model}}
      const msg=(d.error&&d.error.message)||"";if(r.status==401)throw new Error(tr("Groq rejected the key."));
      if(r.status==429||r.status==413||r.status>=500||/tokens per minute|TPM|too large/i.test(msg)){last=msg||("Groq "+r.status);continue}
      if(o.json&&/json/i.test(msg)){delete body.response_format;continue}throw new Error("Groq "+r.status+" "+msg.slice(0,160))}
    throw new Error(tr("Groq is busy or the request is too big for your plan right now.")+" ("+last.slice(0,110)+")")}
  if(typeof SAMPLE_FN!="undefined"&&SAMPLE_FN&&!o.browse){const out=await SAMPLE_FN.json(messages.map(m=>m.content).join("\n\n"),{modelTier:"complex"});return{text:JSON.stringify(out),model:"Claude"}}
  throw new Error(tr("Connect Groq first: Learn → Resources → Search engine."))}
const gqReady=()=>(AI.mode=="worker"&&/^https:\/\//.test(AI.worker))||(AI.mode=="key"&&/^gsk_/.test(AI.key||""))||(typeof SAMPLE_FN!="undefined"&&!!SAMPLE_FN);

/* ---------- finding real sources: OpenAlex papers + Groq browser search ---------- */
RTOP.push(["research","Research papers"]);RKIND.paper="Paper";
function topicOfText(t){t=String(t||"");if(/sow|plant(ing)? date|seeding|stand|establish|transplant/i.test(t))return"planting";if(/nitrogen|fertili[sz]|nutrient|potassium|phosph|manure/i.test(t))return"fertility";
  if(/weed|herbicid/i.test(t))return"weeds";if(/insect|pest|aphid|borer|worm|mite|thrip|beetle/i.test(t))return"pests";if(/disease|fung|blight|rust|pathogen|virus|wilt|mildew/i.test(t))return"diseases";
  if(/irrigat|water|drought/i.test(t))return"irrigation";if(/harvest|matur|post-?harvest|storage/i.test(t))return"harvest";if(/cost|budget|price|market|profit/i.test(t))return"budgets";return null}
async function openAlex(crop,place,tops){const words=String(place||"").split(",").map(s=>s.trim()).filter(Boolean);const where=words.slice(-1)[0]||"";
  const extra=(tops&&tops.length?tops.filter(t=>t!="research").slice(0,2).join(" "):"sowing date crop management yield");
  const u=`https://api.openalex.org/works?search=${encodeURIComponent(`${crop} ${where} ${extra}`)}&per_page=10&select=id,display_name,doi,publication_year,primary_location,open_access,cited_by_count,type`;
  try{const r=await fetch(u,{signal:AbortSignal.timeout(20000)});if(!r.ok)return[];const d=await r.json();
    return(d.results||[]).filter(x=>x.display_name).map(x=>{const url=httpsOnly((x.open_access&&x.open_access.oa_url)||(x.doi&&String(x.doi).replace(/^http:/,"https:"))||(x.primary_location&&x.primary_location.landing_page_url)||"");
      const jn=x.primary_location&&x.primary_location.source&&x.primary_location.source.display_name;
      return url?{title:String(x.display_name).replace(/<[^>]+>/g,"").slice(0,200),org:[jn,x.publication_year].filter(Boolean).join(" · ")||"OpenAlex",url,kind:"paper",topic:topicOfText(x.display_name)||"research",why:`${tr("Research paper")}${x.cited_by_count?` · ${tr("cited")} ${x.cited_by_count}×`:""}${x.open_access&&x.open_access.is_oa?" · "+tr("free to read"):""}`,sure:"high",code:200,year:x.publication_year}:null}).filter(Boolean)}catch(e){return[]}}
async function browseSources(crop,place,tops){
  const T=(tops&&tops.length?tops.filter(t=>t!="research"):["planting","fertility","weeds","pests","diseases","irrigation","harvest"]).join(", ");
  const r=await gq([{role:"system",content:"You research free, public agricultural resources for farmers and agriculture students anywhere in the world. Use browser search to find real pages, open them to confirm what they are, and only list pages you actually saw. Prefer the place's own agricultural university or extension service, the national ministry or department of agriculture and its research institutes, FAO and CGIAR centres, crop boards and well-known agronomy references. Local-language pages are fine. Skip shops, ads, news, forums and social media. Reply with JSON only, no other text."},
    {role:"user",content:`Find up to 10 resources for growing ${crop} in ${place}: production guides, crop calendars, extension articles and fact sheets. Topics: ${T}.\nReturn {"items":[{"title":"","org":"","url":"https://...","kind":"guide|factsheet|tool|program|contact|budget|video|data","topic":"${RTOP.map(t=>t[0]).join("|")}","why":"one sentence on how it helps"}]}`}],{browse:true,max:3000});
  const o=aiJson(r.text);return{model:r.model,items:(o&&Array.isArray(o.items)?o.items:[]).map(x=>({title:String(x.title||"").slice(0,180),org:String(x.org||"").slice(0,90),url:httpsOnly(x.url),kind:RKIND[x.kind]?x.kind:"guide",topic:RTOP.some(t=>t[0]==x.topic)?x.topic:(topicOfText(x.title)||"planting"),why:String(x.why||"").slice(0,260),sure:"medium"})).filter(x=>x.title&&x.url)}}
async function researchSources(crop,place,tops,step){const notes=[];step&&step(tr("Searching papers and browsing the web…"));
  const [pp,bw]=await Promise.allSettled([openAlex(crop,place,tops),browseSources(crop,place,tops)]);
  const papers=pp.status=="fulfilled"?pp.value:[];let web=[],model="";
  if(bw.status=="fulfilled"){web=bw.value.items;model=bw.value.model}else notes.push(tr("Web browsing didn't finish")+": "+String(bw.reason&&bw.reason.message||bw.reason).slice(0,160));
  let checked=false;if(web.length&&AI.mode=="worker"){step&&step(tr("Checking links…"));const st=await aiCheck(web.map(x=>x.url));if(Object.keys(st).length){checked=true;web=web.map(x=>({...x,code:st[x.url],sure:st[x.url]>=200&&st[x.url]<400?"high":"medium"})).filter(x=>!(x.code==404||x.code==410))}}
  const seen=new Set(),items=[];[...web,...papers].forEach(x=>{const k=x.url.replace(/[#?].*$/,"").replace(/\/$/,"").toLowerCase();if(seen.has(k))return;seen.add(k);items.push(x)});
  if(!papers.length)notes.push(tr("No matching papers on OpenAlex."));
  return{items,notes,model,checked,nWeb:web.length,nPapers:papers.length}}

/* resources view uses the same pipeline (replaces the older search-and-pick path) */
aiFindResources=async function(crop,state,county,tops){const place=[county,state].filter(Boolean).join(", ");
  RESQ={st:"load",crop,state,county,tops,items:[],live:1,step:tr("Searching papers and browsing the web…")};drawRes();
  try{const r=await researchSources(crop,place,tops,s=>{if(RESQ&&RESQ.st=="load"){RESQ.step=s;drawRes()}});
    const order=RTOP.map(t=>t[0]);const items=r.items.map((x,n)=>({...x,id:"g"+Date.now()+n,sel:false})).sort((a,b)=>order.indexOf(a.topic)-order.indexOf(b.topic));
    RESQ={...RESQ,st:items.length?"ok":"none",items,model:(r.model?String(r.model).replace("openai/","")+" · Groq "+tr("browser search")+" + ":"")+"OpenAlex",checked:r.checked,notes:r.notes,nWeb:r.nWeb,nPapers:r.nPapers};drawRes()}
  catch(e){RESQ={...RESQ,st:"err",msg:String(e.message||e).slice(0,200)};drawRes()}};

/* resources view: place wording, grouping by topic, notes about what ran */
{const _dr=drawRes;drawRes=function(){_dr();const v=$("v_res");if(!v||!M)return;const L=W[M.f.loc],fm=$("rform");
  if(fm){const labs=fm.querySelectorAll(".rrow label");if(labs[1])labs[1].firstChild.textContent=tr("Place");if(labs[2])labs[2].firstChild.textContent=tr("Area (optional)");
    if(L&&L.om&&!RESQ){fm.elements.state.value=L.name;fm.elements.county.value=""}}
  const q=RESQ;if(q&&q.st=="ok"){const ql=v.querySelector(".rql");if(ql){let cur=null;[...ql.children].forEach(a=>{const id=(a.querySelector("[data-rsel]")||{}).dataset;const it=id&&q.items.find(x=>x.id==id.rsel);const tp=it?it.topic:null;
      if(tp&&tp!=cur){cur=tp;const n=q.items.filter(x=>x.topic==tp).length;a.insertAdjacentHTML("beforebegin",`<h4 class="rgh">${esc(tr(RTOP.find(t=>t[0]==tp)[1]))}<span>${n}</span></h4>`)}
      if(it&&it.kind=="paper")a.classList.add("paper")})}
    const sec=v.querySelector(".rres");if(sec&&q.live){const sum=`<div class="rsum"><span>${ico("globe",14)} ${q.nWeb||0} ${tr("web guides")}</span><span>${ico("records",14)} ${q.nPapers||0} ${tr("research papers")}</span>${q.checked?`<span>✓ ${tr("links checked")}</span>`:""}</div>`;const h=sec.querySelector(".rresh");if(h)h.insertAdjacentHTML("afterend",sum)}}
  if(q&&q.notes&&q.notes.length&&q.st!="load"){const sec=v.querySelector(".rres");if(sec)sec.insertAdjacentHTML("beforeend",`<p class="note rnotes">${q.notes.map(esc).join(" · ")}</p>`)}}}

/* ---------- building a crop calendar for any crop at any place ---------- */
const CROPLIST=["Rice","Wheat","Maize (corn)","Sorghum","Pearl millet","Finger millet","Barley","Oats","Soybean","Groundnut (peanut)","Cotton","Sugarcane","Potato","Sweet potato","Cassava","Yam","Chickpea","Lentil","Pigeon pea","Mung bean","Common bean","Cowpea","Faba bean","Field pea","Mustard / rapeseed","Canola","Sunflower","Sesame","Safflower","Tomato","Onion","Garlic","Chili pepper","Bell pepper","Eggplant","Cabbage","Cauliflower","Broccoli","Carrot","Okra","Cucumber","Watermelon","Melon","Pumpkin","Lettuce","Spinach","Banana","Coffee","Tea","Cocoa","Tobacco","Jute","Alfalfa","Quinoa","Teff","Strawberry","Grapes","Hemp"];
const ARTS=["corn","cotton","peanut","soybean","sorghum"];
function artOf(crop){const c=String(crop).toLowerCase();if(/maize|corn/.test(c))return"corn";if(/cotton/.test(c))return"cotton";if(/peanut|groundnut/.test(c))return"peanut";if(/soy|bean|pea|lentil|gram|chickpea|cowpea/.test(c))return"soybean";if(/sorghum|millet|wheat|rice|barley|oat|teff|quinoa|rye/.test(c))return"sorghum";return"soybean"}
function climText(L){const M3=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];const y=2025,out=[];
  for(let m=0;m<12;m++){const a=Math.round((Date.UTC(y,m,1)-Date.UTC(y,0,1))/DAY),b=Math.round((Date.UTC(y,m+1,1)-Date.UTC(y,0,1))/DAY);let hi=0,lo=0,pr=0;for(let d=a;d<b;d++){hi+=L.norm.hi[d];lo+=L.norm.lo[d];pr+=L.norm.pr[d]}
    out.push(`${M3[m]} ${Math.round(hi/(b-a))}/${Math.round(lo/(b-a))}°F ${(pr/100).toFixed(1)}in`)}return out.join("; ")}
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,24)||"crop";
const MMDD=/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
async function buildPlan(crop,variety,loc,step){const L=W[loc];if(!L)throw new Error(tr("Pick a place first."));
  const what=crop+(variety?` (${variety})`:"");let src={items:[],notes:[]};
  try{src=await researchSources(what,L.name,[],step)}catch(e){src.notes.push(String(e.message||e).slice(0,140))}
  const S2=src.items.slice(0,14);step&&step(tr("Building the calendar from")+` ${S2.length} `+tr("sources…"));
  const sys=`You are an agronomist who builds practical crop calendars for one field. Use the numbered sources when they support a fact and cite them with "s". When no source gives a timing, still give your best estimate for this place and set "est":true. Timings are days after planting (sowing, or transplanting if the crop is normally transplanted). Reply with JSON only.`;
  const usr=`Crop: ${what}\nPlace: ${L.name} (lat ${L.lat}, lon ${L.lon}, ${L.lat<0?"southern":"northern"} hemisphere)\nNormal monthly weather here (high/low, rain): ${climText(L)}\n\nSources:\n${S2.length?S2.map((x,i)=>`[${i}] ${x.title} — ${x.org} — ${x.url}${x.why?" — "+x.why:""}`).join("\n"):"(none found; use your own knowledge and mark everything est:true)"}\n
Return {"name":"short crop name","plant":{"from":"MM-DD","to":"MM-DD","default":"MM-DD","label":"the usual planting window here in words","checks":[{"t":"one planting tip (soil temperature, seed rate, depth, spacing)","s":0}]},
"heat":{"base":base temperature for development in °F,"cap":upper cut-off in °F},
"stages":[{"n":"stage name","dap":days after planting,"end":optional last day for a window stage,"d":"what to expect and when, one sentence","learn":"what is happening in the plant, one or two sentences","s":source number or null,"est":true|false}],
"jobs":[{"t":"job name","k":"spray|scout|apply|harvest","dap":days or [first,last],"every":optional repeat interval in days,"until":optional last day for repeats,"d":"what to do with rates, products or thresholds the sources give","s":source number or null,"est":true|false}]}
Rules: 5 to 9 stages in time order from emergence to maturity or harvest, each with its own dap. 8 to 16 jobs covering stand establishment, fertilizer, weeds, insects, diseases, irrigation or water, and harvest. Fit the planting window to this place's climate and season (it may cross the new year). Use names and practices farmers here use.`;
  const r=await gq([{role:"system",content:sys},{role:"user",content:usr}],{json:true,max:4500});
  const o=aiJson(r.text);if(!o||!Array.isArray(o.stages)||!Array.isArray(o.jobs))throw new Error(tr("The model's answer couldn't be read. Try again."));
  const k="w_"+slug(crop)+"_"+Date.now().toString(36),sk="src_"+k,srcs={};const sref=(x)=>{const i=Number.isInteger(+x.s)&&x.s!==null&&x.s!==""?+x.s:-1;if(i>=0&&S2[i]){const kk=`s_${k}_${i}`;srcs[kk]={t:S2[i].title+(S2[i].org?" ("+S2[i].org+")":""),u:S2[i].url};return kk}return sk};
  const num=(v,a,b)=>{v=Math.round(+v);return isFinite(v)?Math.max(a,Math.min(b,v)):null};
  let stages=o.stages.filter(s=>s&&s.n&&num(s.dap,0,700)!=null).map(s=>{const st={n:String(s.n).slice(0,60),dap:num(s.dap,1,700),d:String(s.d||"").slice(0,300),learn:String(s.learn||s.d||"").slice(0,400),src:sref(s)};const e=num(s.end,0,720);if(e!=null&&e>st.dap)st.end=e;if(s.est||st.src==sk)st.by="ai";return st}).sort((a,b)=>a.dap-b.dap);
  const seenN=new Set();stages=stages.filter(s=>!seenN.has(s.n)&&seenN.add(s.n));if(stages.length<3)throw new Error(tr("The model gave too few stages. Try again."));
  const KS=["spray","scout","apply","harvest"];
  const jobs=o.jobs.filter(j=>j&&j.t).map(j=>{const jb={t:String(j.t).slice(0,60),k:KS.includes(j.k)?j.k:"scout",d:String(j.d||"").slice(0,400),src:sref(j)};
    if(Array.isArray(j.dap)){const a=num(j.dap[0],0,700),b=num(j.dap[1],0,700);if(a==null)return null;jb.dap=b!=null&&b>a?[a,b]:a}else{const a=num(j.dap,0,700);if(a==null)return null;jb.dap=a}
    const ev=num(j.every,3,60);if(ev){jb.every=ev;const u=num(j.until,0,700);jb.until=u!=null&&u>(Array.isArray(jb.dap)?jb.dap[0]:jb.dap)?u:(Array.isArray(jb.dap)?jb.dap[1]:jb.dap+ev*3);if(Array.isArray(jb.dap))jb.dap=jb.dap[0]}
    if(j.est||jb.src==sk)jb.by="ai";return jb}).filter(Boolean).slice(0,20);
  const p=o.plant||{};const from=MMDD.test(p.from)?p.from:"04-15",to=MMDD.test(p.to)?p.to:"05-31",def=MMDD.test(p.default)?p.default:from;
  const hb=num(o.heat&&o.heat.base,32,65)||50,hc=num(o.heat&&o.heat.cap,70,104)||95;
  const C={name:`${String(o.name||crop).slice(0,40)} (${L.name.split(",")[0]})`,crop:String(crop).slice(0,60),variety:String(variety||"").slice(0,60),base:artOf(crop),region:"WORLD",place:loc,model:"dap-heat",
    heat:{base:hb,cap:hc,floor:hb,unit:"heat units",note:`Stage days come from the sources and ${String(r.model||"the model").replace("openai/","")}. The calendar stretches or shrinks them by how warm this season runs compared with normal at ${L.name}, using heat units above ${hb}°F (Open-Meteo weather).`},
    plant:{from,to,default:def,label:String(p.label||`${from} to ${to}`).slice(0,80),src:sk,checks:(Array.isArray(p.checks)?p.checks:[]).filter(c=>c&&c.t).slice(0,5).map(c=>({t:String(c.t).slice(0,240),src:sref(c)}))},
    stages,jobs,src:{t:`Built by ${String(r.model||"an open-weight model").replace("openai/","")} on Groq from ${S2.length} sources for ${L.name}`,u:(S2[0]&&S2[0].url)||"https://console.groq.com/docs/browser-search"},srcs,
    made:{model:r.model,at:Date.now(),nsrc:S2.length,notes:src.notes}};
  /* if this place barely warms above the base temperature during the season, time by plain days instead */
  {const P0=Math.round((Date.UTC(2025,+def.slice(0,2)-1,+def.slice(3))-Date.UTC(2025,0,1))/DAY),last=stages.at(-1).dap;let g=0;for(let d=P0;d<Math.min(729,P0+last);d++){const h=Math.min(L.norm.hi[d],hc),l=Math.max(L.norm.lo[d],hb);g+=Math.max(0,(h+l)/2-hb)}
    if(g<last*4){C.heat={...C.heat,unit:"days",note:`Too cool here for heat units above ${hb}°F to time this crop, so stages follow plain days after planting.`}}}
  packs[k]=C;mergePacks();save2();
  /* keep what was found as resources too, so they show next to matching jobs */
  S2.forEach((x,i)=>{if(RES.some(r=>resKey(r)==resKey(x)))return;RES.push({id:"r"+Date.now()+i,title:x.title,org:x.org,url:x.url,kind:x.kind,topic:x.topic,why:x.why,crop:k,cropName:C.name,area:L.name,at:Date.now(),src:"groq",pin:false,use:true,note:""})});saveRes();
  return k}
{const _mp=mergePacks;mergePacks=function(){_mp();for(const C of Object.values(packs))if(C&&C.srcs)Object.assign(R.sources,C.srcs)}}

/* ---------- the new-field wizard: anywhere (Open-Meteo) or a US NOAA station ---------- */
const inBox=(L,b)=>L.lat>=b[0]&&L.lat<=b[1]&&L.lon>=b[2]&&L.lon<=b[3];
const REGBOX={GA:[30.3,35.05,-85.65,-80.8],NE:[39.95,43.05,-104.1,-95.3]};
function wzHave(z){const L=W[z.loc];if(!L)return[];return Object.entries(R.crops).filter(([k,C])=>C.place==z.loc||(REGBOX[C.region]&&inBox(L,REGBOX[C.region])))}
const _wizOpen0=wizOpen;
wizOpen=function(){_wizOpen0();Object.assign(WZ,{how:"world",q:"",hits:null,place:null,wst:"",ct:"",vr:"",busy:"",err:""});drawWiz()};
const WWS=["Where","Crop","Planting","Details"];
drawWiz=function(){const z=WZ;if(!z)return;
  const w=$("wizc");let body="",ok=false;const L=z.loc&&W[z.loc];
  if(z.i==0){body=`<div class="wzq"><label>${tr("Place")}<input id="wz_q" maxlength="80" value="${esc(z.q)}" placeholder="${esc(tr("Town, district or region, e.g. Ludhiana, Punjab"))}" autocomplete="off"></label><button type="button" class="btn" id="wz_find">${ico("search",14)} ${tr("Search")}</button></div>
${z.hits?z.hits.length?`<div class="wzhits">${z.hits.map((p,i)=>`<button type="button" class="wzhit${z.place&&z.place.lat==p.lat&&z.place.lon==p.lon?" on":""}" data-wzhit="${i}">${ico("pin",14)}<b>${esc(p.name)}</b><small>${esc([p.admin1,p.country].filter(Boolean).join(", "))} · ${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}</small></button>`).join("")}</div>`:`<p class="note">${tr("No places found. Try a nearby town, or enter latitude and longitude.")}</p>`:""}
<details class="wzll"${z.lat!=null&&!z.place?" open":""}><summary>${tr("Latitude and longitude (optional, for exact field weather)")}</summary><div class="two"><label>${tr("Latitude")}<input id="wz_lat" type="number" step="0.0001" min="-90" max="90" value="${z.lat!=null?esc(z.lat):""}" placeholder="30.9010"></label><label>${tr("Longitude")}<input id="wz_lon" type="number" step="0.0001" min="-180" max="180" value="${z.lon!=null?esc(z.lon):""}" placeholder="75.8573"></label></div><div class="wzll2"><button type="button" class="btn sm" id="wz_setll">${tr("Use these coordinates")}</button><button type="button" class="lnk" id="wz_gps">${ico("pin",13)} ${tr("Use my location")}</button></div></details>
${z.wst=="load"?`<div class="wzst">${ico("pin",16)}<div><b>${esc(z.pname||"")}</b><div class="note">${tr("Loading 10 years of daily weather and the 16-day forecast…")}</div></div></div>`:z.wst=="err"?`<p class="warn">${esc(z.err||tr("Weather couldn't be loaded."))} <button type="button" class="lnk" id="wz_retry">${tr("Try again")}</button></p>`:L?`<div class="wzst">${ico("pin",16)}<div><b>${esc(L.name)}</b> · ${L.lat.toFixed(3)}, ${L.lon.toFixed(3)}<div class="note">${tr("Daily highs, lows, rain and wind from Open-Meteo")} (${L.good.length} ${tr("full seasons")}, ${tr("through")} ${esc(L.last.slice(0,4)+"-"+L.last.slice(4,6)+"-"+L.last.slice(6))}) ${tr("plus a 16-day forecast.")}</div></div></div>`:""}`;ok=!!L}
  else if(z.i==1){const have=wzHave(z);
    body=`<label>${tr("Crop")}<input id="wz_ct" list="wz_cl" maxlength="60" value="${esc(z.ct)}" placeholder="${esc(tr("Any crop, e.g. basmati rice, cassava, tomato"))}" autocomplete="off"><datalist id="wz_cl">${CROPLIST.map(c=>`<option value="${esc(tr(c))}">`).join("")}</datalist></label>
<label>${tr("Variety or type (optional)")}<input id="wz_vr" maxlength="60" value="${esc(z.vr)}" placeholder="${esc(tr("e.g. 120-day variety, kharif season, irrigated"))}"></label>
${have.length?`<div class="psec">${tr("Ready-made for this place (or type any other crop above)")}</div><div class="wzcrops">${have.map(([k,C])=>`<button type="button" class="wzcrop${z.crop==k?" on":""}" data-wzcrop="${k}" aria-pressed="${z.crop==k}">${plantSvg(C.base,"bloom",.7,48)}<b>${esc(C.name)}</b><small>${C.stages.length} ${tr("stages")} · ${C.jobs.length} ${tr("jobs")}</small></button>`).join("")}</div>`:""}
${z.busy?`<div class="wzbusy"><div class="lvload"><i></i><i></i><i></i></div><p class="note">${esc(z.busy)}</p></div>`:z.err?`<p class="warn">${esc(z.err)}</p>`:`<p class="note">${gqReady()?tr("An open-weight model on Groq reads papers and extension guides for this crop and place, then builds the stages and jobs. It takes about half a minute."):tr("To build a calendar for a new crop, connect Groq first.")}${gqReady()?"":` <button type="button" class="lnk" id="wz_ai">${tr("Set up Groq")}</button>`}</p>`}`;
    ok=!z.busy&&(!!z.crop&&have.some(([k])=>k==z.crop)||(!!z.ct.trim()&&gqReady()))}
  else if(z.i==2){const C=R.crops[z.crop],ys=Object.keys(L.yrs).sort();const cy=new Date().getUTCFullYear();
    if(!z.plant){let y=cy;const cand=y+"-"+C.plant.default;if(cand<isoOf(Date.now()-60*DAY))y=cy+1;z.plant=Math.min(y,+ys.at(-1))+"-"+C.plant.default}
    const okp=validPlant(z.plant,z.loc);
    body=`<p class="note">${tr("Usual window here")}: <b>${esc(C.plant.label)}</b> (${esc(C.plant.from.replace("-","/"))} – ${esc(C.plant.to.replace("-","/"))}). ${srcLink(C.plant.src)}</p>
<label>${tr("Planting date")}<input type="date" id="wz_pl" value="${esc(z.plant)}" min="${ys[0]}-01-01" max="${ys.at(-1)}-12-31"></label>
${C.plant.checks&&C.plant.checks.length?`<ul class="wzchk">${C.plant.checks.map(c=>`<li>${esc(c.t)}</li>`).join("")}</ul>`:""}
${okp?`<p class="ok">${tr("Past seasons and normals fill in the weather after today.")}</p>`:`<p class="warn">${tr("Pick a date between")} ${ys[0]} ${tr("and")} ${ys.at(-1)}.</p>`}`;ok=okp}
  else{const C=R.crops[z.crop];if(!z.name)z.name=`${L.name.split(",")[0]} ${C.crop||C.name.replace(/\s*\(.*\)/,"")}`.slice(0,40);if(!z.soil)z.soil="sitloam";
    body=`<label>${tr("Field name")}<input id="wz_nm" maxlength="40" value="${esc(z.name)}"></label><div class="two"><label>${tr("Acres")}<input id="wz_ac" type="number" min="0" step="0.1" value="${esc(z.acres)}" placeholder="${tr("Optional")}"></label><label>${tr("Soil texture")}<select id="wz_so">${Object.entries(SOILS).map(([k,v])=>`<option value="${k}"${z.soil==k?" selected":""}>${esc(tr(v[0]))}</option>`).join("")}</select></label></div>
<div class="wzsum">${plantSvg(C.base,"bloom",.8,64)}<div><b>${esc(C.name)}</b><div class="note">${esc(L.name)} · ${L.lat.toFixed(2)}, ${L.lon.toFixed(2)} · ${tr("planted")} ${esc(z.plant)} · ${C.stages.length} ${tr("stages")}, ${C.jobs.length} ${tr("jobs")}</div></div></div>`;ok=true}
  w.innerHTML=`<div class="wzh"><h3>${tr("Set up a field")}</h3><button class="x" data-wz="x" aria-label="${tr("Close")}">×</button></div><ol class="wzsteps">${WWS.map((s,i)=>`<li class="${i<z.i?"done":i==z.i?"on":""}">${tr(s)}</li>`).join("")}</ol><div class="form wzb">${body}</div>
<div class="wzf">${z.i?`<button class="btn" data-wz="back">${tr("Back")}</button>`:`<span></span>`}<span style="flex:1"></span><button class="btn pri" data-wz="${z.i==3?"make":z.i==1&&!(z.crop&&wzHave(z).some(([k])=>k==z.crop))?"plan":"next"}" ${ok?"":"disabled"}>${z.i==3?tr("Build my calendar"):z.i==1&&!(z.crop&&wzHave(z).some(([k])=>k==z.crop))?tr("Build crop calendar"):tr("Next")}</button></div>`};
wizMake=function(){const z=WZ;const L=W[z.loc],id="f"+Date.now();if(!fields.some(isOwn)){SHOWDEMO=0;store.set("cc_demo2",0);fields=fields.filter(isOwn)}
  fields.push({id,name:(z.name||"My field").trim().slice(0,40),crop:z.crop,loc:z.loc,plant:z.plant,acres:+z.acres||null,mat:"mid",soil:z.soil,county:"",place:L.name,lat:L.lat,lon:L.lon});
  S.fid=id;S.t=null;S.view=null;S.day=null;S.wk=null;S.pop=0;S.mode="month";wizClose();fieldOpts();go(render);store.set("cc_wiz",1)};
async function wzPlace(lat,lon,name){const z=WZ;z.pname=name;z.wst="load";z.err="";z.loc=null;drawWiz();
  try{const L=await wxEnsure(lat,lon,name);if(WZ!==z)return;z.loc=wxKey(lat,lon);if(name&&L.name!=name){L.name=name;const x=WXL.find(q=>q.k==z.loc);if(x){x.name=name;store.set("cc_wxlist",WXL)}const raw=store.get("cc_wx_"+z.loc,null);if(raw){raw.name=name;store.set("cc_wx_"+z.loc,raw)}}z.wst="";z.crop="";z.plant="";z.name=""}
  catch(e){if(WZ!==z)return;z.wst="err";z.err=tr("Weather couldn't be loaded")+": "+String(e.message||e).slice(0,120)}drawWiz()}
async function wzFind(){const z=WZ,q=($("wz_q")||{}).value||"";z.q=q.trim();if(!z.q)return;z.hits=[];drawWiz();try{z.hits=await geoSearch(z.q)}catch(e){z.hits=[]}if(WZ===z){drawWiz();if(z.hits.length==1)wzPick(0)}}
function wzPick(i){const z=WZ,p=z.hits&&z.hits[i];if(!p)return;z.place=p;z.lat=+p.lat.toFixed(4);z.lon=+p.lon.toFixed(4);wzPlace(z.lat,z.lon,placeLabel(p))}
async function wzPlan(){const z=WZ,L=W[z.loc];const have=Object.entries(R.crops).find(([k,C])=>C.place==z.loc&&C.crop&&C.crop.toLowerCase()==z.ct.trim().toLowerCase()&&(C.variety||"")==(z.vr||"").trim());
  if(have){z.crop=have[0];z.i=2;drawWiz();return}
  z.busy=tr("Starting…");z.err="";drawWiz();
  try{const k=await buildPlan(z.ct.trim(),z.vr.trim(),z.loc,s=>{if(WZ===z){z.busy=s;drawWiz()}});if(WZ!==z)return;z.busy="";z.crop=k;z.plant="";z.i=2}
  catch(e){if(WZ!==z)return;z.busy="";z.err=tr("Couldn't build the calendar")+": "+String(e.message||e).slice(0,200)}drawWiz()}
{const w=$("wiz");
  w.addEventListener("click",e=>{if(!WZ)return;const t=e.target;
    const p=t.closest("[data-wzhit]");if(p){e.stopPropagation();wzPick(+p.dataset.wzhit);return}
    if(t.closest("#wz_find")){e.stopPropagation();wzFind();return}
    if(t.closest("#wz_retry")){e.stopPropagation();if(WZ.lat!=null)wzPlace(WZ.lat,WZ.lon,WZ.pname);return}
    if(t.closest("#wz_setll")){e.stopPropagation();const la=parseFloat(($("wz_lat")||{}).value),lo=parseFloat(($("wz_lon")||{}).value);if(!(la>=-90&&la<=90&&lo>=-180&&lo<=180)){WZ.wst="err";WZ.err=tr("Latitude must be -90 to 90 and longitude -180 to 180.");drawWiz();return}
      WZ.lat=la;WZ.lon=lo;const nm=WZ.place&&Math.abs(WZ.place.lat-la)<.3&&Math.abs(WZ.place.lon-lo)<.3?placeLabel(WZ.place):`${la.toFixed(3)}, ${lo.toFixed(3)}`;if(!WZ.place||nm.includes(", ")&&/^-?\d/.test(nm))WZ.place=null;wzPlace(la,lo,nm);return}
    if(t.closest("#wz_gps")){e.stopPropagation();if(!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(pos=>{WZ.lat=+pos.coords.latitude.toFixed(4);WZ.lon=+pos.coords.longitude.toFixed(4);wzPlace(WZ.lat,WZ.lon,`${WZ.lat.toFixed(3)}, ${WZ.lon.toFixed(3)}`)},()=>{WZ.wst="err";WZ.err=tr("Location isn't available here. Type the coordinates instead.");drawWiz()});return}
    if(t.closest("#wz_ai")){e.stopPropagation();wizClose();S.mode="res";go(render);setTimeout(()=>{const d=document.querySelector(".aiset");if(d){d.open=true;d.scrollIntoView({block:"center"})}},200);return}
    const c=t.closest("[data-wzcrop]");if(c&&WZ.i==1){e.stopPropagation();WZ.crop=c.dataset.wzcrop;const C=R.crops[WZ.crop];WZ.ct=C.crop||C.name.replace(/\s*\(.*\)/,"");WZ.vr=C.variety||"";WZ.plant="";WZ.name="";drawWiz();return}
    const b=t.closest("[data-wz]");if(b&&b.dataset.wz=="plan"){e.stopPropagation();wzPlan();return}
    if(b&&b.dataset.wz=="next"&&WZ.i==1){e.stopPropagation();WZ.i=2;drawWiz();return}},true);
  w.addEventListener("input",e=>{if(!WZ)return;const t=e.target;if(t.id=="wz_q")WZ.q=t.value;else if(t.id=="wz_ct"||t.id=="wz_vr"){WZ[t.id=="wz_ct"?"ct":"vr"]=t.value;WZ.err="";const C=R.crops[WZ.crop];if(C&&(C.crop||C.name.replace(/\s*\(.*\)/,"")).toLowerCase()!=WZ.ct.trim().toLowerCase())WZ.crop="";
      const btn=$("wizc").querySelector("[data-wz=plan],[data-wz=next]");if(btn)btn.disabled=!(WZ.ct.trim()&&gqReady())&&!WZ.crop}},true);
  w.addEventListener("keydown",e=>{if(!WZ)return;if(e.key=="Enter"&&e.target.id=="wz_q"){e.preventDefault();wzFind()}},true);
  w.addEventListener("change",e=>{if(!WZ)return;const t=e.target;if(t.id=="wz_pl"){e.stopPropagation();WZ.plant=t.value;drawWiz()}else if(t.id=="wz_so"){e.stopPropagation();WZ.soil=t.value}},true)}

/* planting dates: US stations keep the demo rule; Open-Meteo places take any day with weather or normals */
{const _vp=validPlant;validPlant=function(p,loc){const L=loc&&W[loc];if(L&&L.om)return/^\d{4}-\d\d-\d\d$/.test(String(p))&&!!L.yrs[String(p).slice(0,4)];return _vp(p)}}

/* ---------- spray check: only the selected field ---------- */
drawSpray=function(){SPKF=M.f.id;SPK=M.f.loc;const v=$("v_spray"),Y=M.Y,d=M.T+SPD,L=W[SPK],o=sprayDay(SPK,Y,d),f=M.f;
  const col=l=>["var(--go)","var(--cau)","var(--bad)"][l];let map="";
  const poly=typeof STATES!="undefined"&&STATES[L.region];
  if(poly){const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),k=Math.cos((y0+y1)/2*Math.PI/180),sc=300/((x1-x0)*k),w=(x1-x0)*k*sc,h=(y1-y0)*sc,X=lon=>(lon-x0)*k*sc+10,Yy=lat=>(y1-lat)*sc+10,c=o?col(o.lv):"var(--grey)",x=X(L.lon),y=Yy(L.lat);
    map=`<figure class="map smap"><figcaption>${esc(R.regions[L.region])}</figcaption><svg viewBox="0 0 ${w+20} ${h+20}" role="img" aria-label="${esc(L.name)}"><path d="M${poly.map(p=>X(p[0]).toFixed(1)+","+Yy(p[1]).toFixed(1)).join("L")}Z" class="mst"/><g class="spin on"><circle cx="${x}" cy="${y}" r="22" fill="${c}" opacity=".16"/><circle cx="${x}" cy="${y}" r="13" fill="${c}" opacity=".3"/><circle cx="${x}" cy="${y}" r="7" fill="${c}" stroke="var(--solid)" stroke-width="2"/><text x="${x}" y="${y-17}" text-anchor="middle" class="mtx sel">${esc(f.name)}</text></g></svg></figure>`}
  else map=`<figure class="map smap wmap"><figcaption>${esc(L.name)}</figcaption><svg viewBox="0 0 360 180" role="img" aria-label="${esc(L.name)}"><rect x="0" y="0" width="360" height="180" rx="10" class="mst"/>${[-60,-30,0,30,60].map(a=>`<line x1="0" x2="360" y1="${90-a}" y2="${90-a}" class="wgl"/>`).join("")}${[-120,-60,0,60,120].map(a=>`<line y1="0" y2="180" x1="${180+a}" x2="${180+a}" class="wgl"/>`).join("")}<circle cx="${180+L.lon}" cy="${90-L.lat}" r="14" fill="${o?col(o.lv):"var(--grey)"}" opacity=".25"/><circle cx="${180+L.lon}" cy="${90-L.lat}" r="6" fill="${o?col(o.lv):"var(--grey)"}" stroke="var(--solid)" stroke-width="2"/></svg><div class="note">${L.lat.toFixed(2)}, ${L.lon.toFixed(2)}</div></figure>`;
  const card=o?`<div class="spcard lv${o.lv}"><div class="sph"><span class="spv">${tr(LV[o.lv][1])}</span><b>${esc(f.name)}</b><span class="note">${fmtw(d)} · ${esc(L.name)}</span></div><ul class="spr">${o.R.map(x=>`<li class="l${x.l}"><i></i><span>${x.t}${x.s&&x.s!="claude"&&R.sources[x.s]?` <span class="src">${srcLink(x.s)}</span>`:x.s=="claude"?` <span class="mine">Claude's threshold</span>`:""}</span></li>`).join("")}</ul><p class="note">${L.om?tr("Wind, temperature and rain: Open-Meteo for this field's coordinates (daily maximum wind).")+"":`Wind: ${esc(L.wind?L.wind.name+", "+L.wind.km+" km away":"none")} (NOAA daily average and fastest 5-second gust). Temperature and rain: ${esc(L.name)} station.`}</p></div>`:`<p class="note">${tr("No weather recorded for this day yet. The best-day strip above uses the forecast.")}</p>`;
  v.innerHTML=`${thead("Spray check",esc(f.name)+" · "+esc(R.crops[f.crop].name))}${bestDayHtml(SPK)}<section class="livesp" id="livesp"></section><div class="spbar"><div class="splg">${LV.map(([c,l],i)=>`<span><i style="background:${col(i)}"></i>${tr(l)}</span>`).join("")}</div><div class="spnav"><button class="btn sm ghost" data-spd="-1" aria-label="${tr("Previous day")}">‹</button><b>${fmtw(d)}</b><button class="btn sm ghost" data-spd="1" aria-label="${tr("Next day")}">›</button></div></div>
<div class="spgrid"><div class="maps">${map}</div>${card}</div>
<p class="note">Rules: wind 3 to 10 mph (UGA, UNL); vapor risk in the upper 80s and 90s and inversion risk in calm air (UNL CropWatch). Gust, cool-weather and rain cut-offs are Claude's thresholds. Always follow the product label.</p>`;paintLive();loadLiveHours(SPK)};
TOOLDV.spray=()=>drawSpray();
document.addEventListener("click",e=>{const b=e.target.closest("[data-spd]");if(!b||!M)return;SPD=Math.max(-M.T+M.P,Math.min(13,SPD+(+b.dataset.spd)));drawSpray()});

/* ---------- live hours and the sidebar forecast from Open-Meteo (works anywhere) ---------- */
const WMO={0:"Clear",1:"Mostly clear",2:"Partly cloudy",3:"Cloudy",45:"Fog",48:"Fog",51:"Light drizzle",53:"Drizzle",55:"Heavy drizzle",61:"Light rain",63:"Rain",65:"Heavy rain",66:"Freezing rain",67:"Freezing rain",71:"Light snow",73:"Snow",75:"Heavy snow",77:"Snow grains",80:"Showers",81:"Showers",82:"Heavy showers",85:"Snow showers",86:"Snow showers",95:"Thunderstorms",96:"Thunderstorms, hail",99:"Thunderstorms, hail"};
const compass=d=>d==null?"":["N","NE","E","SE","S","SW","W","NW"][Math.round(((d%360)+360)%360/45)%8];
const fieldLL=loc=>{const f=M&&M.f;if(f&&f.loc==loc&&f.lat!=null&&f.lon!=null)return[f.lat,f.lon];const L=W[loc];return[L.lat,L.lon]};
loadLiveHours=async function(loc,force){const L=W[loc];if(!L||L.lat==null)return;const c=LIVE[loc];if(c&&!force&&(c.st=="load"||(Date.now()-(c.at||0)<36e5)))return;
  LIVE[loc]={st:"load"};paintLive();
  try{const [la,lo]=fieldLL(loc);const r=await fetch(`${OMF}?latitude=${la}&longitude=${lo}&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,precipitation_probability,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=4`,{signal:AbortSignal.timeout(12000)});const d=await r.json();if(!r.ok||d.error)throw 0;
    const tz=d.timezone,H=d.hourly,now=Date.now()-36e5;const hrs=H.time.map((t,i)=>{const at=new Date(Date.parse(t+":00Z")-(d.utc_offset_seconds||0)*1000);const o={t:at,temp:Math.round(H.temperature_2m[i]),ws:Math.round(H.wind_speed_10m[i]),pop:H.precipitation_probability?Math.round(H.precipitation_probability[i]||0):0,dir:compass(H.wind_direction_10m[i]),sf:WMO[H.weather_code&&H.weather_code[i]]||""};o.h=+t.slice(11,13);o.k=t.slice(0,10);Object.assign(o,hrLv(o));return o}).filter(x=>x.t.getTime()>=now).slice(0,96);
    LIVE[loc]={st:"ok",at:Date.now(),hrs,tz}}catch(e){LIVE[loc]={st:"err",at:Date.now()}}paintLive()};
{const _lh=liveHtml;liveHtml=function(loc){return _lh(loc).replace("weather.gov",esc("Open-Meteo")).replace(tr("weather.gov couldn't be reached from this view. Open the calendar in the Claude desktop app or its own browser tab for live hours. The week above uses recorded weather."),tr("The live forecast couldn't be reached from this view. The week above uses recorded weather."))}}
loadNws=async function(){const L=W[M.f.loc];if(L.lat==null)return;NWS={st:"load"};drawNws();
  try{const [la,lo]=fieldLL(M.f.loc);const r=await fetch(`${OMF}?latitude=${la}&longitude=${lo}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=7`,{signal:AbortSignal.timeout(12000)});const d=await r.json();if(!r.ok||d.error)throw 0;const D=d.daily;
    NWS={st:"ok",loc:M.f.loc,per:D.time.map((t,i)=>({name:new Date(t+"T12:00:00").toLocaleDateString(LOC,{weekday:"short",month:"short",day:"numeric"}),temperature:`${Math.round(D.temperature_2m_max[i])}° / ${Math.round(D.temperature_2m_min[i])}`,temperatureUnit:"F",shortForecast:`${tr(WMO[D.weather_code[i]]||"")}${D.precipitation_probability_max?` · ${D.precipitation_probability_max[i]||0}% ${tr("rain")}`:""}`,windSpeed:`${Math.round(D.wind_speed_10m_max[i])} mph`,windDirection:compass(D.wind_direction_10m_dominant[i])}))}}
  catch(e){NWS={st:"err"}}drawNws()};
{const _dn=drawNws;drawNws=function(){_dn();const b=$("nws");if(!b)return;b.innerHTML=b.innerHTML.replace("Load the live NWS forecast",tr("Load the live forecast")).replace("Loading from weather.gov…",tr("Loading the forecast…")).replace("The National Weather Service couldn't be reached from here. In the installed desktop app or a browser tab it may work.",tr("The forecast couldn't be reached from here.")).replace("Live from the National Weather Service for the real today.",tr("Live from Open-Meteo for this field's coordinates, for the real today."))}}
{const _sb=sideExtra;sideExtra=function(){return _sb().replace("<span>weather.gov</span>","<span>Open-Meteo</span>")}}

/* the forecast for Open-Meteo places feeds the calendar's next 7 days */
{const _m=model;model=function(){const f=F(),L=W[f.loc];
  const r=_m();if(L&&L.om&&L.fcst){for(let k=1;k<=7;k++){const d=r.T+k,x=L.fcst[iso(d)];if(x&&(r.act.hi[d]==null||r.fill.has(d)))r.fc[d]={hi:x.hi,lo:x.lo,pr:x.pr}}}return r}}

Object.assign(DICT.es,{"Your places":"Sus lugares","Place":"Lugar","Area (optional)":"Zona (opcional)","Anywhere in the world":"En cualquier parte del mundo","US station (Georgia, Nebraska)":"Estación de EE. UU. (Georgia, Nebraska)","Town, district or region, e.g. Ludhiana, Punjab":"Pueblo, distrito o región, p. ej. Ludhiana, Punjab","Search":"Buscar","No places found. Try a nearby town, or enter latitude and longitude.":"No se encontraron lugares. Pruebe un pueblo cercano o escriba latitud y longitud.","Latitude and longitude (optional, for exact field weather)":"Latitud y longitud (opcional, para el clima exacto del campo)","Latitude":"Latitud","Longitude":"Longitud","Use these coordinates":"Usar estas coordenadas","Use my location":"Usar mi ubicación","Loading 10 years of daily weather and the 16-day forecast…":"Cargando 10 años de clima diario y el pronóstico de 16 días…","Weather couldn't be loaded":"No se pudo cargar el clima","Try again":"Intentar de nuevo","Daily highs, lows, rain and wind from Open-Meteo":"Máximas, mínimas, lluvia y viento diarios de Open-Meteo","full seasons":"temporadas completas","through":"hasta","plus a 16-day forecast.":"más un pronóstico de 16 días.","Where":"Dónde","Crop":"Cultivo","Planting":"Siembra","Details":"Detalles","Any crop, e.g. basmati rice, cassava, tomato":"Cualquier cultivo, p. ej. arroz basmati, yuca, tomate","Variety or type (optional)":"Variedad o tipo (opcional)","e.g. 120-day variety, kharif season, irrigated":"p. ej. variedad de 120 días, temporada de lluvias, con riego","Already built for this place":"Ya creado para este lugar","An open-weight model on Groq reads papers and extension guides for this crop and place, then builds the stages and jobs. It takes about half a minute.":"Un modelo abierto en Groq lee artículos y guías de extensión para este cultivo y lugar, y arma las etapas y los trabajos. Tarda cerca de medio minuto.","To build a calendar for a new crop, connect Groq first.":"Para crear el calendario de un cultivo nuevo, conecte Groq primero.","Set up Groq":"Configurar Groq","Build crop calendar":"Crear calendario del cultivo","Usual window here":"Ventana habitual aquí","Past seasons and normals fill in the weather after today.":"Las temporadas pasadas y los promedios completan el clima después de hoy.","Pick a date between":"Elija una fecha entre","and":"y","Couldn't build the calendar":"No se pudo crear el calendario","Starting…":"Iniciando…","Searching papers and browsing the web…":"Buscando artículos y navegando la web…","Building the calendar from":"Creando el calendario con","sources…":"fuentes…","Web browsing didn't finish":"La navegación web no terminó","No matching papers on OpenAlex.":"No hay artículos que coincidan en OpenAlex.","Research papers":"Artículos de investigación","Research paper":"Artículo de investigación","cited":"citado","free to read":"lectura gratuita","web guides":"guías web","research papers":"artículos","Connect Groq first: Learn → Resources → Search engine.":"Conecte Groq primero: Aprender → Recursos → Motor de búsqueda.","Your worker is out of date. In the worker folder run: npx wrangler deploy":"Su worker está desactualizado. En la carpeta worker ejecute: npx wrangler deploy","Groq is busy or the request is too big for your plan right now.":"Groq está ocupado o la solicitud es muy grande para su plan ahora.","The model's answer couldn't be read. Try again.":"No se pudo leer la respuesta del modelo. Intente de nuevo.","The model gave too few stages. Try again.":"El modelo dio muy pocas etapas. Intente de nuevo.","Latitude must be -90 to 90 and longitude -180 to 180.":"La latitud va de -90 a 90 y la longitud de -180 a 180.","Location isn't available here. Type the coordinates instead.":"La ubicación no está disponible aquí. Escriba las coordenadas.","Load the live forecast":"Cargar el pronóstico en vivo","Loading the forecast…":"Cargando el pronóstico…","The forecast couldn't be reached from here.":"No se pudo obtener el pronóstico desde aquí.","Live from Open-Meteo for this field's coordinates, for the real today.":"En vivo de Open-Meteo para las coordenadas de este campo, para el día de hoy real.","The live forecast couldn't be reached from this view. The week above uses recorded weather.":"No se pudo obtener el pronóstico en vivo. La semana de arriba usa el clima registrado.","Wind, temperature and rain: Open-Meteo for this field's coordinates (daily maximum wind).":"Viento, temperatura y lluvia: Open-Meteo para las coordenadas de este campo (viento máximo diario).","No weather recorded for this day yet. The best-day strip above uses the forecast.":"Aún no hay clima registrado para este día. La franja de arriba usa el pronóstico.","Previous day":"Día anterior","Next day":"Día siguiente","No weather records for this place.":"No hay registros de clima para este lugar.","Pick a place first.":"Elija un lugar primero.","Model's estimate":"Estimación del modelo"});
Object.assign(DICT.pt,{"Your places":"Seus locais","Place":"Local","Area (optional)":"Área (opcional)","Anywhere in the world":"Em qualquer lugar do mundo","US station (Georgia, Nebraska)":"Estação dos EUA (Geórgia, Nebraska)","Town, district or region, e.g. Ludhiana, Punjab":"Cidade, distrito ou região, ex.: Ludhiana, Punjab","Search":"Buscar","No places found. Try a nearby town, or enter latitude and longitude.":"Nenhum local encontrado. Tente uma cidade próxima ou digite latitude e longitude.","Latitude and longitude (optional, for exact field weather)":"Latitude e longitude (opcional, para o clima exato do talhão)","Latitude":"Latitude","Longitude":"Longitude","Use these coordinates":"Usar estas coordenadas","Use my location":"Usar minha localização","Loading 10 years of daily weather and the 16-day forecast…":"Carregando 10 anos de clima diário e a previsão de 16 dias…","Weather couldn't be loaded":"Não foi possível carregar o clima","Try again":"Tentar de novo","Daily highs, lows, rain and wind from Open-Meteo":"Máximas, mínimas, chuva e vento diários do Open-Meteo","full seasons":"safras completas","through":"até","plus a 16-day forecast.":"mais uma previsão de 16 dias.","Where":"Onde","Crop":"Cultura","Planting":"Plantio","Details":"Detalhes","Any crop, e.g. basmati rice, cassava, tomato":"Qualquer cultura, ex.: arroz basmati, mandioca, tomate","Variety or type (optional)":"Variedade ou tipo (opcional)","e.g. 120-day variety, kharif season, irrigated":"ex.: variedade de 120 dias, safra das águas, irrigado","Already built for this place":"Já criado para este local","An open-weight model on Groq reads papers and extension guides for this crop and place, then builds the stages and jobs. It takes about half a minute.":"Um modelo aberto no Groq lê artigos e guias de extensão para esta cultura e local, e monta as fases e tarefas. Leva cerca de meio minuto.","To build a calendar for a new crop, connect Groq first.":"Para criar o calendário de uma nova cultura, conecte o Groq primeiro.","Set up Groq":"Configurar o Groq","Build crop calendar":"Criar calendário da cultura","Usual window here":"Janela usual aqui","Past seasons and normals fill in the weather after today.":"Safras passadas e normais completam o clima depois de hoje.","Pick a date between":"Escolha uma data entre","and":"e","Couldn't build the calendar":"Não foi possível criar o calendário","Starting…":"Iniciando…","Searching papers and browsing the web…":"Buscando artigos e navegando na web…","Building the calendar from":"Montando o calendário com","sources…":"fontes…","Web browsing didn't finish":"A navegação na web não terminou","No matching papers on OpenAlex.":"Nenhum artigo correspondente no OpenAlex.","Research papers":"Artigos científicos","Research paper":"Artigo científico","cited":"citado","free to read":"leitura gratuita","web guides":"guias da web","research papers":"artigos","Connect Groq first: Learn → Resources → Search engine.":"Conecte o Groq primeiro: Aprender → Recursos → Mecanismo de busca.","Your worker is out of date. In the worker folder run: npx wrangler deploy":"Seu worker está desatualizado. Na pasta worker rode: npx wrangler deploy","Groq is busy or the request is too big for your plan right now.":"O Groq está ocupado ou o pedido é grande demais para seu plano agora.","The model's answer couldn't be read. Try again.":"Não foi possível ler a resposta do modelo. Tente de novo.","The model gave too few stages. Try again.":"O modelo deu poucas fases. Tente de novo.","Latitude must be -90 to 90 and longitude -180 to 180.":"A latitude vai de -90 a 90 e a longitude de -180 a 180.","Location isn't available here. Type the coordinates instead.":"A localização não está disponível aqui. Digite as coordenadas.","Load the live forecast":"Carregar a previsão ao vivo","Loading the forecast…":"Carregando a previsão…","The forecast couldn't be reached from here.":"Não foi possível obter a previsão daqui.","Live from Open-Meteo for this field's coordinates, for the real today.":"Ao vivo do Open-Meteo para as coordenadas deste talhão, para o dia de hoje real.","The live forecast couldn't be reached from this view. The week above uses recorded weather.":"Não foi possível obter a previsão ao vivo. A semana acima usa o clima registrado.","Wind, temperature and rain: Open-Meteo for this field's coordinates (daily maximum wind).":"Vento, temperatura e chuva: Open-Meteo para as coordenadas deste talhão (vento máximo diário).","No weather recorded for this day yet. The best-day strip above uses the forecast.":"Ainda não há clima registrado para este dia. A faixa acima usa a previsão.","Previous day":"Dia anterior","Next day":"Próximo dia","No weather records for this place.":"Sem registros de clima para este local.","Pick a place first.":"Escolha um local primeiro.","Model's estimate":"Estimativa do modelo"});

/* example fields only show until the person sets up their own; say so clearly */
{const _dv=drawView;drawView=function(){_dv.apply(this,arguments);const vm=document.querySelector(".vmain");if(!vm||!M)return;let b=$("demobar");
  const none=!fields.some(isOwn);document.body.classList.toggle("nofld",none);
  const pc=$("plaincal");
  if(none){if(!b){vm.insertAdjacentHTML("afterbegin",`<div id="demobar" class="demobar empty">${ico("fields",22)}<div><b>${tr("No fields yet")}</b><span>${tr("Set up a field to get its calendar: any crop, anywhere, from your planting date.")}</span></div><button class="btn pri" id="demowiz">${ico("plus",14)} ${tr("Set up my field")}</button></div><div id="plaincal"></div>`)}drawPlain()}
  else{if(b)b.remove();if(pc)pc.remove()}}}
/* with no fields, a plain month calendar */
let PLM=0;
function drawPlain(){const el=$("plaincal");if(!el)return;const n=new Date(),y=n.getFullYear(),m=n.getMonth()+PLM,first=new Date(y,m,1),nd=new Date(y,m+1,0).getDate(),lead=first.getDay(),today=PLM==0?n.getDate():-1;
  const wd=[...Array(7)].map((_,i)=>new Date(2023,0,1+i).toLocaleDateString(LOC,{weekday:"short"}));
  const cells=[];for(let i=0;i<lead;i++)cells.push(`<div class="pday x"></div>`);for(let d=1;d<=nd;d++){const isT=new Date(y,m,d).toDateString()==n.toDateString();cells.push(`<div class="pday${isT?" today":""}${new Date(y,m,d)<new Date(n.getFullYear(),n.getMonth(),n.getDate())?" past":""}"><span class="num">${d}</span></div>`)}while(cells.length%7)cells.push(`<div class="pday x"></div>`);
  el.innerHTML=`<div class="mhead"><h2>${esc(first.toLocaleDateString(LOC,{month:"long"}))} <span>${first.getFullYear()}</span></h2><div class="navs"><button class="nb" data-plm="-1" aria-label="${tr("Previous month")}">‹</button><button class="nb" data-plm="0">${tr("Today")}</button><button class="nb" data-plm="1" aria-label="${tr("Next month")}">›</button></div></div>
<div class="pgrid">${wd.map(w=>`<div class="pwd">${esc(w)}</div>`).join("")}${cells.join("")}</div>`}
document.addEventListener("click",e=>{const b=e.target.closest("[data-plm]");if(!b)return;const k=+b.dataset.plm;PLM=k?PLM+k:0;drawPlain()});
document.addEventListener("click",e=>{if(e.target.closest("#demowiz"))wizOpen()});
Object.assign(DICT.es,{"This is an example field. Set up your own: any crop, anywhere, starting from your planting date.":"Este es un campo de ejemplo. Configure el suyo: cualquier cultivo, en cualquier lugar, desde su fecha de siembra.","Set up my field":"Configurar mi campo"});
Object.assign(DICT.pt,{"This is an example field. Set up your own: any crop, anywhere, starting from your planting date.":"Este é um talhão de exemplo. Configure o seu: qualquer cultura, em qualquer lugar, a partir da data de plantio.","Set up my field":"Configurar meu talhão"});

/* fields map: only the places that hold the person's fields (state outline for US stations, a zoomed lat/lon frame elsewhere) */
mapSvg=function(){const pins={};eachField((f,m)=>{const pi=phaseAt(m.T);(pins[f.loc]=pins[f.loc]||[]).push({f,c:pi>=0?stC(pi):PLANT,n:pi>=0?m.stages[pi].n:"Planted"})});
  const locs=Object.keys(pins),regs=[...new Set(locs.map(k=>W[k].region))];
  const pinG=(x,y,ps,lab)=>`<g><text x="${x+ps.length*13+4}" y="${y+4}" class="mtx">${esc(lab)}</text>${ps.map((p,i)=>`<g class="mpin" data-field="${esc(p.f.id)}" tabindex="0" role="button" aria-label="${esc(p.f.name)}, ${esc(p.n)}"><title>${esc(p.f.name)}: ${esc(p.n)}</title><circle cx="${x+i*13}" cy="${y}" r="7.5" style="fill:${p.c}" stroke="var(--solid)" stroke-width="2"/></g>`).join("")}</g>`;
  return`<div class="maps">${regs.map(r=>{const here=locs.filter(k=>W[k].region==r);const poly=typeof STATES!="undefined"&&STATES[r];
    if(poly){const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),k=Math.cos((y0+y1)/2*Math.PI/180),sc=300/((x1-x0)*k),w=(x1-x0)*k*sc,h=(y1-y0)*sc,X=lon=>(lon-x0)*k*sc+10,Yy=lat=>(y1-lat)*sc+10;
      return`<figure class="map"><figcaption>${esc(R.regions[r])}</figcaption><svg viewBox="0 0 ${w+20} ${h+20}" role="img"><path d="M${poly.map(p=>X(p[0]).toFixed(1)+","+Yy(p[1]).toFixed(1)).join("L")}Z" class="mst"/>${here.map(k2=>pinG(X(W[k2].lon),Yy(W[k2].lat),pins[k2],W[k2].name.split(",")[0])).join("")}</svg></figure>`}
    const la=here.map(k2=>W[k2].lat),lo=here.map(k2=>W[k2].lon),pad=4,a0=Math.min(...lo)-pad,a1=Math.max(...lo)+pad,b0=Math.min(...la)-pad,b1=Math.max(...la)+pad,k=Math.cos((b0+b1)/2*Math.PI/180),sc=Math.min(420/((a1-a0)*k),260/(b1-b0)),w=(a1-a0)*k*sc,h=(b1-b0)*sc,X=v=>(v-a0)*k*sc+10,Yy=v=>(b1-v)*sc+10;
    const step=(b1-b0)>30?10:(b1-b0)>12?5:2,gl=[];for(let v=Math.ceil(b0/step)*step;v<=b1;v+=step)gl.push(`<line x1="10" x2="${w+10}" y1="${Yy(v)}" y2="${Yy(v)}" class="wgl"/><text x="12" y="${Yy(v)-3}" class="wgt">${v}°</text>`);for(let v=Math.ceil(a0/step)*step;v<=a1;v+=step)gl.push(`<line y1="10" y2="${h+10}" x1="${X(v)}" x2="${X(v)}" class="wgl"/>`);
    return`<figure class="map wmap"><figcaption>${esc(R.regions[r])}</figcaption><svg viewBox="0 0 ${w+20} ${h+20}" role="img"><rect x="10" y="10" width="${w}" height="${h}" rx="10" class="mst"/>${gl.join("")}${here.map(k2=>pinG(X(W[k2].lon),Yy(W[k2].lat),pins[k2],W[k2].name.split(",")[0])).join("")}</svg></figure>`}).join("")}</div>`};
Object.assign(DICT.es,{"Each field starts on its planting day. Tap a field to open it.":"Cada campo empieza en su día de siembra. Toque un campo para abrirlo.","Each field starts on its planting day. Use the arrows at the top to move through the season.":"Cada campo empieza en su día de siembra. Use las flechas de arriba para recorrer la temporada.","real forecast from now on.":"pronóstico real desde ahora."});
Object.assign(DICT.pt,{"Each field starts on its planting day. Tap a field to open it.":"Cada talhão começa no dia do plantio. Toque em um talhão para abri-lo.","Each field starts on its planting day. Use the arrows at the top to move through the season.":"Cada talhão começa no dia do plantio. Use as setas no topo para percorrer a safra.","real forecast from now on.":"previsão real a partir de agora."});

/* ---------- one button to jump between today and the planting day ---------- */
{const seg=document.querySelector(".seg #tfwd");if(seg)seg.parentNode.insertAdjacentHTML("afterend",`<button class="jumpd" id="jumpd" type="button"></button>`)}
/* for a season still to come it moves the calendar between this month and the planting month */
function paintJump(){const b=$("jumpd");if(!b||!M)return;let to;
  if(M.pre)to=S.view==monIdx(M.now)?"plant":"today";else{const tI=Math.min(M.LD,M.now);to=M.T!=M.P?"plant":tI>M.P?"today":""}
  b.hidden=!to;b.dataset.to=to||"";
  b.innerHTML=to=="plant"?`<span style="color:${PLANT}">◆</span> ${tr("Planting day")}`:`● ${tr("Today")}`;b.title=to=="plant"?`${tr("Go to the planting day")} (${fmt(M.P)})`:tr("Go to today");
  const sl=document.querySelector(".seg .sl");if(sl)sl.textContent=M.f.demo?tr("Demo date"):tr("Date")}
document.addEventListener("click",e=>{const b=e.target.closest("#jumpd");if(!b||!M||!b.dataset.to)return;const toP=b.dataset.to=="plant";S.day=null;S.wk=null;S.pop=0;
  if(M.pre){S.t=0;S.view=monIdx(toP?M.P:M.now);if(S.mode!="month"&&S.mode!="week")S.mode="month";render();return}
  S.t=toP?0:Math.max(0,Math.min(M.LD,M.now)-M.P);S.view=null;render()});

/* ---------- Sources: where each date and job came from; remove what looks wrong ---------- */
VIEWS.push("srcs");SECS.learn.m=SECS.learn.m.filter(x=>x[0]!="srcs");SECS.learn.m.splice(2,0,["srcs","Sources"]);
const packKey=()=>Object.keys(packs).find(k=>packs[k]===M.C)||null;
function drawSources(){const v=$("v_srcs");if(!v)return;const C=M.C,pk=packKey(),own=!!pk,used={},est=[];
  const note=(key,what,kind,ref)=>{if(!key){est.push({what,kind,ref});return}(used[key]=used[key]||[]).push({what,kind,ref})};
  note(C.plant.src,tr("Planting window"),"plant");(C.plant.checks||[]).forEach((c,i)=>note(c.src,c.t,"check",i));
  C.stages.forEach((s,i)=>{if(s.by=="ai"||s.by=="claude")est.push({what:s.n,kind:"stage",ref:i,by:s.by});note(s.src,s.n,"stage",i)});
  C.jobs.forEach((j,i)=>{if(j.by=="ai"||j.by=="claude")est.push({what:j.t,kind:"job",ref:i,by:j.by});note(j.src,j.t,"job",i)});
  const gen=pk?"src_"+pk:null,mk=C.made;
  const rows=Object.entries(used).filter(([k])=>R.sources[k]).sort((a,b)=>(a[0]==gen)-(b[0]==gen)||b[1].length-a[1].length).map(([k,its])=>{const s=R.sources[k],u=httpsOnly(s.u);
    return`<article class="srcr${k==gen?" gen":""}"><div class="srcb"><div class="rqt"><span class="rk">${k==gen?tr("Model summary"):/doi\.org|openalex|\.pdf$/i.test(s.u||"")?tr("Paper"):tr("Source")}</span><span class="note">${esc(hostOf(s.u))}</span></div><b>${u?`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s.t)}</a>`:esc(s.t)}</b>
<div class="srcu">${tr("Used for")}: ${its.map(x=>`<span class="srci k-${x.kind}">${esc(x.what)}</span>`).join("")}</div></div>
<div class="rqa">${u?`<a class="btn sm ghost" href="${esc(u)}" target="_blank" rel="noopener">${tr("Open")}</a>`:""}${own&&k!=gen?`<button class="btn sm" data-srcrm="${esc(k)}" title="${esc(tr("Stop using this source. Items that cited it become the model's estimate."))}">${tr("Remove source")}</button>`:""}</div></article>`}).join("");
  const items=[...C.stages.map((s,i)=>({kind:"stage",i,name:s.n,when:`${tr("day")} ${s.dap!=null?s.dap:"?"}`,src:s.src,by:s.by})),...C.jobs.map((j,i)=>({kind:"job",i,name:j.t,when:`${tr("day")} ${Array.isArray(j.dap)?j.dap.join("–"):j.dap!=null?j.dap:j.stage||"?"}${j.every?` · ${tr("every")} ${j.every}`:""}`,src:j.src,by:j.by}))];
  v.innerHTML=`<div class="mhead"><h2>${tr("Sources")}</h2></div>
<p class="note">${esc(C.name)}: ${mk?`${tr("built by")} ${esc(String(mk.model||"").replace("openai/",""))} ${tr("on")} ${new Date(mk.at).toLocaleDateString(LOC,{month:"short",day:"numeric",year:"numeric"})} ${tr("from")} ${mk.nsrc} ${tr("sources")}.`:tr("a reviewed rule pack that ships with the calendar.")} ${tr("Check each source. If one looks wrong, remove it: what it supported becomes the model's estimate, and you can remove that item too.")}</p>
${mk&&mk.notes&&mk.notes.length?`<p class="note rnotes">${mk.notes.map(esc).join(" · ")}</p>`:""}
<div class="psec">${tr("Sources used")} <span class="note">${Object.keys(used).filter(k=>R.sources[k]).length}</span></div><div class="srcl">${rows||`<p class="note">${tr("No sources.")}</p>`}</div>
<div class="psec">${tr("Every stage and job")}</div><div class="srcit">${items.map(x=>`<div class="srcrow"><span class="srck k-${x.kind}">${tr(x.kind=="stage"?"Stage":"Job")}</span><b>${esc(x.name)}</b><span class="note">${esc(x.when)}</span><span class="note srcfrom">${x.by=="ai"||x.by=="claude"?`<span class="mine">${estL(x)}</span>`:""}${x.src&&R.sources[x.src]&&x.src!=gen?esc(R.sources[x.src].t.slice(0,70)):""}</span>${own&&(x.kind=="job"||C.stages.length>3)?`<button class="rx" data-srcdel="${x.kind}:${x.i}" title="${esc(tr("Remove from this calendar"))}" aria-label="${esc(tr("Remove from this calendar"))}">×</button>`:""}</div>`).join("")}</div>
${own?"":`<p class="note">${tr("This pack is built in, so its sources can't be removed here. Packs that Groq builds for your fields can be edited.")}</p>`}`}
TOOLDV.srcs=drawSources;
document.addEventListener("click",e=>{if(!M)return;const r=e.target.closest("[data-srcrm]");const pk=packKey();
  if(r&&pk){const k=r.dataset.srcrm,C=packs[pk],gen="src_"+pk,fix=x=>{if(x.src==k){x.src=gen;x.by="ai"}};fix(C.plant);(C.plant.checks||[]).forEach(fix);C.stages.forEach(fix);C.jobs.forEach(fix);if(C.srcs)delete C.srcs[k];
    RES=RES.filter(x=>!(x.crop==pk&&R.sources[k]&&x.url==R.sources[k].u));saveRes();delete R.sources[k];save2();render();return}
  const d=e.target.closest("[data-srcdel]");if(d&&pk){const [kind,i]=d.dataset.srcdel.split(":"),C=packs[pk];if(kind=="job")C.jobs.splice(+i,1);else if(C.stages.length>3)C.stages.splice(+i,1);save2();render()}});
{const _dv2=drawView;drawView=function(){_dv2.apply(this,arguments);paintJump()}}
Object.assign(DICT.es,{"Planting day":"Día de siembra","Go to the planting day":"Ir al día de siembra","Go to today":"Ir a hoy","Date":"Fecha","Sources":"Fuentes","Model summary":"Resumen del modelo","Paper":"Artículo","Source":"Fuente","Used for":"Usado para","Remove source":"Quitar fuente","Stop using this source. Items that cited it become the model's estimate.":"Dejar de usar esta fuente. Lo que la citaba pasa a ser estimación del modelo.","built by":"creado por","on":"el","from":"con","a reviewed rule pack that ships with the calendar.":"un paquete revisado que viene con el calendario.","Check each source. If one looks wrong, remove it: what it supported becomes the model's estimate, and you can remove that item too.":"Revise cada fuente. Si una parece incorrecta, quítela: lo que respaldaba pasa a ser estimación del modelo, y también puede quitar ese elemento.","Sources used":"Fuentes usadas","No sources.":"Sin fuentes.","Every stage and job":"Cada etapa y trabajo","Stage":"Etapa","Job":"Trabajo","day":"día","every":"cada","Remove from this calendar":"Quitar de este calendario","This pack is built in, so its sources can't be removed here. Packs that Groq builds for your fields can be edited.":"Este paquete viene incluido, así que sus fuentes no se pueden quitar aquí. Los paquetes que Groq crea para sus campos sí se pueden editar."});
Object.assign(DICT.pt,{"Planting day":"Dia do plantio","Go to the planting day":"Ir para o dia do plantio","Go to today":"Ir para hoje","Date":"Data","Sources":"Fontes","Model summary":"Resumo do modelo","Paper":"Artigo","Source":"Fonte","Used for":"Usado para","Remove source":"Remover fonte","Stop using this source. Items that cited it become the model's estimate.":"Parar de usar esta fonte. O que a citava vira estimativa do modelo.","built by":"criado por","on":"em","from":"com","a reviewed rule pack that ships with the calendar.":"um pacote revisado que vem com o calendário.","Check each source. If one looks wrong, remove it: what it supported becomes the model's estimate, and you can remove that item too.":"Confira cada fonte. Se uma parecer errada, remova: o que ela apoiava vira estimativa do modelo, e você também pode remover esse item.","Sources used":"Fontes usadas","No sources.":"Sem fontes.","Every stage and job":"Cada fase e tarefa","Stage":"Fase","Job":"Tarefa","day":"dia","every":"a cada","Remove from this calendar":"Remover deste calendário","This pack is built in, so its sources can't be removed here. Packs that Groq builds for your fields can be edited.":"Este pacote vem incluído, então suas fontes não podem ser removidas aqui. Pacotes que o Groq cria para seus talhões podem ser editados."});

Object.assign(DICT.es,{"Ready-made for this place (or type any other crop above)":"Listos para este lugar (o escriba cualquier otro cultivo arriba)"});
Object.assign(DICT.pt,{"Ready-made for this place (or type any other crop above)":"Prontos para este local (ou digite qualquer outra cultura acima)"});

/* editing a field: name, date and acres here; a different place or crop goes through the open setup */
$("editf").addEventListener("click",()=>{setTimeout(()=>{const b=$("ebody");if(!b)return;["f_loc","f_crop"].forEach(id=>{const el=$(id);if(el){const l=el.closest("label")||el;l.hidden=true}});
  const pl=$("f_plant");if(pl&&W[M.f.loc]&&W[M.f.loc].om){const ys=Object.keys(W[M.f.loc].yrs).sort();pl.min=ys[0]+"-01-01";pl.max=ys.at(-1)+"-12-31"}
  if(!$("ewiz")){const f=b.querySelector("form")||b;f.insertAdjacentHTML("beforeend",`<p class="note" id="ewiz">${esc(M.L.name)} · ${esc(M.C.name)}. ${tr("For a different place or crop,")} <button type="button" class="lnk" id="ewizgo">${tr("set up a new field")}</button>.</p>`)}},0)});
document.addEventListener("click",e=>{if(e.target.closest("#ewizgo")){$("esheet").hidden=true;wizOpen()}});
Object.assign(DICT.es,{"For a different place or crop,":"Para otro lugar u otro cultivo,","set up a new field":"configure un campo nuevo"});
Object.assign(DICT.pt,{"For a different place or crop,":"Para outro local ou outra cultura,","set up a new field":"configure um novo talhão"});
Object.assign(DICT.es,{"in":"en","Not planted yet":"Aún sin sembrar","Planting is":"La siembra es en","days away":"días","Dates are planned from typical weather here and update as the season comes in.":"Las fechas se planean con el clima típico de aquí y se actualizan a medida que avanza la temporada."});
Object.assign(DICT.pt,{"in":"em","Not planted yet":"Ainda não plantado","Planting is":"O plantio é em","days away":"dias","Dates are planned from typical weather here and update as the season comes in.":"As datas são planejadas com o clima típico daqui e se atualizam conforme a safra avança."});
Object.assign(DICT.es,{"Estimate · FAO-56":"Estimación · FAO-56"});Object.assign(DICT.pt,{"Estimate · FAO-56":"Estimativa · FAO-56"});
Object.assign(DICT.es,{"No fields yet":"Aún no hay campos","Set up a field to get its calendar: any crop, anywhere, from your planting date.":"Configure un campo para ver su calendario: cualquier cultivo, en cualquier lugar, desde su fecha de siembra.","Delete field":"Borrar campo","Tap again to delete":"Toque otra vez para borrar"});
Object.assign(DICT.pt,{"No fields yet":"Ainda sem talhões","Set up a field to get its calendar: any crop, anywhere, from your planting date.":"Configure um talhão para ver o calendário: qualquer cultura, em qualquer lugar, a partir da data de plantio.","Delete field":"Excluir talhão","Tap again to delete":"Toque de novo para excluir"});
