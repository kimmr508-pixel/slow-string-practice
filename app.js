const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const chordData = [
  { name:"Am", desc:"라단조 · 부드럽고 차분한 느낌", hint:"처음 익히기 좋은 코드", frets:[-1,0,2,2,1,0] },
  { name:"C", desc:"다장조 · 밝고 편안한 느낌", hint:"엄지로 6번 줄을 건드리지 않게 해요", frets:[-1,3,2,0,1,0] },
  { name:"G", desc:"사장조 · 시원하게 울리는 코드", hint:"새끼손가락을 1번 줄에 가볍게 놓아요", frets:[3,2,0,0,0,3] },
  { name:"Em", desc:"마단조 · 깊고 잔잔한 느낌", hint:"두 손가락만으로 누를 수 있어요", frets:[0,2,2,0,0,0] },
  { name:"D", desc:"라장조 · 맑고 경쾌한 느낌", hint:"6번과 5번 줄은 치지 않아요", frets:[-1,-1,0,2,3,2] },
  { name:"Dm", desc:"라단조 · 따뜻하고 서정적인 느낌", hint:"1번 줄을 또렷하게 울려보세요", frets:[-1,-1,0,2,3,1] },
  { name:"F", desc:"바장조 · 단단하고 힘 있는 느낌", hint:"검지로 1번과 6번 줄을 함께 눌러요", frets:[1,3,3,2,1,1] }
];
const tuningMidi = [40,45,50,55,59,64];
let selectedChord = chordData[0];
let audioContext = null;
let metro = { running:false, timer:null, nextTime:0, beat:0, taps:[] };
let timerState = { running:false, timer:null, target:600, remaining:600, elapsed:0 };

function page(name) {
  $$(".page").forEach(p => { const active = p.id === `page-${name}`; p.hidden = !active; p.classList.toggle("active", active); });
  $$('[data-page]').forEach(b => b.classList.toggle("active", b.dataset.page === name));
  window.scrollTo({top:0,behavior:"smooth"});
  if (name === "record") renderRecords();
}
document.addEventListener("click", e => { const button=e.target.closest("[data-page]"); if(button) page(button.dataset.page); });

function getAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) throw new Error("이 브라우저에서는 소리 재생을 지원하지 않아요.");
  if (!audioContext) audioContext = new Ctx();
  return audioContext;
}
function toast(message) {
  const el=$("#toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2200);
}

function drawChord(chord, host) {
  const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 190 178"); svg.setAttribute("role","img"); svg.setAttribute("aria-label",`${chord.name} 코드 운지표`);
  const x0=43, dx=23, y0=35, dy=22;
  for(let f=0;f<=5;f++){const line=document.createElementNS(ns,"line");line.setAttribute("x1",x0);line.setAttribute("x2",x0+dx*5);line.setAttribute("y1",y0+dy*f);line.setAttribute("y2",y0+dy*f);line.setAttribute("stroke",f===0?"#45594b":"#aab0a7");line.setAttribute("stroke-width",f===0?"3":"1.3");svg.append(line);}
  for(let s=0;s<6;s++){const line=document.createElementNS(ns,"line");line.setAttribute("x1",x0+dx*s);line.setAttribute("x2",x0+dx*s);line.setAttribute("y1",y0);line.setAttribute("y2",y0+dy*5);line.setAttribute("stroke","#8a9188");line.setAttribute("stroke-width",s===0||s===5?"1.4":"1");svg.append(line);}
  chord.frets.forEach((fret,s)=>{const x=x0+dx*s;if(fret<0){const t=document.createElementNS(ns,"text");t.setAttribute("x",x);t.setAttribute("y","24");t.setAttribute("text-anchor","middle");t.setAttribute("font-size","15");t.setAttribute("fill","#767d75");t.textContent="×";svg.append(t);}else if(fret===0){const c=document.createElementNS(ns,"circle");c.setAttribute("cx",x);c.setAttribute("cy","21");c.setAttribute("r","4.5");c.setAttribute("fill","none");c.setAttribute("stroke","#496b55");c.setAttribute("stroke-width","1.6");svg.append(c);}else{const c=document.createElementNS(ns,"circle");c.setAttribute("cx",x);c.setAttribute("cy",y0+dy*(fret-.5));c.setAttribute("r","7");c.setAttribute("fill","#496b55");svg.append(c);}});
  const nums=document.createElementNS(ns,"text");nums.setAttribute("x","95");nums.setAttribute("y","169");nums.setAttribute("text-anchor","middle");nums.setAttribute("font-size","9");nums.setAttribute("fill","#7b8179");nums.textContent="6번 줄                  1번 줄";svg.append(nums);
  host.replaceChildren(svg);
}
function selectChord(chord) {
  selectedChord=chord;
  $$("#chord-tabs button").forEach(b=>b.classList.toggle("active",b.dataset.chord===chord.name));
  $("#big-chord-name").textContent=chord.name; $("#big-chord-description").textContent=chord.desc;
  $("#fingering").replaceChildren(...chord.frets.map(f=>{const span=document.createElement("span");span.textContent=f<0?"×":f===0?"○":String(f);return span;}));
  $("#chord-status").textContent=chord.hint;
  drawChord(chord,$("#big-chord-diagram")); drawChord(chord,$("#home-chord-diagram"));
  $("#home-chord-name").textContent=chord.name; $("#home-chord-desc").textContent=chord.desc;
}
function buildChordTabs(){
  const tabs=$("#chord-tabs"); chordData.forEach(chord=>{const b=document.createElement("button");b.type="button";b.dataset.chord=chord.name;b.textContent=chord.name;b.addEventListener("click",()=>selectChord(chord));tabs.append(b);});
}
function playChord(chord) {
  try {
    const ctx=getAudio(); ctx.resume();
    chord.frets.forEach((fret,stringIndex)=>{
      if(fret<0)return;
      const osc=ctx.createOscillator(), gain=ctx.createGain();
      osc.type="triangle"; osc.frequency.value=440*Math.pow(2,(tuningMidi[stringIndex]+fret-69)/12);
      const start=ctx.currentTime+stringIndex*.045; gain.gain.setValueAtTime(.0001,start); gain.gain.exponentialRampToValueAtTime(.055,start+.012); gain.gain.exponentialRampToValueAtTime(.0001,start+1.35);
      osc.connect(gain).connect(ctx.destination);osc.start(start);osc.stop(start+1.4);
    });
    $("#chord-status").textContent=`${chord.name} 코드 소리를 재생했어요.`;toast(`${chord.name} 코드를 들려드릴게요.`);
  }catch(error){toast(error.message);}
}

function meterText(){return Number($("#meter").value)===6?"6/8":`${$("#meter").value}/4`;}
function setMeter(){const n=Number($("#meter").value);const display=$("#pulse-display");display.replaceChildren(...Array.from({length:n},(_,i)=>{const d=document.createElement("span");d.className=`pulse-dot${i===0?" active":""}`;d.dataset.pulse=i;d.textContent=String(i+1);return d;}));metro.beat=0;}
function clickTone(time,accent){const ctx=audioContext,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type="sine";osc.frequency.setValueAtTime(accent?1320:880,time);gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(accent?.12:.07,time+.004);gain.gain.exponentialRampToValueAtTime(.0001,time+.065);osc.connect(gain).connect(ctx.destination);osc.start(time);osc.stop(time+.07);}
function scheduler(){if(!metro.running)return;const ctx=audioContext;const period=60/Number($("#bpm").value);const count=Number($("#meter").value);while(metro.nextTime<ctx.currentTime+.12){const beat=metro.beat;clickTone(metro.nextTime,beat===0&&$("#accent").checked);const delay=Math.max(0,(metro.nextTime-ctx.currentTime)*1000);setTimeout(()=>{if(!metro.running)return;$$('[data-pulse]').forEach(x=>x.classList.toggle("active",Number(x.dataset.pulse)===beat));},delay);metro.nextTime+=period;metro.beat=(metro.beat+1)%count;}metro.timer=setTimeout(scheduler,25);}
async function startMetro(){try{const ctx=getAudio();await ctx.resume();metro.running=true;metro.beat=0;metro.nextTime=ctx.currentTime+.05;$("#metro-toggle").textContent="메트로놈 멈추기";$("#metro-status").textContent=`${$("#bpm").value} BPM · ${meterText()} 박자로 연주 중`;scheduler();}catch(error){toast(error.message);}}
function stopMetro(){metro.running=false;clearTimeout(metro.timer);$("#metro-toggle").textContent="메트로놈 시작";$("#metro-status").textContent="멈췄어요. 준비되면 다시 시작하세요.";$$('[data-pulse]').forEach((x,i)=>x.classList.toggle("active",i===0));}
$("#metro-toggle").addEventListener("click",()=>metro.running?stopMetro():startMetro());
$("#bpm").addEventListener("input",e=>{$("#bpm-value").textContent=e.target.value;if(metro.running){$("#metro-status").textContent=`${e.target.value} BPM · ${meterText()} 박자로 연주 중`;}});
$("#meter").addEventListener("change",()=>{setMeter();if(metro.running){stopMetro();startMetro();}});
$("#tap-tempo").addEventListener("click",()=>{const now=performance.now();metro.taps=metro.taps.filter(t=>now-t<3000);metro.taps.push(now);if(metro.taps.length>1){const diffs=metro.taps.slice(1).map((t,i)=>t-metro.taps[i]);const avg=diffs.reduce((a,b)=>a+b,0)/diffs.length;const bpm=Math.max(40,Math.min(180,Math.round(60000/avg)));$("#bpm").value=bpm;$("#bpm-value").textContent=bpm;if(metro.running){stopMetro();startMetro();}}$("#metro-status").textContent=metro.taps.length<2?"두 번 이상 일정하게 눌러주세요.":`내 박자에 맞췄어요 · ${$("#bpm").value} BPM`;});

function formatSeconds(seconds){return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;}
function setDuration(minutes){timerState.target=minutes*60;timerState.remaining=timerState.target;timerState.elapsed=0;$("#timer-readout").textContent=formatSeconds(timerState.remaining);$("#timer-fill").style.width="0%";}
function saveSession(seconds){if(seconds<10){$("#timer-status").textContent="10초 이상 연습하면 기록에 저장돼요.";return;}const logs=JSON.parse(localStorage.getItem("slow-strings-logs")||"[]");logs.unshift({date:new Date().toISOString(),seconds});localStorage.setItem("slow-strings-logs",JSON.stringify(logs.slice(0,100)));$("#timer-status").textContent=`${Math.max(1,Math.round(seconds/60))}분 연습을 기록했어요.`;renderWeek();}
function timerTick(){timerState.elapsed++;timerState.remaining=Math.max(0,timerState.remaining-1);$("#timer-readout").textContent=formatSeconds(timerState.remaining);$("#timer-fill").style.width=`${(timerState.elapsed/timerState.target)*100}%`;if(timerState.remaining===0){clearInterval(timerState.timer);timerState.running=false;$("#timer-toggle").textContent="연습 시작";$("#timer-status").textContent="연습 시간을 채웠어요! 오늘 기록에 저장했습니다.";saveSession(timerState.elapsed);toast("오늘 연습을 마쳤어요.");}}
function toggleTimer(){if(timerState.running){clearInterval(timerState.timer);timerState.running=false;$("#timer-toggle").textContent="이어하기";$("#timer-status").textContent="잠시 멈췄어요.";return;}if(timerState.remaining===0)setDuration(Number($(".duration-picks .selected").dataset.minutes));timerState.running=true;$("#timer-toggle").textContent="잠깐 멈추기";$("#timer-status").textContent="연습 중이에요. 끝내면 기록을 저장할게요.";timerState.timer=setInterval(timerTick,1000);}
function finishTimer(){if(timerState.elapsed<1&&!timerState.running){toast("먼저 연습을 시작해 주세요.");return;}clearInterval(timerState.timer);timerState.running=false;$("#timer-toggle").textContent="연습 시작";saveSession(timerState.elapsed);setDuration(Number($(".duration-picks .selected").dataset.minutes));}
$$('[data-minutes]').forEach(b=>b.addEventListener("click",()=>{if(timerState.running)return;$$('[data-minutes]').forEach(x=>x.classList.toggle("selected",x===b));setDuration(Number(b.dataset.minutes));}));
$("#timer-toggle").addEventListener("click",toggleTimer);
$("#timer-finish").addEventListener("click",finishTimer);
$("#timer-reset").addEventListener("click",()=>{clearInterval(timerState.timer);timerState.running=false;$("#timer-toggle").textContent="연습 시작";setDuration(Number($(".duration-picks .selected").dataset.minutes));$("#timer-status").textContent="타이머를 초기화했어요.";});
$("#home-chord-play").addEventListener("click",()=>playChord(selectedChord));
$("#big-chord-play").addEventListener("click",()=>playChord(selectedChord));

function localDay(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;}
function getLogs(){try{return JSON.parse(localStorage.getItem("slow-strings-logs")||"[]");}catch{return[];}}
function renderWeek(){const logs=getLogs(), today=new Date(), days=[];for(let i=6;i>=0;i--){const d=new Date(today);d.setDate(today.getDate()-i);const key=localDay(d);const seconds=logs.filter(l=>localDay(new Date(l.date))===key).reduce((a,l)=>a+l.seconds,0);days.push({date:d,key,seconds});}const max=Math.max(60,...days.map(d=>d.seconds));const host=$("#week-bars");host.replaceChildren(...days.map((d,i)=>{const box=document.createElement("div");box.className=`bar-day${i===6?" today":""}`;const bar=document.createElement("i");bar.style.height=`${Math.max(5,d.seconds/max*48)}px`;bar.setAttribute("aria-label",`${d.date.toLocaleDateString("ko-KR",{weekday:"long"})} ${Math.round(d.seconds/60)}분`);const label=document.createElement("small");label.textContent=["일","월","화","수","목","금","토"][d.date.getDay()];box.append(bar,label);return box;}));const total=days.reduce((a,d)=>a+d.seconds,0);$("#week-total").textContent=`${Math.round(total/60)}분`;}
function renderRecords(){const logs=getLogs();const total=logs.reduce((a,l)=>a+l.seconds,0);$("#record-total").textContent=`${Math.round(total/60)}분`;const host=$("#history-list");host.replaceChildren();if(!logs.length){const empty=document.createElement("div");empty.className="empty-history";empty.textContent="아직 저장된 연습이 없어요. 연습실에서 타이머를 시작해 보세요.";host.append(empty);}else logs.slice(0,20).forEach(log=>{const row=document.createElement("div");row.className="history-item";const date=document.createElement("strong");date.textContent=new Date(log.date).toLocaleString("ko-KR",{month:"long",day:"numeric",hour:"2-digit",minute:"2-digit"});const duration=document.createElement("span");duration.textContent=`${Math.max(1,Math.round(log.seconds/60))}분 연습`;row.append(date,duration);host.append(row);});const barHost=$("#record-bars");barHost.replaceChildren(...$$("#week-bars .bar-day").map(day=>{const clone=day.cloneNode(true);clone.classList.add("record-bar");const label=document.createElement("strong");label.textContent=day.querySelector("small").textContent;clone.append(label);return clone;}));}
$("#clear-records").addEventListener("click",()=>{localStorage.removeItem("slow-strings-logs");renderWeek();renderRecords();toast("연습 기록을 지웠어요.");});

buildChordTabs();selectChord(chordData[0]);setMeter();setDuration(10);renderWeek();
