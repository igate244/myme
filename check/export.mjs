// 「AIに渡すファイル」を、作りものの1年分の記録で動かす
import assert from "node:assert/strict"; import { chromium } from "playwright-core"; import { createServer } from "node:http"; import { readFileSync, existsSync, mkdirSync } from "node:fs"; import { extname, join } from "node:path";
const T={".html":"text/html",".js":"text/javascript",".css":"text/css"};
createServer((q,r)=>{const p=new URL(q.url,"http://x").pathname;const f=join("dist",p==="/"?"index.html":p);if(!existsSync(f)){r.statusCode=404;return r.end()}r.setHeader("content-type",T[extname(f)]??"application/octet-stream");r.end(readFileSync(f))}).listen(5178);
mkdirSync("/tmp/line",{recursive:true}); const b=await chromium.launch({channel:"chrome"}); const errs=[];
let seed=7;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(R()*a.length)],n=(a,c)=>Math.round(a+R()*(c-a));
const S=["朝から花子と公園へ行って、すべり台を何十回もすべった。","仕事は打ち合わせが続いて、昼を食べそこねた。","夜は家族みんなで鍋。太郎がおかわりをして驚いた。","早めに寝たら、朝の気分がぜんぜん違う。","雨だったので家で映画を見て過ごした。"];
const YEAR=()=>{seed=7;const t={health:{},phone:{},room:{},bodyRatings:{},settings:{},diaryMonths:{},moneyMonths:{},readingLog:{},familyMembers:{a:{id:"a",name:"花子",order:0,birthDate:"2017-10-10",role:"child"},p:{id:"p",name:"妻",order:3,birthDate:"1992-02-02",role:"partner"}},growthLogs:{},lifeLogs:{},works:{},legacies:{y:{id:"y",userId:"u",title:"手紙の題",content:"手紙の中身です",category:"message",date:"2026-05-05",createdAt:1}},bucketList:{},selfAsk:{q:{id:"q",q:"夏は何した？",at:"2026-09-01",createdAt:"2026-09-01T00:00:00",answer:"海に行った",dates:[],mode:"normal",diaryCount:1}}};
 const marks={},sw={};for(let i=0;i<430;i++){const d=new Date(Date.parse("2025-10-30")+i*864e5).toISOString().slice(0,10),m=d.slice(0,7);
  (t.diaryMonths[m]??={entries:[]}).entries.push({id:"d"+d,date:d,text:d+"の日記。"+Array.from({length:n(1,5)},()=>pick(S)).join(""),tags:R()<.4?["家族"]:[],place:"みほん県 みほん市",temp:20,source:"myme",createdAt:1,updatedAt:1});
  const st=new Date(d+"T00:00:00").getTime()-n(0,90)*6e4,sl=n(340,480);t.health[d]={sleepMin:sl,deepMin:70,awakeMin:n(0,40),steps:n(3000,12000),hrSleepAvg:55,spo2Avg:97,kcalActive:300,sleepStartMs:st,sleepEndMs:st+sl*6e4};
  t.phone[d]={totalSec:n(6000,16000),apps:JSON.stringify([{n:"YouTube",s:n(60,4000)},{n:"カメラ",s:n(60,900)}]),untilMs:new Date(d+"T00:00:00").getTime()+864e5};t.room[d]={s:Array.from({length:48},(_,k)=>`${Math.floor(new Date(d+"T00:00:00").getTime()/6e4)+k*30},${n(180,260)/10},${n(40,70)}`).join(";")};
  t.bodyRatings[d]={rating:n(1,3),scale:3};marks[d]=n(1,4);
  for(let k=n(0,6);k>0;k--)(t.moneyMonths[m]??={rows:[]}).rows.push({id:"m"+d+k,date:d,name:pick(["スーパーみほん","コンビニ見本","ネット通販みほん"]),amount:-n(150,9000),bank:"みほんカード 1234567890",cat:pick(["食費","日用品"])});}
 t.settings={dayMarks:{value:marks},daySwitches:{value:{themes:[{id:1,name:"項目いち"}],slots:[1,0,0,0],days:{"1":["2026-06-01"]}}},todos:{value:[{id:"t",title:"用事の見本",createdAt:1,doneAt:"2026-03-03"}]}};return t};
