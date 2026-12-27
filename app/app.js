/* One address per screen, so Back, reload and bookmarks work:
   #/  #/videos  #/how  #/v/<video>  #/v/<video>/<section>  #/v/<video>/<section>/check
   All text from the server has < > removed. */
const view=$("view");
const clock=t=>(t>=3600?Math.floor(t/3600)+":"+String(Math.floor(t/60)%60).padStart(2,"0"):Math.floor(t/60))+":"+String(t%60).padStart(2,"0");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let screen=0;          // bumps on every navigation, so a slow answer cannot redraw a screen you have left
let keys=null;         // arrow keys for the card screen
const cache=new Map();

async function api(path,body){
  let r;
  try{r=await fetch(path,body&&{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})}
  catch{throw new Error("YouGist is not running. Start it again, then reload this page.")}
  const data=await r.json();
  if(!r.ok) throw Object.assign(new Error(data.error),{status:r.status});
  return data;
}
/* returns null when it has not been made yet */
const saved=path=>api(path).catch(e=>{if(e.status===404)return null;throw e});

/* what you have learned stays in this browser */
const marks=()=>{try{return JSON.parse(localStorage.getItem("yougist")||"{}")}catch{return {}}};
const watched=()=>{try{return JSON.parse(localStorage.getItem("yougist-history")||"{}")}catch{return {}}};
const seen=id=>localStorage.setItem("yougist-history",JSON.stringify({...watched(),[id]:Date.now()}));
const when=t=>{if(!t)return "";const days=Math.round((new Date().setHours(0,0,0,0)-new Date(t).setHours(0,0,0,0))/864e5);
  return days<1?"Watched today":days===1?"Watched yesterday":"Watched "+new Date(t).toLocaleDateString(undefined,{day:"numeric",month:"short"})};
