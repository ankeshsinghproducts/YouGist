/* Screens: home -> brief and sections -> cards -> check. All text from the server has < > removed. */
const view=$("view");
const clock=t=>(t>=3600?Math.floor(t/3600)+":"+String(Math.floor(t/60)%60).padStart(2,"0"):Math.floor(t/60))+":"+String(t%60).padStart(2,"0");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let screen=0; // bumps on every navigation, so a slow answer cannot redraw a screen you have left

function status(text,bad){$("status").textContent=text;$("status").className=bad?"bad":""}
function go(){clearInterval(timer);status("");view.innerHTML="";return ++screen}

async function api(path,body){
  const r=await fetch(path,body&&{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await r.json();
  if(!r.ok) throw new Error(data.error);
  return data;
}
async function finished(job){
  for(;;){
    const j=await api("/api/job/"+job);
    if(j.state==="failed") throw new Error(j.error);
    if(j.state!=="working") return;
    await wait(2000);
  }
}
/* what you have learned stays in this browser */
const marks=()=>{try{return JSON.parse(localStorage.getItem("yougist")||"{}")}catch{return {}}};
const mark=(vid,n,result)=>{const m=marks();m[vid+"/"+n]=result;localStorage.setItem("yougist",JSON.stringify(m))};

async function home(){
  const me=go();
  view.innerHTML=`<div class="card"><h1>Learn a video, one section at a time</h1>
    <form id="f"><input id="link" placeholder="Paste a YouTube link" aria-label="YouTube link" required><button>Open</button></form>
    <p class="mute">The video needs English or Hindi captions. Opening a new one takes a few minutes.</p></div><div class="card list" id="saved" hidden></div>`;
  $("f").onsubmit=async e=>{
    e.preventDefault();
    const form=$("f").querySelector("button");form.disabled=true;
    status("Reading the video and finding its sections. A long one takes a few minutes…");
    try{
      const {id}=await api("/api/open",{link:$("link").value});
      await finished(id);
      if(me===screen) openVideo(id);
    }catch(err){if(me===screen){status(err.message,true);form.disabled=false}}
  };
  const videos=await api("/api/videos");
  if(me!==screen||!videos.length) return;
  $("saved").hidden=false;$("saved").innerHTML="<h2>Your videos</h2>";
  videos.forEach(v=>{const b=document.createElement("button");b.innerHTML=v.title||v.id;b.onclick=()=>openVideo(v.id);$("saved").append(b)});
}

async function openVideo(id){
  const me=go();
  let v;try{v=await api("/api/video/"+id)}catch(err){return status(err.message,true)}
  if(me!==screen) return;
  const m=v.map,done=marks(),word={learned:"✓ learned",revisit:"↻ revisit"};
  view.innerHTML=`<div class="card"><h1>${v.title}</h1><p class="mute">${v.channel} · ${m.field} · ${m.industry} · ${m.level}</p>
    <p>${m.one_line}</p><p><b>You will be able to:</b></p><ul>${m.outcomes.map(o=>`<li>${o}</li>`).join("")}</ul>
    <p class="mute">Handled as: ${v.skills.join(" + ")}</p></div><div class="card list" id="secs"><h2>Choose a section</h2></div>`;
  m.sections.filter(s=>!s.skip).forEach(s=>{
    const b=document.createElement("button"),note=word[done[id+"/"+s.n]]||(s.ready?"ready":"");
    b.innerHTML=`${s.title}<br><span class="mute">${clock(s.start)} · ${Math.max(1,Math.round((s.end-s.start)/60))} min${note?" · "+note:""}</span>`;
    b.onclick=()=>openSection(v,s);$("secs").append(b);
  });
}

/* returns saved content, or asks for it to be made and waits */
async function get(v,n,kind){
  const url=`/api/video/${v.id}/${kind}/${n}`,saved=await fetch(url);
  if(saved.ok) return saved.json();
  const {job}=await api("/api/make",{id:v.id,n,kind});
  await finished(job);
  return api(url);
}

async function openSection(v,s){
  const me=go();
  view.innerHTML=`<p><button id="up">← All sections</button></p><div id="body" class="card"><h2>${s.title}</h2><p>${s.about||""}</p></div>`;
  $("up").onclick=()=>openVideo(v.id);
  status("Writing your cards. The first time takes a minute or two…");
  const check=get(v,s.n,"quiz");check.catch(()=>{}); // made alongside, so it is ready when you are
  let cards;
  try{cards=await get(v,s.n,"cards")}catch(err){if(me===screen){status(err.message,true);retry(v,s)}return}
  if(me!==screen) return;
  status("");learn(v,s,cards,check,0);
}
function retry(v,s){const b=document.createElement("button");b.textContent="Try again";b.onclick=()=>openSection(v,s);$("body").append(b)}

function clipButton(box,vid,clip){
  const b=document.createElement("button");
  b.textContent=`▶ Hear the speaker (${clock(clip[0])}–${clock(clip[1])})`;
  b.onclick=()=>b.outerHTML=`<iframe title="Clip from the video" allow="autoplay; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/${vid}?start=${Math.floor(clip[0])}&end=${Math.ceil(clip[1])}&autoplay=1"></iframe>`;
  box.append(b);
}
const still=()=>{if(matchMedia("(prefers-reduced-motion: reduce)").matches)view.querySelectorAll("svg").forEach(x=>x.pauseAnimations())};

function learn(v,s,cards,check,i){
  clearInterval(timer);
  const c=cards[i],box=$("body");
  box.className="card";
  box.innerHTML=`<p class="mute">${s.title} · card ${i+1} of ${cards.length}</p><h2>${c.h}</h2><div class="split">
    <div><p class="label">What was said (in our words)</p><p>${c.said}</p><div id="clip"></div>
    <p class="mute">${c.cite.map(x=>`<a target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${v.id}&t=${Math.floor(x[0])}s">Hear it at ${clock(Math.floor(x[0]))} ↗</a>`).join(" · ")}</p></div>
    <div class="visual">${c.anim&&A[c.anim]?A[c.anim](c.slots):""}<div id="act"></div></div></div>
    <p class="bar"><button id="back" ${i?"":"disabled"}>← Back</button><button id="next">${i<cards.length-1?"Next →":"Check what I learned →"}</button></p>`;
  clipButton($("clip"),v.id,c.clip);
  T[c.t]?.(c,$("act"));still();
  $("back").onclick=()=>learn(v,s,cards,check,i-1);
  $("next").onclick=()=>i<cards.length-1?learn(v,s,cards,check,i+1):quiz(v,s,check);
}

async function quiz(v,s,pending){
  clearInterval(timer);
  const me=screen,box=$("body");
  box.className="card quiz";box.innerHTML="<h2>Check your learning</h2>";
  status("Preparing your questions…");
  let data;
  try{data=await pending}catch(err){if(me===screen){status(err.message,true);retry(v,s)}return}
  if(me!==screen) return;
  status("");
  ask(v,s,data.questions,0,[]);
}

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

function ask(v,s,Q,n,results){
  const box=$("body");
  if(n===Q.length) return summary(v,s,Q,results);
  const x=Q[n];
  box.innerHTML=`<p class="mute">${s.title} · question ${n+1} of ${Q.length}</p>`;
  const onward=()=>{const b=document.createElement("button");b.id="next";b.textContent=n<Q.length-1?"Next question →":"See my result";b.onclick=()=>ask(v,s,Q,n+1,results);box.append(b)};
  options(box,x.q,x.right,x.wrong.map(w=>w.a),(ok,chosen)=>{
    if(ok){results[n]="first";note(box,"good",`<b>Yes.</b> ${x.why}`);return onward()}
    const w=x.wrong.find(w=>w.a===chosen);
    note(box,"risk",`<b>Not quite.</b> ${w.gap}`);
    if(w.anim&&A[w.anim]){box.insertAdjacentHTML("beforeend",A[w.anim](w.slots));still()}
    options(box,`Try a new one. ${x.again.q}`,x.again.right,x.again.others,ok2=>{
      if(ok2){results[n]="second";note(box,"good",`<b>You've got it now.</b> ${x.why}`)}
      else{results[n]="revisit";note(box,"risk",`<b>Let's come back to this.</b> The answer is "${x.again.right}". ${x.why}`);clipButton(box,v.id,x.clip)}
      onward();
    });
  });
}
function summary(v,s,Q,results){
  const box=$("body");
  const list=(key,title)=>{const got=Q.filter((_,i)=>results[i]===key);return got.length?`<h2>${title}</h2><ul>${got.map(x=>`<li>${x.idea}</li>`).join("")}</ul>`:""};
  mark(v.id,s.n,results.includes("revisit")?"revisit":"learned");
  box.innerHTML=list("first","Learned")+list("second","Learned after a second look")+list("revisit","Revisit")+
    `<p class="bar"><button id="again">Try the check again</button><button id="done">Choose another section →</button></p>`;
  $("again").onclick=()=>ask(v,s,Q,0,[]);
  $("done").onclick=()=>openVideo(v.id);
}

$("home").onclick=home;
home();