const ext=[];
const open=async(o={})=>{const {w=390,scale=1,path="settings",tables=YEAR(),h=844,share,fail}=o;const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:"ja-JP",timezoneId:"Asia/Tokyo",serviceWorkers:"block",hasTouch:true,acceptDownloads:true});c.setDefaultTimeout(9000);await c.route(/^https?:\/\/(?!localhost)/,r=>{ext.push(r.request().url());r.abort()});const p=await c.newPage();p.on("pageerror",e=>errs.push("画面 "+e));
  await p.addInitScript(({s,share})=>{sessionStorage.setItem("myme.leftAt",String(Date.now()));localStorage.setItem("myme.storage","cloud");globalThis.__fb??={reads:[],sets:[],tables:s};if(share){globalThis.__shared=[];navigator.canShare=()=>true;navigator.share=async d=>{const f=d.files[0];__shared.push({name:f.name,type:f.type,text:await f.text(),keys:Object.keys(d)});if(share==="abort")throw new DOMException("x","AbortError");if(share==="ng")throw new DOMException("x","NotAllowedError")}}},{s:tables,share});
  await p.goto(`http://localhost:5178/#/${path}`);if(scale!==1)await p.addStyleTag({content:`html{font-size:${16*scale}px!important}`});await p.waitForTimeout(700);return p};
