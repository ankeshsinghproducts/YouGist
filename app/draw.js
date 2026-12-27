/* Activities (T) and animations (A), taken from visuals/06-text-and-animation.html */
const $=id=>document.getElementById(id);
let timer;

/* TEMPLATES: built once, filled with data */
const T={
  text:(d,el)=>el.innerHTML=`<p>${d.body}</p>`,
  compare:(d,el)=>el.innerHTML=`<div class="two">${d.sides.map(s=>`<div class="tile" style="--c:var(--${s[0]})"><b>${s[1]}</b><br>${s[2]}</div>`).join("")}</div>`,
  slider:(d,el)=>{
    el.innerHTML=`<p>${d.body}</p><input type="range" min="10" max="90" value="30" aria-label="Confidence">
    <div>Confidence</div><div class="meter"><i style="background:var(--good)"></i></div>
    <div>Fear</div><div class="meter"><i style="background:var(--risk)"></i></div><p id="see"></p><p class="mute">The bars show the direction only, not measured amounts.</p>`;
    const r=el.querySelector("input"),b=el.querySelectorAll("i");
    (r.oninput=()=>{b[0].style.width=r.value+"%";b[1].style.width=100-r.value+"%";$("see").innerHTML="You are more likely to see <b>"+(r.value>50?"opportunity":"threat")+"</b>."})();
  },
  picker:(d,el)=>{
    el.innerHTML=`<p>${d.body}</p><div class="row">${d.items.map((x,i)=>`<button data-i="${i}" aria-pressed="false">${x[0]}</button>`).join("")}</div><p class="tile" id="info">Choose one.</p>`;
    el.querySelectorAll("button").forEach(b=>b.onclick=()=>{el.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b));$("info").textContent=d.items[b.dataset.i][1]});
  },
  chain:(d,el)=>{
    el.innerHTML=`<p>${d.body}</p><div class="row">${d.paths.map((p,i)=>`<button data-i="${i}">${p[0]}</button>`).join("")}</div><div id="flow"></div>`;
    el.querySelectorAll("button").forEach(b=>b.onclick=()=>{const p=d.paths[b.dataset.i];play($("flow"),p[2],p[1],false)});
  },
  loop:(d,el)=>el.innerHTML=`<p>${d.body}</p>`,
  quiz:(d,el)=>{
    el.innerHTML=`<p>${d.body}</p><div class="row">${d.options.map((o,i)=>`<button data-i="${i}">${o}</button>`).join("")}</div><p class="tile" id="ans">Guess first.</p>`;
    el.querySelectorAll("button").forEach(b=>b.onclick=()=>$("ans").innerHTML=(+b.dataset.i===d.right?"<b>Yes.</b> ":"<b>Not quite.</b> ")+d.why);
  }
};
function play(box,steps,color,light){
  clearInterval(timer);
  box.innerHTML="";
  let i=0;
  if(light) box.innerHTML=steps.map(s=>`<div class="node" style="--c:var(--${color})">${s}</div>`).join("");
  const tick=()=>{
    if(light) [...box.children].forEach((n,k)=>n.classList.toggle("on",k===i));
    else box.insertAdjacentHTML("beforeend",`<div class="node" style="--c:var(--${color})">${i?"↓ ":""}${steps[i]}</div>`);
    if(++i>=steps.length) clearInterval(timer);
  };
  tick(); timer=setInterval(tick,900);
}

