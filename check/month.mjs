// からだの「月」と「分析」を、作りものの記録で動かす
import assert from "node:assert/strict"; import { chromium } from "playwright-core"; import { createServer } from "node:http"; import { readFileSync, existsSync, mkdirSync } from "node:fs"; import { extname, join } from "node:path";
const T={".html":"text/html",".js":"text/javascript",".css":"text/css"}; createServer((q,r)=>{const p=new URL(q.url,"http://x").pathname;const f=join("dist",p==="/"?"index.html":p);if(!existsSync(f)){r.statusCode=404;return r.end()}r.setHeader("content-type",T[extname(f)]??"application/octet-stream");r.end(readFileSync(f))}).listen(5174);
mkdirSync("/tmp/month",{recursive:true}); const b=await chromium.launch({channel:"chrome"});
// 27日の昼に固定する（作りものの日付）
const NOW=new Date(2026,11,27,18,20).getTime();
const seed=(o)=>{const pad=n=>String(n).padStart(2,"0"); const day=n=>{const d=new Date(2026,11,27+n);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`}; const mid=(s,m)=>{const [y,a,d]=s.split("-").map(Number);return new Date(y,a-1,d,0,m).getTime()};
  const health={},phone={},ratings={}; const wave=i=>Math.round(385+70*Math.sin(i*1.9)+55*Math.sin(i*0.7+1)+(i%7===1?70:0));
  for(let i=0;i<(o.days??100);i++){const d=day(-i); if(o.gaps&&[4,5,9,14,16].includes(i))continue; const sl=wave(i),bed=mid(d,-(60-((i*37)%95)));health[d]={sleepMin:sl,awakeMin:12,deepMin:62,lightMin:sl-150,remMin:88,hrSleepAvg:54+i%4,sleepStartMs:bed,sleepEndMs:bed+(sl+12)*60000,steps:4200+(i*997)%5000,kcalActive:300+(i*53)%200,kcalTotal:2300,spo2Avg:96};}
  for(let i=0;i<(o.phone??0);i++){if(o.gaps&&i===3)continue;const d=day(-i);const m=Math.round(150+70*Math.sin(i*1.3)+(wave(i)<380?45:0));phone[d]={totalSec:(i===0?96:m)*60,untilMs:i===0?mid(d,1090):mid(d,1440),apps:JSON.stringify([{n:"YouTube",s:3000},{n:"Chrome",s:1200}]),bedSec:Math.max(0,Math.min(55,Math.round((420-wave(i))/3+20)))*60,bedAtMs:health[d]?.sleepStartMs??0}}
  for(let i=0;i<(o.ratings??0);i++){const w=wave(i);ratings[day(-i)]=w<370?1:o.good&&w>470?3:2}
  globalThis.__fb={reads:[],sets:[],health,phone,ratings};};
let n=0; const errs=[];
const open=async(o,tab,w=390,scale=1)=>{const c=await b.newContext({viewport:{width:w,height:800},deviceScaleFactor:2,locale:"ja-JP",timezoneId:"Asia/Tokyo",serviceWorkers:"block",hasTouch:true});await c.route(/^https?:\/\/(?!localhost)/,r=>r.abort());const p=await c.newPage();await p.clock.install({time:NOW});p.on("pageerror",e=>errs.push(String(e)));await p.addInitScript(seed,o);await p.goto("http://localhost:5174/#/body");if(scale!==1)await p.addStyleTag({content:`html{font-size:${16*scale}px!important}`});await p.clock.runFor(900);await p.getByRole("button",{name:tab,exact:true}).click();await p.clock.runFor(400);return p};
const shot=async(p,name)=>{const wide=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);assert.ok(wide[0]<=wide[1],name+" 横にはみ出し "+wide);await p.screenshot({path:`/tmp/month/${String(++n).padStart(2,"0")}-${name}.png`,fullPage:true})};
const txt=p=>p.evaluate(()=>document.getElementById("root").innerText.replace(/\s+/g," "));
const open1=p=>p.getByRole("button",{name:/^\d+月\d+日.*を開く$/});
if(process.argv[2]!=="analysis"){
{ const p=await open({phone:12,ratings:10},"月"); let t=await txt(p); console.log(t.slice(0,420)); assert.match(t,/足りた（7:00〜） \d+日/); assert.match(t,/11日の平均/); assert.match(await open1(p).innerText(),/12月27日/); assert.match(t,/1:36 18:10 までの分/); await shot(p,"month");
  const s=p.getByRole("slider"); const box=await s.boundingBox(); await p.touchscreen.tap(box.x+box.width*0.62,box.y+70); await p.clock.runFor(100); const a=await open1(p).innerText(); assert.doesNotMatch(a,/12月27日/); await shot(p,"month-tap"); await s.focus(); await p.keyboard.press("ArrowLeft"); await p.clock.runFor(50); const c=await open1(p).innerText(); assert.notEqual(a.split("\n")[0],c.split("\n")[0]); console.log("押した日",a.split("\n")[0],"左で",c.split("\n")[0]);
  await p.touchscreen.tap(box.x+box.width-3,box.y+70); await p.clock.runFor(50); assert.match(await open1(p).innerText(),/12月27日/); // まだ来ていない日を押しても今日まで
  await p.touchscreen.tap(box.x+box.width*0.62,box.y+70); await p.clock.runFor(50); const w=(await open1(p).innerText()).split("\n")[0]; await open1(p).click(); await p.clock.runFor(500); assert.ok((await txt(p)).includes(w),"その日が開く"); assert.match(await txt(p),/すべて/);
  await p.getByRole("button",{name:"月",exact:true}).click(); await p.clock.runFor(200); await p.getByLabel("前の月").click(); await p.clock.runFor(500); t=await txt(p); assert.match(t,/2026年11月/); assert.match(t,/この月は、届いた記録がない/); await shot(p,"month-nov"); for(let i=0;i<3;i++){await p.getByLabel("前の月").click();await p.clock.runFor(700)} t=await txt(p); assert.match(t,/2026年8月/); assert.match(t,/この月は、睡眠の記録がない/); await shot(p,"month-none"); }
{ const p=await open({phone:12,ratings:10,gaps:1,good:1},"月"); await shot(p,"month-gaps"); }
{ const p=await open({days:3,ratings:1},"月"); assert.match(await txt(p),/今すぐ同期/); await shot(p,"month-few"); }
for(const [w,s] of [[320,1],[390,1.3]]){ const p=await open({phone:27,ratings:27,good:1},"月",w,s); await shot(p,`month-${w}-${s}`); }
{ const p=await open({phone:12,ratings:10},"分析"); const t=await txt(p); assert.doesNotMatch(t,/「いい」が0%、少ない日は0%/); assert.doesNotMatch(t,/「いい」が0%、未満の日は0%/); await shot(p,"analysis-old"); }
}
const real=errs.filter(e=>!/reading .update./.test(e)); console.log("OK 月 エラー",real,errs.length-real.length); assert.equal(real.length,0); process.exit(0);