const btn=(p,x,exact=true)=>p.getByRole("button",{name:x,exact}),box=(p,x)=>p.getByRole("checkbox",{name:x,exact:true}),page=p=>p.getByRole("dialog",{name:"AIに渡すファイル"});
const pic=(p,x)=>p.screenshot({path:`/tmp/line/${x}.png`});
const wide=async(p,x)=>{const w=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,...[...document.querySelectorAll('[aria-label="AIに渡すファイル"]')].map(d=>d.scrollWidth-d.clientWidth)]);assert.ok(w[0]<=w[1]&&w.slice(2).every(v=>v<=0),x+" はみ出し "+w)};
const go=async p=>{await btn(p,/^AIに渡すファイルを作る/).click();await page(p).waitFor();await p.getByText(/^全部で約/).waitFor()};
const save=async p=>{const [d]=await Promise.all([p.waitForEvent("download"),btn(p,"スマホに保存").click()]);return {name:d.suggestedFilename(),text:readFileSync(await d.path(),"utf8")}};
const step=async(name,f)=>{try{await f();console.log("OK",name)}catch(e){errs.push(name);console.log("NG",name,String(e.stack).slice(0,900))}};
await Promise.all([
step("設定から開いて、去年を保存",async()=>{const p=await open();await p.waitForTimeout(300);await btn(p,/^AIに渡すファイルを作る/).scrollIntoViewIfNeeded();await pic(p,"01-settings");const t=Date.now();await go(p);console.log("全部 開いてから",Date.now()-t,"ms");await wide(p,"390");await pic(p,"02-page");
  const y=Number(new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format(new Date()).slice(0,4));assert.equal(y,2027);assert.equal(await btn(p,"2026年").getAttribute("aria-pressed"),"true");assert.equal(await box(p,"未来への手紙").getAttribute("aria-checked"),"false");
  const f=await save(p);assert.equal(f.name,"MYME_2026年.txt");assert.equal(f.text.charCodeAt(0),0xfeff);console.log("全部",f.text.length,"字",Math.round(Buffer.byteLength(f.text)/1024),"KB");await p.getByText(/を保存した。AIのアプリの＋から/).waitFor();await pic(p,"03-saved");
  assert.equal((f.text.match(/の日記。/g)??[]).length,365);assert.ok(f.text.includes("2026-01-01の日記")&&f.text.includes("2026-12-31の日記"));assert.doesNotMatch(f.text,/2025-12-31の日記|2027-01-01の日記|項目いち|手紙の中身|手紙の題|1234567890|海に行った|undefined|NaN/);
  assert.match(f.text,/- 睡眠：365日分（2026-01-01〜2026-12-31）/);assert.match(f.text,/- 部屋の気温と湿度：365日分/);assert.match(f.text,/\n2026-01-01 木\|\d\|[良並悪]\|\d+\|/);assert.match(f.text,/夏は何した？/);
  // 手紙を入れる
  await box(p,"未来への手紙").click();assert.match((await save(p)).text,/手紙の中身です/);
  // 種類を外す
  await box(p,"お金").click();const g=await save(p);assert.doesNotMatch(g.text,/スーパーみほん|出費\(円\)/);assert.match(g.text,/本人が今回は外した種類：お金/);
  assert.deepEqual(await p.evaluate(()=>__fb.sets),[]);})
,step("期間を選ぶ：先月・今年・自分で・逆・昔",async()=>{const p=await open();await go(p);await btn(p,"12月").click();let f=await save(p);assert.equal(f.name,"MYME_2026年12月.txt");assert.equal((f.text.match(/の日記。/g)??[]).length,31);
  await btn(p,"2027年").click();f=await save(p);assert.ok(f.text.includes("2027-01-01の日記")&&!f.text.includes("2026-12-31の日記"));
  await btn(p,"自分で選ぶ").click();await p.getByLabel("はじめの日").fill("2026-08-13");await p.getByLabel("終わりの日").fill("2026-08-15");await p.waitForTimeout(200);await wide(p,"自分で");await pic(p,"04-own");f=await save(p);assert.equal(f.name,"MYME_2026-08-13〜2026-08-15.txt");assert.equal((f.text.match(/の日記。/g)??[]).length,3);
  await p.getByLabel("終わりの日").fill("2026-08-01");await p.getByText("はじめの日と終わりの日を入れてね").waitFor();assert.ok(await btn(p,"スマホに保存").isDisabled());
  await p.getByLabel("終わりの日").fill("2026-08-15");await p.getByLabel("はじめの日").fill("2025-11-01");await p.getByText(/^全部で約/).waitFor();f=await save(p);assert.match(f.text,/2025-11-01 土\|/)})
,step("アプリに送る：送れる・やめた・送れない",async()=>{const p=await open({share:"ok"});await go(p);await wide(p,"共有あり");await pic(p,"05-share");await btn(p,"アプリに送る").click();await p.waitForTimeout(300);const s=await p.evaluate(()=>__shared);assert.equal(s.length,1);assert.deepEqual([s[0].name,s[0].type,s[0].keys],["MYME_2026年.txt","text/plain",["files"]]);assert.ok(s[0].text.includes("2026-12-31の日記"));
  const q=await open({share:"abort"});await go(q);await btn(q,"アプリに送る").click();await q.waitForTimeout(300);assert.equal(await q.getByRole("alert").count(),0);
  const r=await open({share:"ng"});await go(r);await btn(r,"アプリに送る").click();await r.getByText(/送れなかった/).waitFor()})
,step("AIに聞くから開いて、戻る・戻る",async()=>{const p=await open({path:""});await btn(p,"AIに聞く").click();await btn(p,"ファイルにして、ほかのAIに聞く ›").waitFor();await pic(p,"06-ask");await btn(p,"ファイルにして、ほかのAIに聞く ›").click();await page(p).waitFor();await p.getByText(/^全部で約/).waitFor();await pic(p,"07-from-ask");await p.goBack();await p.waitForTimeout(300);assert.equal(await page(p).count(),0);await p.getByRole("dialog",{name:"AIに聞く"}).waitFor();await p.goBack();await p.waitForTimeout(300);assert.equal(await p.getByRole("dialog").count(),0);assert.ok(await btn(p,"AIに聞く").isVisible());
  const q=await open();await go(q);await page(q).getByRole("button",{name:/戻る/}).click();await q.waitForTimeout(300);assert.equal(await page(q).count(),0);assert.ok(await btn(q,/^AIに渡すファイルを作る/).isVisible())})
,step("せまい画面・大きい文字",async()=>{const p=await open({w:320,scale:1.3,share:"ok"});await go(p);await wide(p,"320");await pic(p,"08-320");await btn(p,"自分で選ぶ").click();await p.waitForTimeout(150);await wide(p,"320自分で");await pic(p,"09-320own")})
,step("記録が無い人・読めない種類",async()=>{const e={};for(const k of Object.keys(YEAR()))e[k]={};const p=await open({tables:e});await btn(p,/^AIに渡すファイルを作る/).click();await p.getByText(/^全部で約/).waitFor();await pic(p,"10-empty");assert.match((await save(p)).text,/この期間に記録が無かった種類：日記/)})
]);
console.log("外へのアクセス",[...new Set(ext.map(u=>new URL(u).host))].join(",")||"なし");
console.log(errs.length?"だめ "+errs.join(" / "):"全部OK");await b.close();process.exit(errs.length?1:0);