/* ANIMATIONS: one per card, drawn in code */
const svg=(body)=>`<svg viewBox="0 0 420 220" aria-hidden="true">${body}</svg>`;
/* a label that is wider than its shape goes on two lines, then shrinks if it still does not fit */
const CHAR=8.2; // average width of one letter at 15px
function txt(x,y,s,width=400){
  s=String(s);
  let lines=[s];
  if(s.length*CHAR>width){
    const words=s.split(" "),longest=l=>Math.max(...l.map(t=>t.length));
    for(let i=1;i<words.length;i++){
      const two=[words.slice(0,i).join(" "),words.slice(i).join(" ")];
      if(longest(two)<longest(lines)) lines=two;
    }
  }
  const size=Math.min(15,Math.floor(150*width/(Math.max(...lines.map(t=>t.length))*CHAR))/10);
  const top=y-(lines.length-1)*8;
  return `<text x="${x}" y="${top}" style="font-size:${size}px">${lines.map((t,i)=>`<tspan x="${x}" dy="${i?16:0}">${t}</tspan>`).join("")}</text>`;
}
const ring=(x,y,r,c,extra="")=>`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="var(--${c})" stroke-width="3" ${extra}/>`;
const dot=(c,path,dur,once)=>`<circle r="9" fill="var(--${c})"><animateMotion path="${path}" dur="${dur}s" ${once?'fill="freeze"':'repeatCount="indefinite"'}/></circle>`;
const grow=(attr,v,dur,begin=0)=>`<animate attributeName="${attr}" values="${v}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/>`;
const A={
  see:()=>svg(`<path d="M40 110 Q210 0 380 110 Q210 220 40 110Z" fill="none" stroke="var(--line)" stroke-width="3"/>
    <circle cx="210" cy="110" r="40" fill="var(--good)">${grow("r","18;52;18",5)}${grow("fill","var(--risk);var(--good);var(--risk)",5)}</circle>
    ${txt(90,210,"fear narrows the view")}${txt(330,210,"confidence widens it")}`),
  six:()=>svg(["Talent","Effort","Difference","Discipline","Awareness","Luck"].map((n,i)=>{const a=i*Math.PI/3-Math.PI/2,x=210+150*Math.cos(a),y=110+82*Math.sin(a),p=`M${x} ${y} L210 110`;
    return `<path d="${p}" stroke="var(--line)" stroke-width="2"/><circle r="6" fill="var(--acc)"><animateMotion path="${p}" dur="2.4s" begin="-${i*.4}s" repeatCount="indefinite"/></circle>${txt(x,y-8,n)}`}).join("")+`<circle cx="210" cy="110" r="30" fill="var(--card)" stroke="var(--acc)" stroke-width="3">${grow("r","28;34;28",2.4)}</circle>${txt(210,115,"Win")}`),
  stairs:()=>svg(`<path d="M30 190 H120 V150 H210 V110 H300 V70 H390" fill="none" stroke="var(--line)" stroke-width="4"/>${dot("good","M70 178 Q120 100 165 138 Q210 60 255 98 Q300 20 345 58",4)}${txt(210,212,"one small step, then the next")}`),
  two:()=>svg(`${ring(110,100,60,"good")}${dot("good","M110 40 a60 60 0 1 1 -0.1 0",3)}${txt(110,105,"the craft")}${txt(110,195,"learn → more curious")}
    <path d="M250 100 H350" stroke="var(--line)" stroke-width="3" stroke-dasharray="6 6"/>${dot("risk","M250 100 H350",2)}${ring(378,100,26,"risk",'')}${txt(378,106,"🏆")}${txt(315,195,"work → reward → stop")}`),
  wall:()=>svg(`<rect x="205" y="55" width="14" height="110" rx="4" fill="var(--mute)"/>${txt(212,40,"hard problem")}
    ${dot("good","M30 90 H190 Q190 25 212 25 Q250 25 260 90 H390",4)}${dot("risk","M30 140 H192 Q150 140 120 185",4)}
    ${txt(340,75,"keeps going")}${txt(80,205,"bounces back")}`),
  trap:()=>svg(`<ellipse cx="210" cy="110" rx="130" ry="72" fill="none" stroke="var(--line)" stroke-width="3"/>${dot("risk","M210 38 a130 72 0 1 1 -0.1 0",7)}
    ${txt(210,26,"love")}${txt(362,78,"skill")}${txt(362,160,"attention")}${txt(210,206,"approval")}${txt(58,160,"forcing")}${txt(58,78,"worse results")}
    <text x="210" y="122" style="font-size:40px">♥${grow("opacity","1;1;.1;.1",7)}</text>`),
  path:()=>svg(`<path d="M30 180 C120 170 160 90 230 80" fill="none" stroke="var(--line)" stroke-width="3"/><path d="M230 80 C290 70 330 40 390 30" fill="none" stroke="var(--good)" stroke-width="3" stroke-dasharray="7 6"/><path d="M230 80 C290 90 320 160 380 185" fill="none" stroke="var(--risk)" stroke-width="3" stroke-dasharray="7 6"/>
    ${dot("good","M30 180 C120 170 160 90 230 80 C290 70 330 40 390 30",4)}${dot("risk","M30 180 C120 170 160 90 230 80 C290 90 320 160 380 185",4)}
    ${txt(90,135,"early promise")}${txt(340,22,"fulfilled")}${txt(345,212,"knocked off course")}`)
};