const icon=paths=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const ICON={link:'<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  book:'<path d="M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v13"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',redo:'<path d="M20 11a8 8 0 1 0-2 6"/><path d="M20 4v7h-7"/>',
  cross:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>'};
const badge=name=>`<span class="badge">${icon(ICON[name])}</span>`;
const mark=(vid,n,result)=>{const m=marks();m[vid+"/"+n]=result;localStorage.setItem("yougist",JSON.stringify(m))};

/* ---------- progress: real stages from the server; movement inside a stage is an estimate ---------- */
const STAGES={
  open:[["Reading the transcript",8],["Choosing how to teach it",20],["Finding the sections",90]],
  cards:[["Writing your cards",90],["Checking them against the video",90]],
  quiz:[["Writing your questions",90]]
};
async function follow(job,kind,box,me){
  const stages=STAGES[kind];
  box.innerHTML=`<div class="progress" role="status"><p class="percent">0%</p><h2></h2><div class="track" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100"><i></i></div>
    <div class="tq"><span class="step"></span><span class="time"></span></div>
    <ol class="stages" ${stages.length>1?"":"hidden"}>${stages.map(s=>`<li>${s[0]}</li>`).join("")}</ol><p class="mute">The percentage is an estimate. The first time takes a few minutes; after that it opens at once.</p></div>`;
  const q=s=>box.querySelector(s),began=Date.now();
  let shown=0;
  while(me===screen){
    const j=await api("/api/job/"+job);
    if(me!==screen) return false;
    if(j.state==="failed") throw new Error(j.error);
    if(j.state==="done"||j.state==="none") return true;
    const stage=j.stage||0,typical=stages[stage][1];
    shown=Math.max(shown,(stage+(j.state==="waiting"?0:.95*(1-Math.exp(-j.seconds/typical))))/stages.length*100);
    q("h2").textContent=j.state==="waiting"?"Waiting for the previous job to finish…":stages[stage][0]+"…";
    q(".track i").style.width=shown+"%";q(".track").setAttribute("aria-valuenow",Math.floor(shown));
    q(".percent").textContent=Math.floor(shown)+"%";q(".step").textContent=`step ${stage+1} of ${stages.length}`;
    const spent=Math.floor((Date.now()-began)/1000),rest=stages.slice(stage).reduce((sum,x)=>sum+x[1],0)-(j.seconds||0);
    q(".time").textContent=`${clock(spent)} elapsed · ${rest>0?"about "+clock(Math.round(rest))+" left":"taking longer than usual"}`;
    box.querySelectorAll(".stages li").forEach((li,i)=>{li.className=i<stage?"past":i===stage?"now":"";li.textContent=(i<stage?"✓ ":"")+stages[i][0]});
    await wait(1000);
  }
  return false;
}
function fail(box,message,again){
  box.innerHTML=`<div class="progress"><h2>That did not work</h2><p class="error"></p><p><button class="primary">Try again</button> <a class="btn" href="#/">Back to start</a></p></div>`;
  box.querySelector(".error").textContent=message;
  box.querySelector("button").onclick=again;
}

/* ---------- home ---------- */
async function home(me,anchor){
  view.innerHTML=`<div class="hero">
    <div><p class="captions">Works well with English and Hindi captions</p><h1>Turn long videos into <em>short lessons</em></h1>
      <p class="lead">Grab a YouTube video link. YouGist helps you connect to the nexus of the topics discussed in the video.</p>
      <p class="promise">Pick your sections, study from the visuals, test your understanding.</p>
      <form id="f"><input id="link" placeholder="Paste a YouTube link" aria-label="YouTube link" required><button class="primary">Make my lesson</button></form>
      <p id="msg" class="mute" role="status"></p>
      <ul class="facts"><li>Section by section</li><li>Every card links to its clip</li><li>Runs on your computer</li></ul></div>
    <div class="example" aria-label="Example of how a lesson works"><p class="label">How a lesson works</p>
      <ol class="flow"><li>${badge("book")}<b>Learn</b>one idea per card</li><li>${badge("check")}<b>Check</b>a real situation</li><li>${badge("redo")}<b>Re-teach</b>if you miss it</li></ol>
      <div class="demo"><p><b>You pick a wrong answer. What happens?</b></p>
        <div class="pick no">${icon(ICON.cross)}<span>You only see "wrong"</span></div>
        <div class="pick yes">${icon(ICON.check)}<span>The idea is explained a different way</span></div></div></div></div>

    <section class="section" id="how"><h2>How it works</h2><div class="three">
      <div>${badge("link")}<h3>Paste a link</h3><p>You get a short brief and a list of sections with their times.</p></div>
      <div>${badge("book")}<h3>Learn a section</h3><p>Read one idea per card, watch it move, and play the speaker's own clip.</p></div>
      <div>${badge("check")}<h3>Check yourself</h3><p>Answer practical questions. If you miss one, it is explained again in a different way.</p></div></div></section>

    <section class="section" id="videos" hidden><h2>Watch history</h2><div class="grid" id="list"></div></section>

    <section class="section"><h2>Why use it</h2><div class="three">
      <div><h3>Start where you need</h3><p>Pick the part you care about instead of sitting through hours.</p></div>
      <div><h3>Remember more</h3><p>Using an idea in a new situation shows whether you really have it.</p></div>
      <div><h3>Check the source</h3><p>Every card links to the moment in the video it came from.</p></div></div></section>`;
  still();
  $("f").onsubmit=async e=>{
    e.preventDefault();
    try{const {id}=await api("/api/open",{link:$("link").value});location.hash="#/v/"+id}
    catch(err){$("msg").textContent=err.message;$("msg").className="error"}
  };
  const videos=await api("/api/videos").catch(()=>[]),at=watched();
  videos.sort((a,b)=>(at[b.id]||0)-(at[a.id]||0));
  if(me!==screen) return;
  if(videos.length){
    $("videos").hidden=false;
    $("list").innerHTML=videos.map(v=>`<a class="video" href="#/v/${v.id}"><span class="thumb"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"></span><span class="name">${v.title||v.id}</span><span class="meta">${[v.channel,when(at[v.id])].filter(Boolean).join(" · ")}</span></a>`).join("");
    /* offline or removed video: keep the plain tile */
    $("list").querySelectorAll("img").forEach(i=>i.addEventListener("error",()=>i.remove()));
  }
  /* scroll only now: the video list changes the page height */
  if(anchor) $(anchor)?.scrollIntoView();
}

/* ---------- one video: brief and sections ---------- */
async function loadVideo(id,me){
  let v=await saved("/api/video/"+id);
  if(!v){
    await api("/api/open",{link:id});
    if(!await follow(id,"open",view,me)) return null;
    v=await api("/api/video/"+id);
  }
  return me===screen?v:null;
}
async function overview(me,id){
  const v=await loadVideo(id,me);
  if(!v) return;
  seen(id);
  const m=v.map,done=marks(),list=m.sections.filter(s=>!s.skip);
  const learned=list.filter(s=>done[id+"/"+s.n]==="learned").length;
  const next=list.find(s=>done[id+"/"+s.n]!=="learned")||list[0];
  const chip=s=>({learned:`<span class="chip good">✓ Learned</span>`,revisit:`<span class="chip risk">↻ Revisit</span>`})[done[id+"/"+s.n]]||(s.ready?`<span class="chip">Ready</span>`:"<span>→</span>");
  view.innerHTML=`<p class="crumbs"><a href="#/">Home</a> / This video</p>
    <div class="panel"><p class="label">${m.field} · ${m.industry} · ${m.level}</p><h1>${v.title}</h1><p class="mute">${v.channel}</p><p>${m.one_line}</p>
      <p><b>By the end you will be able to</b></p><ul>${m.outcomes.map(o=>`<li>${o}</li>`).join("")}</ul></div>
    <p class="mute">${learned} of ${list.length} sections learned</p><div class="track"><i style="width:${learned/list.length*100}%"></i></div>
    <div class="bar"><h2>Sections</h2>${next?`<a class="btn primary" href="#/v/${id}/${next.n}">${learned?"Continue":"Start"} →</a>`:""}</div>
    <div class="rows">${list.map((s,i)=>`<a class="row-link" href="#/v/${id}/${s.n}"><span class="num">${i+1}</span><span>${s.title}<br><span class="mute">${clock(s.start)} · ${Math.max(1,Math.round((s.end-s.start)/60))} min</span></span>${chip(s)}</a>`).join("")}</div>`;
}

/* ---------- one section ---------- */
/* asks for content to be made; the server ignores a second request for the same thing */
async function content(id,n,kind){
  const key=`${id}/${kind}/${n}`;
  if(cache.has(key)) return cache.get(key);
  const data=await saved(`/api/video/${key}`);
  if(data) cache.set(key,data); else await api("/api/make",{id,n:+n,kind});
  return data;
}
async function section(me,id,n,tab){
  const v=await loadVideo(id,me);
  if(!v) return;
  seen(id);
  const list=v.map.sections.filter(s=>!s.skip),at=list.findIndex(s=>s.n===+n),s=list[at];
  if(!s){location.hash="#/v/"+id;return}
  view.innerHTML=`<p class="crumbs"><a href="#/">Home</a> / <a href="#/v/${id}">${v.title}</a> / Section ${at+1} of ${list.length}</p>
    <h2>${s.title}</h2>
    <div class="tabs"><a class="btn" href="#/v/${id}/${n}" ${tab?"":'aria-current="page"'}>1 · Learn</a><a class="btn" href="#/v/${id}/${n}/check" ${tab?'aria-current="page"':""}>2 · Check</a></div>
    <div id="body"></div>`;
  const box=$("body"),kind=tab?"quiz":"cards";
  let data=await content(id,n,kind);
  if(!tab) content(id,n,"quiz").catch(()=>{}); // made alongside, so the check is ready when you are
  if(!data){
    if(!await follow(`${id}/${kind}/${n}`,kind,box,me)) return;
    data=await content(id,n,kind);
  }
  if(me!==screen||!data) return;
  const ctx={v,s,n,next:list[at+1],box};
  if(tab){box.innerHTML=`<div class="card quiz" id="quiz"></div>`;ask(ctx,data.questions,0,[])}
  else learn(ctx,data,0);
}

function clipButton(box,vid,clip){
  const b=document.createElement("button");
  b.textContent=`▶ Hear the speaker (${clock(clip[0])}–${clock(clip[1])})`;
  b.onclick=()=>b.outerHTML=`<iframe title="Clip from the video" allow="autoplay; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/${vid}?start=${Math.floor(clip[0])}&end=${Math.ceil(clip[1])}&autoplay=1"></iframe>`;
  box.append(b);
}
const still=()=>{if(matchMedia("(prefers-reduced-motion: reduce)").matches)view.querySelectorAll("svg").forEach(x=>x.pauseAnimations())};

/* what the second model call found: [] passed, missing means the card was never checked */
const verdict=c=>!c.review?`<p class="mute">Not checked against the video.</p>`
  :c.review.length?`<div class="note" style="--c:var(--risk)"><b>Check this against the clip.</b> ${c.review.join(" ")}</div>`
  :`<p class="mute">✓ A second AI pass found nothing that differs from the transcript.</p>`;
function learn(ctx,cards,i){
  clearInterval(timer);
  const {v,n,box}=ctx,c=cards[i],last=i===cards.length-1;
  box.innerHTML=`<div class="dots">${cards.map((x,k)=>`<button class="${k<=i?"on":""}" data-k="${k}" aria-label="Card ${k+1}"></button>`).join("")}</div>
    <div class="card"><p class="label">Card ${i+1} of ${cards.length}</p><h2>${c.h}</h2><div class="split">
    <div><p class="label">What was said, in our words</p><p>${c.said}</p>${verdict(c)}<div id="clip"></div>
    <p class="mute">${c.cite.map(x=>`<a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${v.id}&t=${Math.floor(x[0])}s">Hear it at ${clock(Math.floor(x[0]))} ↗</a>`).join(" · ")}</p></div>
    <div class="visual">${c.anim&&A[c.anim]?A[c.anim](c.slots):""}<div id="act"></div></div></div></div>
    <div class="bar"><button id="back" ${i?"":"disabled"}>← Back</button><button id="next" class="primary">${last?"Check what I learned →":"Next →"}</button></div>`;
  clipButton($("clip"),v.id,c.clip);
  T[c.t]?.(c,$("act"));still();
  const to=k=>{if(k>=0&&k<cards.length) learn(ctx,cards,k)};
  box.querySelectorAll(".dots button").forEach(b=>b.onclick=()=>to(+b.dataset.k));
  $("back").onclick=()=>to(i-1);
  $("next").onclick=()=>last?location.hash=`#/v/${v.id}/${n}/check`:to(i+1);
  keys=e=>{if(e.key==="ArrowRight")to(i+1);if(e.key==="ArrowLeft")to(i-1)};
}

/* ---------- the check ---------- */
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
function options(box,question,right,others,done){
  const wrap=document.createElement("div");
  wrap.innerHTML=`<p><b>${question}</b></p>`;
  mix([right,...others]).forEach(o=>{
    const b=document.createElement("button");b.className="opt";b.innerHTML=o;
    b.onclick=()=>{wrap.querySelectorAll("button").forEach(x=>x.disabled=true);b.className="opt "+(o===right?"yes":"no");done(o===right,o)};
    wrap.append(b)});
  box.append(wrap);
}
const note=(box,colour,html)=>box.insertAdjacentHTML("beforeend",`<div class="note" style="--c:var(--${colour})">${html}</div>`);

function ask(ctx,Q,n,results){
  const box=$("quiz");
  if(n===Q.length) return summary(ctx,Q,results);
  const x=Q[n];
  box.innerHTML=`<p class="label">Question ${n+1} of ${Q.length}</p><div class="track"><i style="width:${n/Q.length*100}%"></i></div>`;
  const onward=()=>{const b=document.createElement("button");b.id="next";b.className="primary";b.textContent=n<Q.length-1?"Next question →":"See my result";b.onclick=()=>ask(ctx,Q,n+1,results);box.append(b)};
  options(box,x.q,x.right,x.wrong.map(w=>w.a),(ok,chosen)=>{
    if(ok){results[n]="first";note(box,"good",`<b>Yes.</b> ${x.why}`);return onward()}
    const w=x.wrong.find(w=>w.a===chosen);
    note(box,"risk",`<b>Not quite.</b> ${w.gap}`);
    if(w.anim&&A[w.anim]){box.insertAdjacentHTML("beforeend",A[w.anim](w.slots));still()}
    options(box,`Try a new one. ${x.again.q}`,x.again.right,x.again.others,ok2=>{
      if(ok2){results[n]="second";note(box,"good",`<b>You've got it now.</b> ${x.why}`)}
      else{results[n]="revisit";note(box,"risk",`<b>Let's come back to this.</b> The answer is "${x.again.right}". ${x.why}`);clipButton(box,ctx.v.id,x.clip);box.append(document.createElement("br"))}
      onward();
    });
  });
}
function summary(ctx,Q,results){
  const box=$("quiz"),{v,s,next}=ctx;
  const list=(key,title)=>{const got=Q.filter((_,i)=>results[i]===key);return got.length?`<h3>${title}</h3><ul>${got.map(x=>`<li>${x.idea}</li>`).join("")}</ul>`:""};
  mark(v.id,s.n,results.includes("revisit")?"revisit":"learned");
  box.innerHTML="<h2>Your result</h2>"+list("first","Learned")+list("second","Learned after a second look")+list("revisit","Revisit")+
    `<div class="bar"><button id="again">Try again</button><a class="btn" href="#/v/${v.id}">All sections</a>${next?`<a class="btn primary" href="#/v/${v.id}/${next.n}">Next section →</a>`:""}</div>`;
  $("again").onclick=()=>ask(ctx,Q,0,[]);
}

/* ---------- which screen ---------- */
async function show(){
  const me=++screen,hash=location.hash;
  clearInterval(timer);keys=null;
  const m=hash.match(/^#\/v\/([\w-]{11})(?:\/(\d{1,3})(\/check)?)?$/);
  view.innerHTML="";window.scrollTo(0,0);
  try{
    if(m&&m[2]) await section(me,m[1],m[2],m[3]);
    else if(m) await overview(me,m[1]);
    else await home(me,hash.slice(2));
  }catch(err){
    if(me===screen) fail($("body")||view,err.message,show);
  }
}
addEventListener("hashchange",show);
addEventListener("keydown",e=>{if(keys&&!e.target.closest("input"))keys(e)});
show();
