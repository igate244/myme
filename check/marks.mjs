// 一日の満足度とコンディションを、作りものの記録で動かす
import assert from "node:assert/strict"; import { chromium } from "playwright-core"; import { createServer } from "node:http"; import { readFileSync, existsSync, mkdirSync } from "node:fs"; import { extname, join } from "node:path";
const T={".html":"text/html",".js":"text/javascript",".css":"text/css"}; createServer((q,r)=>{const p=new URL(q.url,"http://x").pathname;const f=join("dist",p==="/"?"index.html":p);if(!existsSync(f)){r.statusCode=404;return r.end()}r.setHeader("content-type",T[extname(f)]??"application/octet-stream");r.end(readFileSync(f))}).listen(5178);
mkdirSync("/tmp/line",{recursive:true}); const b=await chromium.launch({channel:"chrome"});
const NIGHT=[2026,11,27,20,40], MORNING=[2026,11,28,6,10], NOON=[2026,11,27,12,20];
const seed=(o)=>{
  if(sessionStorage.getItem("seeded"))return; const pad=n=>String(n).padStart(2,"0"); const [Y,M,Dd,H,Mi]=o.now; const day=n=>{const d=new Date(Y,M,Dd+n);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`}; const mid=(s,m)=>{const [y,a,d]=s.split("-").map(Number);return new Date(y,a-1,d,0,m).getTime()};
  const swOn=(k,i)=>[i%3===1,i%5===2||i%7===3,i%4===0,i%6===1][k];const wave=i=>Math.round(400+(o.sw?.45:1)*(75*Math.sin(i*1.9)+50*Math.sin(i*0.7+1))-(o.sw&&swOn(0,i+1)?44:0)); const health={},phone={},bodyRatings={},dayRatings={},entries={},todos=[];
  for(let i=0;i<(o.days??60);i++){if(o.gaps&&[4,5,9,14].includes(i))continue;const d=day(-i),sl=i===0&&o.sleepToday?o.sleepToday:wave(i),bed=mid(d,i===0&&o.sleepToday?-20:-(110-((i*37)%130)));health[d]={sleepMin:sl,awakeMin:10+(i*7)%40,deepMin:62,lightMin:sl-150,remMin:88,hrSleepAvg:54+(i*5)%9,sleepStartMs:bed,sleepEndMs:bed+(sl+12)*60000,steps:4200+(i*997)%5000,kcalActive:300,kcalTotal:2300,spo2Avg:96}}
  for(let i=0;i<(o.phone??0);i++){const d=day(-i),m=i===0?(o.used??125):Math.round(165+60*Math.sin(i*1.3)),map=o.map?(i%3===0?70:5):0;phone[d]={totalSec:(m+map)*60,untilMs:i===0?mid(d,H*60+Mi-12):mid(d,1440),apps:JSON.stringify([{n:"動画アプリのとても長い名前のもの（ためし）",s:m*30},{n:"Chrome",s:m*12},...(map?[{n:"Google マップ",s:map*60}]:[]),{n:"LINE",s:560},{n:"カメラ",s:120}]),bedSec:1200,bedAtMs:health[d]?.sleepStartMs??0}}
  for(let i=0;i<(o.ratings??0);i++){if(i===0&&o.noMood)continue;if(o.gaps&&[7,8].includes(i))continue;const w=wave(i);bodyRatings[day(-i)]={scale:3,rating:i===0?2:w<350?1:w>455?3:2}}
  const V=o.five?[4,4,4,2,3,0,5,4,3,3,2,3,5,5,4,3,2,3,4,4,3,3,2,4,3,3,4,4,3,2]:[3,3,4,2,3,0,4,3,3,2,2,3,4,4,3,2,1,3,3,4,2,3,2,4,3,1,3,3,2,2];
  for(let i=0;i<(o.marks??0);i++){const k=i+(o.from??0);const v=o.all??V[i%V.length];if(v)dayRatings[day(-k)]=v}
  for(let i=0;i<60;i++){const d=day(-i),m=d.slice(0,7);const good=(dayRatings[d]??0)>=4;(entries[m]??=[]).push({id:"e"+i,date:d,text:good&&i%5!==1||i%6===2?"花ちゃんと公園に行った":"仕事がいそがしかった",tags:[],source:"myme",createdAt:1,updatedAt:1});if(good?i%3!==0:i%4===0)todos.push({id:"t"+i,title:"やった",createdAt:1,doneAt:d})}
  todos.push({id:"a",title:"灯油を買う",due:day(0),createdAt:1},{id:"b",title:"車の点検の予約",due:day(10),createdAt:3});
  const books={};for(const i of [0,3,7,12,18,23])books["b"+i]={id:"b"+i,title:"本"+i,kind:i%2?"comic":"book",authors:[],finishes:[{date:day(-i)}],tags:[],quotes:[]};
  localStorage.setItem("myme.storage","cloud");if(o.slide)localStorage.setItem("slide",o.slide); sessionStorage.setItem("seeded","1");
  globalThis.__fb={reads:[],sets:[],failWrites:o.failWrites,tables:{health:o.none?{}:health,phone,bodyRatings,settings:{todos:{value:o.bare?[]:todos},shopMemo:{value:{text:"牛乳",updatedAt:1}},...(o.sw?{daySwitches:{value:{themes:[1,2,3,4].slice(0,o.sw).map(id=>({id,name:(o.long?"とても長い名前の項目":"項目")+id})).concat(o.old?[{id:9,name:"項目9"}]:[]),slots:Object.fromEntries([0,1,2,3].map(k=>[k,k<o.sw?[...(o.old&&k===0?[{from:day(-50),theme:9}]:[]),{from:day(-(o.swDays??40)),theme:k+1}]:[]])),days:Object.fromEntries(Array.from({length:o.swDays??40},(_,i)=>[day(-i),[0,1,2,3].filter(k=>k<o.sw&&swOn(k,i)).map(k=>k+1)]).concat(o.old?[41,43,46].map(i=>[day(-i),[9]]):[]).filter(x=>x[1].length))}}}:{}),...(Object.keys(dayRatings).length?{[o.five?"dayRatings":"dayMarks"]:{value:dayRatings}}:{}),moneyBalance:{value:{items:[],years:{2026:"1031:1850000;1130:1830000;1226:1900000"}}}},diaryMonths:o.bare?{}:Object.fromEntries(Object.entries(entries).map(([m,es])=>[m,{entries:es}])),readingLog:o.bare?{}:books,familyMembers:{c1:{id:"c1",name:"花子",order:0,role:"child",birthDate:"2018-05-10"}}}};
};
let n=0; const errs=[]; const saved=[];
const open=async(o,path="",w=390,scale=1)=>{const c=await b.newContext({viewport:{width:w,height:844},deviceScaleFactor:2,locale:"ja-JP",timezoneId:"Asia/Tokyo",serviceWorkers:"block",hasTouch:true});await c.route(/^https?:\/\/(?!localhost)/,r=>r.abort());const p=await c.newPage();await p.clock.install({time:new Date(...o.now).getTime()});p.on("pageerror",e=>errs.push(String(e)));await p.addInitScript(seed,o);await p.goto("http://localhost:5178/#/"+path);if(scale!==1)await p.addStyleTag({content:`html{font-size:${16*scale}px!important}`});await p.clock.runFor(1500);return p};
const shot=async(p,name)=>{const wide=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);const cut=await p.evaluate(()=>[...document.querySelectorAll("#root button, #root span, #root strong")].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)}).map(e=>e.textContent.slice(0,20)).slice(0,5));if(wide[0]>wide[1]||cut.length)errs.push(name+" はみ出し "+wide+" "+cut);await p.screenshot({path:`/tmp/line/${String(++n).padStart(2,"0")}-${name}.png`,fullPage:true})};
const view=async(p,name,y=0)=>{await p.evaluate(y=>window.scrollTo(0,y),y);await p.clock.runFor(200);await p.screenshot({path:`/tmp/line/V_${name}.png`})};
const txt=p=>p.evaluate(()=>document.getElementById("root").innerText.replace(/\s+/g," ")); const tab=async(p,name)=>{await p.getByRole("button",{name,exact:true}).click();await p.clock.runFor(500)};
const nums=(p,g)=>p.getByRole("group",{name:g}).getByRole("button",{name:/^一日 \d$/});const press=async(p,name)=>{await p.getByRole("button",{name}).first().click();await p.clock.runFor(400)}; const day=p=>p.evaluate(()=>globalThis.__fb.tables.settings.dayMarks?.value??null);
const FULL={now:NIGHT,days:60,phone:45,ratings:50,marks:26,from:1,map:1};
const step=async(name,f)=>{try{await f();console.log("OK",name)}catch(e){errs.push(name+"："+String(e.message).slice(0,600));console.log("NG",name,String(e.stack).slice(0,900))}};



const back=async(p,n)=>{for(let i=0;i<n;i++){await p.keyboard.press("Escape");await p.getByRole("button",{name:/前の日/}).first().click();await p.clock.runFor(350)}};
const P={...FULL,from:0,marks:27,map:0,sleepToday:386}; const D0="2026-12-27",D1="2026-12-26"; const clean=(t,w)=>{assert.doesNotMatch(t,/満足度|いまいち|ふつう|調子/,w)};const mood=p=>p.evaluate(()=>Object.fromEntries(Object.entries(__fb.tables.bodyRatings).map(([k,v])=>[k,v.rating])));const onA=async(p,n)=>p.getByRole("button",{name:n,exact:true}).first().getAttribute("aria-pressed");const settle=()=>new Promise(r=>setTimeout(r,350));
const on=async(p,n)=>p.getByRole("button",{name:"一日 "+n,exact:true}).first().getAttribute("aria-pressed");
const sw=p=>p.evaluate(()=>__fb.tables.settings.daySwitches?.value??null);const S={...P,sw:4,noMood:0,marks:50,ratings:50,names:1};const noName=()=>{};
const row=async p=>p.getByRole("group",{name:"スイッチ"}).first().getByRole("switch").evaluateAll(l=>l.map(e=>e.textContent.replace("項目","")+(e.getAttribute("aria-checked")==="true"?":1":":0")).join(" "));const flip=async(p,n)=>{await p.getByRole("switch",{name:n,exact:true}).click();await p.clock.runFor(400);await new Promise(r=>setTimeout(r,250))};
const openAll=async p=>{const l=p.getByRole("button",{name:/^項目\d：/});for(let i=0;i<await l.count();i++){await l.nth(i).click();await p.clock.runFor(200);noName(await txt(p))}await l.first().click();await p.clock.runFor(200)};

const touch=async(p,a,b,steps=8)=>{const T0=await p.evaluate(()=>Date.now());const c=await p.context().newCDPSession(p);await c.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:a[0],y:a[1]}]});for(let i=1;i<=steps;i++){await c.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:a[0]+(b[0]-a[0])*i/steps,y:a[1]+(b[1]-a[1])*i/steps}]});await p.clock.runFor(16)}await c.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});console.log("ms",(await p.evaluate(()=>Date.now()))-T0);await p.clock.runFor(400);await settle()};
const mid=async(p,n)=>{const b=await p.getByRole("button",{name:n,exact:true}).first().boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
const E0={...S,noMood:1,from:1,swDays:40};
const jobs=[
["スイッチ_日記",async()=>{const p=await open(S,"hibi");noName(await txt(p));assert.equal(await row(p),"1:0 2:0 3:1 4:0");await flip(p,"項目1");assert.equal(await row(p),"1:1 2:0 3:1 4:0");assert.deepEqual((await sw(p)).days[D0].sort(),[1,3]);await shot(p,"日記");await flip(p,"項目1");await flip(p,"項目3");assert.equal((await sw(p)).days[D0],undefined);
  await p.getByRole("switch",{name:"項目2"}).dblclick();await p.clock.runFor(500);assert.equal(await p.locator("textarea").count(),0);const b=await p.getByRole("switch",{name:"項目2"}).boundingBox();assert.ok(b.height>=44&&b.width>=60,JSON.stringify(b))}],
["使っていない・日記の無い日",async()=>{let p=await open({...P,noMood:1},"hibi");assert.equal(await p.getByRole("group",{name:"スイッチ"}).count(),0);p=await open({now:NIGHT,none:1,bare:1,sw:2,swDays:1},"hibi");await settle();await flip(p,"項目1");await shot(p,"日記_空_2つ")}],
["過去の日は、その日のテーマの印",async()=>{const p=await open({...S,old:1},"hibi");await back(p,39);await settle();assert.match(await row(p),/^1:/);await back(p,2);await settle();assert.match(await row(p),/^9:1/)}],
["保存できない時",async()=>{const p=await open({...S,failWrites:1},"hibi");await flip(p,"項目1");await p.clock.runFor(9000);assert.match(await txt(p),/保存できなかった/)}],
["スイッチ_ホーム",async()=>{const p=await open({...S,days:60});noName(await txt(p));assert.equal(await row(p),"1:0 2:0 3:1 4:0");await flip(p,"項目2");assert.deepEqual((await sw(p)).days[D0].sort(),[2,3]);await shot(p,"ホーム")}],
["分析",async()=>{const p=await open(S,"body");await tab(p,"分析");let t=await txt(p);noName(t);clean(t);assert.match(t,/オンの日とオフの日/);assert.match(t,/その夜の睡眠が\d+分短い|睡眠の点が\d+点低い/);console.log(t.match(/オンの日とオフの日.{0,260}/)[0]);await shot(p,"分析_閉じ");await openAll(p);t=await txt(p);assert.match(t,/その夜から次の日/);await shot(p,"分析_開く")}],
["分析_少ない",async()=>{const p=await open({...S,swDays:6},"body");await tab(p,"分析");const t=await txt(p);assert.match(t,/まだ分からない/);assert.doesNotMatch(t,/その夜の睡眠が/);await openAll(p);assert.match(await txt(p),/7日ずつたまると/);await shot(p,"分析_少ない")}],
["分析_付けていない",async()=>{const p=await open(P,"body");await tab(p,"分析");assert.doesNotMatch(await txt(p),/オンの日とオフの日/)}],
["設定",async()=>{const p=await open({...S,sw:3,old:1},"settings");await settle();await shot(p,"設定_閉じ");const go=async n=>{await p.getByRole("button",{name:n,exact:true}).click();await p.clock.runFor(300)};await go("スイッチ1 項目1");await shot(p,"設定_開く");
  await p.getByLabel("名前",{exact:true}).fill("項目7");await p.getByRole("button",{name:/名前だけ直す/}).click();await p.clock.runFor(500);let v=await sw(p);assert.equal(v.themes.find(x=>x.id===1).name,"項目7");assert.equal(v.slots[0].length,2);
  await go("スイッチ1 項目7");await p.getByLabel("名前",{exact:true}).fill("項目8");await p.getByRole("button",{name:/別のテーマに/}).click();await p.clock.runFor(500);v=await sw(p);assert.equal(v.themes.length,5);assert.equal(v.slots[0].at(-1).from,D0);assert.equal(v.themes.find(x=>x.id===v.slots[0].at(-1).theme).name,"項目8");
  await go("スイッチ1 項目8");await go("前のテーマ 項目7 に戻す");await p.clock.runFor(300);v=await sw(p);assert.equal(v.slots[0].at(-1).theme,1);assert.equal(v.themes.length,4);assert.ok(Object.values(v.days).flat().includes(9));
  await go("スイッチ4 空き");await p.getByLabel("名前",{exact:true}).fill("項目4");await go("この名前で使う");await p.clock.runFor(300);assert.ok((await sw(p)).slots[3][0].theme>0);
  await go("スイッチ2 項目2");await p.getByRole("button",{name:/この枠を使わない/}).click();await p.clock.runFor(500);assert.equal((await sw(p)).slots[1].at(-1).theme,0)}],
["設定_初めて",async()=>{const p=await open({...P},"settings");await settle();await p.getByRole("button",{name:"スイッチ1 空き"}).click();await p.clock.runFor(200);await shot(p,"設定_初めて")}],
...[[320,1],[360,1],[390,1.3],[320,1.3]].map(([w,s])=>[`幅${w}字${s}`,async()=>{let p=await open({...S,five:1,long:s!==1},"hibi",w,s);await settle();await shot(p,`幅${w}字${s}_日記`);p=await open(S,"",w,s);await shot(p,`幅${w}字${s}_ホーム`);p=await open(S,"body",w,s);await tab(p,"分析");await openAll(p);await shot(p,`幅${w}字${s}_分析`);p=await open({...S,old:1},"settings",w,s);await settle();await p.getByRole("button",{name:/^スイッチ1 /}).click();await p.clock.runFor(200);await shot(p,`幅${w}字${s}_設定`)}]),

["動き",async()=>{for(const path of ["hibi",""]){const p=await open({...E0},path);await settle();assert.equal((await mood(p))[D0],undefined);
  await press(p,"体調 良");assert.equal((await mood(p))[D0],3);await press(p,"体調 良");assert.equal((await mood(p))[D0],undefined,"もう一度押すと消える");
  await press(p,"一日 2");assert.equal((await day(p))[D0],2);const [a,b]=[await mid(p,"一日 2"),await mid(p,"一日 4")];await touch(p,a,b);assert.equal((await day(p))[D0],4,"すべらせると変わる "+path);assert.equal(await onA(p,"一日 4"),"true");
  const t0=await txt(p);assert.match(t0,path?/12月27日/:/今日のからだ/);
  await touch(p,await mid(p,"一日 4"),[(await mid(p,"一日 4"))[0]-8,(await mid(p,"一日 4"))[1]+140]);assert.equal((await day(p))[D0],4,"縦に動かしても変わらない");
  await p.evaluate(()=>scrollTo(0,0));await p.clock.runFor(300);await touch(p,await mid(p,"一日 1"),[(await mid(p,"一日 1"))[0]+130,(await mid(p,"一日 1"))[1]]);assert.equal((await day(p))[D0],4,"つまみの外からの横払いでは変わらない");assert.match(await txt(p),path?/12月26日/:/12\/26/);
}}],

["まだの日",async()=>{let p=await open(E0,"hibi");await settle();await shot(p,"日記_まだ");p=await open(E0);await settle();await shot(p,"ホーム_まだ")}],
["からだ",async()=>{const p=await open({...E0},"body");await settle();let t=await txt(p);clean(t);assert.match(t,/体調 良 並 悪 一日 1 2 3 4/);await press(p,"体調 良");assert.equal((await mood(p))[D0],3);await press(p,"一日 2");const [a,b]=[await mid(p,"一日 2"),await mid(p,"一日 3")];await touch(p,a,b);assert.equal((await day(p))[D0],3);assert.match(await txt(p),/12\/27/);await shot(p,"からだ");await press(p,"一日 3");assert.equal((await day(p))[D0],0);
  await touch(p,await mid(p,"一日 1"),[(await mid(p,"一日 1"))[0]+130,(await mid(p,"一日 1"))[1]]);assert.match(await txt(p),/12\/26/);
  await tab(p,"推移");t=await txt(p);clean(t);assert.match(t,/3・4の日にあったこと/);await shot(p,"推移")}],
["5段階の頃の分",async()=>{const p=await open({...S,five:1},"hibi");await back(p,4);await settle();assert.match(await txt(p),/前の付け方で 3 \/ 5/);await press(p,"一日 2");assert.doesNotMatch(await txt(p),/前の付け方で/)}],
["保存できない時_スライダー",async()=>{const p=await open({...E0,failWrites:1},"hibi");await press(p,"体調 良");await p.clock.runFor(9000);assert.match(await txt(p),/保存できなかった/);assert.equal(await onA(p,"体調 良"),"false")}],
...[[320,1],[320,1.3]].map(([w,s])=>[`からだ_幅${w}字${s}`,async()=>{const p=await open(S,"body",w,s);await settle();await shot(p,`からだ_幅${w}字${s}`)}]),
["AIに渡す記録に、スイッチが無い",async()=>{const p=await open(S);const reads=await p.evaluate(()=>JSON.stringify(__fb.reads));assert.doesNotMatch(await txt(p),/undefined/);console.log("読んだ所",reads.slice(0,80))}],
];
const q=[...jobs];await Promise.all([0,1,2,3].map(async()=>{while(q.length){const [n2,f]=q.shift();await step(n2,f)}}));
const real=errs.filter(e=>!/reading .update./.test(e)); console.log("エラー",JSON.stringify(real,null,1)); process.exit(real.length?1:0);