/* REUSABLE ANIMATIONS: the model supplies only the labels */
const box=(x,y,w,label,c="line")=>`<rect x="${x-w/2}" y="${y-20}" width="${w}" height="40" rx="8" fill="var(--card)" stroke="var(--${c})" stroke-width="2"/>${txt(x,y+5,label,w-10)}`;
Object.assign(A,{
  cycle:(st)=>svg(`<ellipse cx="210" cy="110" rx="130" ry="72" fill="none" stroke="var(--line)" stroke-width="3"/>${dot("acc","M210 38 a130 72 0 1 1 -0.1 0",7)}`+st.map((l,i)=>{const t=i*2*Math.PI/st.length-Math.PI/2;return box(210+135*Math.cos(t),110+78*Math.sin(t),130,l)}).join("")),
  contrast:([a,at,b,bt])=>svg([[a,at,110,"good"],[b,bt,310,"risk"]].map(([n,t,x,c])=>`<circle cx="${x}" cy="90" r="55" fill="none" stroke="var(--${c})" stroke-width="3">${grow("r","50;60;50",3)}</circle>${txt(x,95,n,94)}${txt(x,185,t,190)}`).join("")),
  growth:(st)=>{const w=390/st.length;return svg(st.map((l,i)=>{const h=30+i*120/st.length,x=15+w*i;return `<rect x="${x+4}" y="${170-h}" width="${w-8}" height="${h}" rx="5" fill="var(--good)">${grow("opacity",".25;1;1",5,-(st.length-i)*.7)}</rect>${txt(x+w/2,196,l,w-6)}`}).join(""))},
  hub:([goal,...f])=>svg(f.map((n,i)=>{const t=i*2*Math.PI/f.length-Math.PI/2,x=210+145*Math.cos(t),y=110+85*Math.sin(t),p=`M${x} ${y} L210 110`;return `<path d="${p}" stroke="var(--line)" stroke-width="2"/><circle r="6" fill="var(--acc)"><animateMotion path="${p}" dur="2.4s" begin="-${i*.4}s" repeatCount="indefinite"/></circle>${box(x,y,120,n)}`}).join("")+box(210,110,110,goal,"acc")),
  set:(parts)=>{const w=400/parts.length;
    return svg(parts.map((l,i)=>{const x=10+w*i+w/2;return `<circle cx="${x}" cy="100" r="${w/2-8}" fill="var(--card)" stroke="var(--acc)" stroke-width="3">${grow("stroke-width","3;10;3;3",4.5,-(parts.length-i)*1.5)}</circle>${txt(x,105,l,w-24)}`}).join(""))},
  dial:([low,best,high])=>svg(`<path d="M60 170 A150 150 0 0 1 135 40" fill="none" stroke="var(--risk)" stroke-width="16"/><path d="M135 40 A150 150 0 0 1 285 40" fill="none" stroke="var(--good)" stroke-width="16"/><path d="M285 40 A150 150 0 0 1 360 170" fill="none" stroke="var(--risk)" stroke-width="16"/>
    <line x1="210" y1="170" x2="210" y2="60" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" values="-70 210 170;0 210 170;70 210 170;0 210 170;-70 210 170" dur="8s" repeatCount="indefinite"/></line><circle cx="210" cy="170" r="10" fill="var(--ink)"/>
    ${txt(65,203,low,125)}${txt(210,203,best,135)}${txt(355,203,high,125)}`),
  fork:([start,a,b])=>{const up="M70 110 C180 110 200 45 330 45",down="M70 110 C180 110 200 175 330 175";
    return svg(`<path d="${up}" fill="none" stroke="var(--good)" stroke-width="3"/><path d="${down}" fill="none" stroke="var(--risk)" stroke-width="3"/>${dot("good",up,3)}${dot("risk",down,3)}${box(70,110,120,start)}${box(340,45,150,a,"good")}${box(340,175,150,b,"risk")}`)},
  chain:(steps)=>{const gap=220/steps.length;
    return svg(steps.map((l,i)=>{const y=gap*i+gap/2;return `<g>${box(210,y,260,l,"risk")}<animate attributeName="opacity" values=".25;1;1" keyTimes="0;${(i+1)/(steps.length+1)};1" dur="6s" repeatCount="indefinite"/></g>`}).join(""))},
  balance:([up,down])=>svg([[up,"good",110,"30;140;30"],[down,"risk",310,"140;30;140"]].map(([l,c,x,v])=>{const y=v.split(";").map(n=>180-n).join(";");
    return `<rect x="${x-35}" width="70" rx="6" fill="var(--${c})">${grow("height",v,5)}${grow("y",y,5)}</rect>${txt(x,205,l,190)}`}).join("")),
  barrier:([wall,a,b])=>svg(`<rect x="205" y="55" width="14" height="110" rx="4" fill="var(--mute)"/>${txt(212,35,wall,200)}${dot("good","M30 90 H190 Q190 25 212 25 Q250 25 260 90 H390",4)}${dot("risk","M30 140 H192 Q150 140 120 185",4)}${txt(340,68,a,150)}${txt(80,203,b,155)}`)
});
