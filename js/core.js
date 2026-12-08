/* Crop Calendar · core.js · Utilities, saved state, and the crop model (heat units, stage and job dates). */
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let W=null,R=null,M=null,DESK=null,DESK0=null;
const SAMPLE=[{id:"f1",name:"North pivot",crop:"peanut",loc:"tifton",plant:"2026-05-12"},{id:"f4",name:"Tifton corn",crop:"corn_ga",loc:"tifton",plant:"2026-03-25"}];
const DEMOIDS=new Set(SAMPLE.map(x=>x.id));let SHOWDEMO=store.get("cc_demo2",0);
const isOwn=f=>f&&!f.demo&&!DEMOIDS.has(f.id);
function ownFields(){const a=store.get("cc_fields",[]);return(Array.isArray(a)?a:[]).filter(isOwn)}
function buildFields(own){own=(own||ownFields()).filter(isOwn);return[...own,...((SHOWDEMO||!own.length)?SAMPLE.map(x=>({...x,demo:1})):[])]}
let fields=buildFields();
let done=store.get("cc_done",{}),moved=store.get("cc_moved",{}),mytasks=store.get("cc_tasks",{f1:[{id:"t1",d:"2026-06-20",t:"Pull soil samples, north end",done:true},{id:"t2",d:"2026-07-03",t:"Call crop consultant about leaf spot",done:false}]}),notes=store.get("cc_notes",{f1:{"2026-06-24":"Thrips damage fading. Good stand on the west side."}});
let S={fid:store.get("cc_fid",fields[0].id),t:null,view:null,day:null};
const F=()=>fields.find(f=>f.id==S.fid)||fields[0];
let scout=store.get("cc_scout",{});
const save=()=>{store.set("cc_scout",scout);store.set("cc_fields",fields.filter(isOwn));store.set("cc_done",done);store.set("cc_moved",moved);store.set("cc_tasks",mytasks);store.set("cc_notes",notes);store.set("cc_fid",S.fid);save2()};
const yr=()=>F().plant.slice(0,4),DAY=864e5,j1=()=>Date.UTC(+yr(),0,1);
const md=d=>new Date(j1()+d*DAY);
const iso=d=>md(d).toISOString().slice(0,10);
const fromIso=s=>Math.round((Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))-j1())/DAY);
const fmt=d=>md(d).toLocaleDateString(LOC,{month:"short",day:"numeric",timeZone:"UTC"});
const fmtw=d=>md(d).toLocaleDateString(LOC,{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"});
const fmtl=d=>md(d).toLocaleDateString(LOC,{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
const doy=mmdd=>fromIso(yr()+"-"+mmdd);
function rng(seed){let s=seed%2147483647||7;return()=>(s=s*16807%2147483647)/2147483647}
function gauss(r){return Math.sqrt(-2*Math.log(r()+1e-9))*Math.cos(2*Math.PI*r())}
function heat(c,h,l){const C=R.crops[c].heat;if(C.unit=="days")return 1;if(h==null||l==null)return 0;if(C.unit=="DD60")return Math.max(0,(h+l)/2-C.base);if(C.floor){h=Math.max(h,C.floor);l=Math.max(l,C.floor)}return Math.max(0,(Math.min(h,C.cap||200)+l)/2-C.base)}
const pct=(v,p)=>v[Math.min(v.length-1,Math.max(0,Math.round(p*(v.length-1))))];
/* today in the visitor's own time zone */
const todayIso=()=>{const n=new Date();return`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`},todayIdx=()=>fromIso(todayIso());
function lastDay(f){const a=W[f.loc].yrs[f.plant.slice(0,4)].hi;let i=a.length-1;while(i>0&&a[i]==null)i--;return i}
let M_DDNOW=0;
function model(){
  const f=F(),L=W[f.loc],Y=f.plant.slice(0,4),act=L.yrs[Y],C=R.crops[f.crop],P=fromIso(f.plant),END=Math.min(729,((L.norm&&L.norm.hi.length)||365)-1),now=todayIdx();
  /* planting after the last recorded day (a season still to come): fill the rest with normals, marked as filled */
  if(act.hi[P]==null){const fl=new Set(act.fill||[]);for(let d=Math.max(0,P-14);d<=END;d++)if(act.hi[d]==null){act.hi[d]=Math.round(L.norm.hi[d]);act.lo[d]=Math.round(L.norm.lo[d]);act.pr[d]=0;fl.add(d)}act.fill=[...fl]}
  const LD=lastDay(f),pre=isOwn(f)&&now<P;
  if(S.t==null)S.t=isOwn(f)?Math.max(0,Math.min(LD,now)-P):Math.max(0,Math.min(50,LD-P));
  const T=Math.max(P,Math.min(P+S.t,LD));
  const ens=L.good.filter(y=>String(y)!==Y).map(y=>L.yrs[String(y)]);
  const fill=new Set(act.fill||[]);
  const fc={};for(let k=1;k<=7;k++){const d=T+k;if(d>END||act.hi[d]==null||fill.has(d))break;const r=rng(d*13+f.loc.length*7+ +Y);fc[d]={hi:Math.round(act.hi[d]+gauss(r)*k*.45),lo:Math.round(act.lo[d]+gauss(r)*k*.35),pr:act.pr[d]>=5?Math.max(40,88-6*k):Math.min(45,8+5*k)}}
  const hn=d=>heat(f.crop,L.norm.hi[d],L.norm.lo[d]),hd=(y,d)=>y.hi[d]==null?hn(d):heat(f.crop,y.hi[d],y.lo[d]);
  const accd={},rcum={},ncum={},nrc={};let acc=0,rain=0,na=0,nr=0;
  for(let d=P;d<=END;d++){na+=hn(d);nr+=L.norm.pr[d];ncum[d]=na;nrc[d]=nr;if(d<=T){acc+=hd(act,d);rain+=act.pr[d];accd[d]=acc;rcum[d]=rain}}
  const ensCum=ens.map(y=>{const c={};let a=acc;for(let d=T+1;d<=END;d++){const src=(d<=T+7&&act.hi[d]!=null)?act:y;a+=hd(src,d);c[d]=a}return c});
  const proj={};for(let d=T+1;d<=END;d++){const v=ensCum.map(c=>c[d]).sort((a,b)=>a-b);proj[d]=[pct(v,.1),pct(v,.5),pct(v,.9)]}
  const nCum=k=>k<=0?0:ncum[Math.min(END,P+k-1)];
  const byDD=C.model!="dap-heat",vf=(f.gddbl&&byDD&&(C.stages.filter(s=>s.dd!=null&&!s.end).at(-1)||{}).dd)?f.gddbl/C.stages.filter(s=>s.dd!=null&&!s.end).at(-1).dd:(MAT[f.mat||"mid"]||MAT.mid).f;const target=st=>byDD?st.dd*vf:nCum(Math.round(st.dap*vf));
  const pred=g=>{for(let d=P;d<=T;d++)if(accd[d]>=g)return{done:1,lo:d,med:d,hi:d};const v=ensCum.map(c=>{for(let d=T+1;d<=END;d++)if(c[d]>=g)return d;return END+1}).sort((a,b)=>a-b);return{done:0,lo:pct(v,.1),med:pct(v,.5),hi:pct(v,.9)}};
  const stages=C.stages.map(s=>{const o={...s,g:target(s),...pred(target(s))};if(s.end)o.endp=pred(byDD?s.end*vf:nCum(Math.round(s.end*vf)));return o});
  /* day-based packs: weather may stretch or shrink a stage, but only within 85%–120% of its days after planting,
     so a cold spell (no heat) or a hot one can never pile every stage onto the planting week */
  /* degree days first: a stage with a published threshold (e.g. cotton first bloom 775-850 DD60, corn R1 1,486 GDD) is timed
     by the heat this field has actually had, then the forecast, then each past year at this place for the rest of the season.
     Stages without one keep the days-after-planting path below. */
  const SUBDD=new Map();const DDH=!byDD&&C.ddh&&stages.some(s=>s.dd!=null)?C.ddh:null;
  if(DDH){const hu=(h,l)=>{if(h==null||l==null)return null;if(DDH.floor!=null){h=Math.max(h,DDH.floor);l=Math.max(l,DDH.floor)}return Math.max(0,(Math.min(h,DDH.cap||200)+l)/2-DDH.base)};
    const nu=d=>hu(L.norm.hi[d],L.norm.lo[d])||0,uu=(y,d)=>{const v=hu(y.hi[d],y.lo[d]);return v==null?nu(d):v};
    const a2={};let A=0;for(let d=P;d<=T;d++){A+=uu(act,d);a2[d]=A}
    const e2=ens.map(y=>{const c={};let a=A;for(let d=T+1;d<=END;d++){const src=(d<=T+7&&act.hi[d]!=null)?act:y;a+=uu(src,d);c[d]=a}return c});
    const pdd=g=>{for(let d=P;d<=T;d++)if(a2[d]>=g)return{done:1,lo:d,med:d,hi:d};const v=e2.map(c=>{for(let d=T+1;d<=END;d++)if(c[d]>=g)return d;return END+1}).sort((a,b)=>a-b);return{done:0,lo:pct(v,.1),med:pct(v,.5),hi:pct(v,.9)}};
    const mf=C.ddScale?vf:1;M_DDNOW=A;
    for(const s of stages){if(s.dd==null)continue;const r=pdd(s.dd*mf);if(r.med>END)continue;
      const an=typeof anchorOf=="function"?anchorOf(C.crop||C.name,s.n):null;if(an&&(r.med-P<an[1]-10||r.med-P>an[2]+20))continue;/* weather data gap: keep days after planting */
      s._dd=r}
    for(const x of C.stages)for(const y of (x.sub||[]))if(y.dd!=null){const r=pdd(y.dd*mf);if(r.med<=END)SUBDD.set(y,r.med)}/* checked against the regional days below */}
  if(!byDD){const lim=(o,dap)=>{const x=dap*vf,a=P+Math.min(Math.round(x*.85),Math.round(x)-2),b=P+Math.max(Math.round(x*1.2),Math.round(x)+3);for(const k of ["lo","med","hi"])o[k]=Math.max(a,Math.min(b,o[k]));o.lo=Math.min(o.lo,o.med);o.hi=Math.max(o.hi,o.med);o.done=o.med<=T?1:0};
    let prev=P;for(const s of stages){if(s.dap==null)continue;lim(s,s.dap);if(s.med<=prev){const k=prev+1-s.med;s.med+=k;s.lo+=k;s.hi+=k;s.done=s.med<=T?1:0}prev=s.med;if(s.endp&&s.end!=null){lim(s.endp,s.end);if(s.endp.med<=s.med){s.endp.med=s.med+1;s.endp.hi=Math.max(s.endp.hi,s.endp.med)}}}}
  /* published degree-day thresholds are measured in one region (cotton's in the mid-South, corn's in the Corn Belt). Use them where
     they agree with this region's guides (within 15%); where they don't, the regional days after planting win, stretched by this
     season's heat as above, and the stage keeps the degree-day date as a note. */
  if(DDH){let prev=P;for(const s of stages){const r=s._dd;delete s._dd;if(r&&!s.obs){const a=s.med-P,b=r.med-P;if(Math.abs(b-a)<=Math.max(4,.15*a))Object.assign(s,r,{by:"dd",g:s.dd*(C.ddScale?vf:1)});else s.ddoff=r.med}
      if(s.med<=prev){const k=prev+1-s.med;s.med+=k;s.lo+=k;s.hi+=k;s.done=s.med<=T?1:0}prev=s.med}}
  /* harvest follows defoliation by the time the harvest aid needs to work (cotton: 10-14 days) */
  {const df=stages.find(s=>/defoliat|harvest aid|desiccat/i.test(s.n)&&!/harvest$/i.test(s.n.trim())),hv=stages.find(s=>/^harvest\b|\bharvest$/i.test(s.n.trim())&&s!==df);
    if(df&&hv){const gap=C.hvGap||10;if(hv.med<df.med+gap){const k=df.med+gap-hv.med;hv.med+=k;hv.lo+=k;hv.hi+=k;hv.done=hv.med<=T?1:0}}}
  {const ob=obs[f.id]||{};let off=0;const sh=(o,k)=>({...o,med:o.med+k,lo:o.lo+k,hi:o.hi+k});for(const s of stages){const o=ob[s.n];if(o){const d=fromIso(o);if(d<=T&&d>=P){off=d-s.med;s.pmed=s.med;s.med=s.lo=s.hi=d;s.done=1;s.obs=1;if(s.endp)s.endp=sh(s.endp,off);continue}}if(off&&!s.done){Object.assign(s,sh(s,off));if(s.med<=T){s.med=T+1;s.lo=Math.min(s.lo,s.med);s.hi=Math.max(s.hi,s.med)}s.shift=off;if(s.endp)s.endp=sh(s.endp,off)}}}
  const stg=n=>stages.find(s=>s.n==n);
  const occ=[];
  /* day-based packs: a job's days after planting move with the stages around it, so jobs and stages stay in step */
  const pts=byDD?null:[[0,P],...stages.filter(s=>s.dap!=null&&!s.obs).map(s=>[s.dap*vf,s.med]),...stages.filter(s=>s.obs&&s.dap!=null).map(s=>[s.dap*vf,s.med])].sort((x,y)=>x[0]-y[0]);
  const warp=x=>{if(!pts||pts.length<2)return P+x;x*=vf;let i=1;while(i<pts.length-1&&pts[i][0]<x)i++;const [a0,b0]=pts[i-1],[a1,b1]=pts[i];if(x>a1)return Math.round(b1+(x-a1));return Math.round(b0+(b1-b0)*(x-a0)/Math.max(1e-6,a1-a0))};
  const push=(j,d,lo,hi,ex)=>{if(!byDD&&ex&&ex.dap!=null){const sh=warp(ex.dap)-(P+ex.dap);d+=sh;lo+=sh;hi+=sh}occ.push({j,d,lo,hi,...ex})};
  for(const j of C.jobs){
    if(j.dap!=null){const a=Array.isArray(j.dap)?j.dap[0]:j.dap,b=Array.isArray(j.dap)?j.dap[1]:a;
      if(j.every){const until=j.until!=null?j.until:b;let n=1;for(let x=a;x<=until;x+=j.every,n++){const ex={n,dap:x};if(j.boron&&j.boron.includes(x))ex.note="Add boron, 0.25 lb B/A, with this spray (Production Guide).";push(j,P+x,P+x,P+x,ex)}}
      else push(j,P+a,P+a,P+b,{n:1,dap:a,dapb:b});continue}
    if(j.ddx){const x=j.ddx,s0=doy(x.from);let a=0,hit=null;for(let d=s0;d<=END;d++){const h=d<=T&&act.hi[d]!=null?act.hi[d]:L.norm.hi[d],l=d<=T&&act.lo[d]!=null?act.lo[d]:L.norm.lo[d];a+=Math.min(x.cap,Math.max(x.base,(h+l)/2))-x.base;if(a>=x.target){hit=d;break}}
      if(hit!=null)for(let i=0;i<(j.count||1);i++){const d=hit+i*(j.every||0);if(d>END)break;push(j,d,d,d,{n:i+1})}continue}
    const base=stg(j.stage);if(!base)continue;const off=j.offset||0;let stop=null;if(typeof j.until=="string"){const u=stg(j.until);stop=u?u.med:null}
    const cnt=j.count||(j.every?99:1);
    for(let i=0;i<cnt;i++){const sh=i*(j.every||0)+off,d=base.med+sh;if((stop!=null&&d>stop)||d>END)break;const ex={n:i+1};if(j.weekLabel){ex.wk=i+1;if(j.low&&i+1>=j.low[0]&&i+1<=j.low[1])ex.note=`Bloom week ${i+1}: lower stink bug threshold.`}push(j,d,base.lo+sh,base.hi+sh,ex);if(!j.every)break}
  }
  const dig=stg("Maturity window opens");
  for(const o of occ){
    o.key=`${f.id}|${o.j.t}|${o.n||1}`;o.chk=!!done[o.key];if(moved[o.key]){o.orig=o.d;o.d=fromIso(moved[o.key]);o.lo=o.hi=o.d;o.dapb=null}
    o.past=o.d<=T;
    if(o.j.k=="spray"&&fc[o.d]&&fc[o.d].pr>=50){let alt=null;for(let k=1;k<=7;k++){const d=T+k;if(fc[d]&&fc[d].pr<40&&Math.abs(d-o.d)<=3){alt=d;break}}o.warn=alt?`Rain likely ${fmtw(o.d)}. ${fmtw(alt)} looks drier.`:`Rain likely ${fmtw(o.d)}, and no drier day nearby in the forecast.`}
    if(f.crop=="peanut"&&o.j.t=="Fungicide program"&&dig&&o.d>dig.med-14&&!o.past)o.warn=(o.warn?o.warn+" ":"")+"Within 14 days of the expected dig window: check this product's pre-harvest interval.";
    if(o.j.rainCheck){const [a,b]=o.j.rainCheck;if(T>=P+b){let r=0;for(let d=P+a;d<=P+b;d++)r+=act.pr[d];o.info=`What happened: ${(r/100).toFixed(2)} in of rain fell ${a} to ${b} days after planting.`}else o.info=`Check the forecast for rain ${a} to ${b} days after planting before choosing a PRE.`}
  }
  occ.sort((a,b)=>a.d-b.d);occ.forEach((o,i)=>o.id=i);
  const mine=(mytasks[f.id]||[]).map(t=>({...t,dd:fromIso(t.d)})).sort((a,b)=>a.dd-b.dd);
  const pw=[];const pf=doy(C.plant.from),pt=doy(C.plant.to);
  if(P<pf||P>pt)pw.push(`Planting date is outside the ${C.plant.label} window.`);
  if(f.crop=="peanut"&&P<doy("05-10"))pw.push("Planted before May 10: higher tomato spotted wilt risk; check Peanut Rx.");
  const lastS=stages.at(-1),span=Math.max(60,Math.min(END,Math.max(lastS.hi,lastS.endp?lastS.endp.hi:0)+10)-P);
  const frostP={};for(let d=0;d<=END;d++)frostP[d]=ens.filter(y=>y.lo[d]!=null&&y.lo[d]<=32).length/Math.max(1,ens.length);
  /* finer sub-stages (for example pinhead → matchhead → candle square) move with the main stages */
  const subs=byDD?[]:stages.flatMap((s,i)=>(s.sub||[]).filter(x=>x&&x.dap!=null).map(x=>({n:x.n,k:x.k||"m",d:x.d||"",dap:x.dap,st:s.n,si:i,...(()=>{const w=warp(x.dap),d=SUBDD.get(x),nx=stages[i+1],ok=d!=null&&s.by=="dd"&&Math.abs(d-w)<=Math.max(4,.15*(w-P))&&d>=s.med&&(!nx||d<nx.med);return{med:ok?d:w,by:ok?"dd":""}})()})));
  return M={f,L,act,C,P,T,LD,END,now,pre,fc,fill,acc,rain,accd,rcum,ncum,nrc,proj,stages,subs,occ,mine,pw,Y,span,hd,hn,ens,frostP};
}
const estL=x=>x&&x.by=="ai"?tr("Model's estimate"):"Claude's estimate";
const srcLink=k=>{const s=R.sources[k];return s?`<a href="${esc(s.u)}">${esc(s.t)}</a>`:""};
function whenText(o){if(o.lo!=o.hi&&o.dapb!=null)return`${fmt(o.lo)} to ${fmt(o.hi)}, ${o.dap} to ${o.dapb} days after planting`;if(o.lo!=o.hi)return`Most likely ${fmtw(o.d)}; could be ${fmt(o.lo)} to ${fmt(o.hi)}`;return`${fmtw(o.d)}, day ${o.d-M.P}`+(o.orig!=null?` (moved from ${fmt(o.orig)})`:"")}
