
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const landlord=require('./landlord');
const MAX=Number(process.env.MAX_TENANTS||45);
const PERSIST=process.env.PERSIST_DIR||path.join(__dirname,'..');
const META=path.join(PERSIST,'meta'),TENANTS=path.join(PERSIST,'data','tenants');
const hits=new Map();
const RISKY=['autoStatus.json','autoreact.json','autoread.json','chatbot.json','mention.json','presence.json','antidelete.json','autotyping.json','anticall.json'];
function limited(ip){const n=Date.now(),a=(hits.get(ip)||[]).filter(t=>n-t<600000);a.push(n);hits.set(ip,a);return a.length>10}
function metaPath(n){return path.join(META,n+'.json')}
function getMeta(n){try{return JSON.parse(fs.readFileSync(metaPath(n),'utf8'))}catch{return null}}
function setMeta(n,m){fs.mkdirSync(META,{recursive:true});fs.writeFileSync(metaPath(n),JSON.stringify(m))}
function hash(k,s){return crypto.createHash('sha256').update(s+':'+k).digest('hex')}
function keyOk(n,k,master){
  if(master)return true;
  const m=getMeta(n); if(!m||!m.hash)return true;
  return !!k&&crypto.timingSafeEqual(Buffer.from(hash(k,m.salt)),Buffer.from(m.hash));
}
function promote(n){
  const m=getMeta(n),e=landlord.list().find(t=>t.number===n);
  if(m&&m.pendingHash&&e&&e.connected){m.hash=m.pendingHash;m.salt=m.pendingSalt;delete m.pendingHash;delete m.pendingSalt;setMeta(n,m)}
}
function resetRisky(n){for(const f of RISKY)try{fs.rmSync(path.join(TENANTS,n,f),{force:true})}catch{}}
function wipeSession(n){landlord.stop(n);fs.rmSync(path.join(landlord.SESSIONS_DIR,n),{recursive:true,force:true})}
const PAGE=`<!doctype html><html lang=en><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name=theme-color content="#04050c"><title>DACH XMD LITE</title>
<style>
:root{--bg:#04050c;--ink:#eef1ff;--mut:#9aa2c8;--dim:#6a729d;--cy:#00d4ff;--rd:#ff2d63;--gr:#27e8a7;--am:#ffc34d;--ln:rgba(255,255,255,.1);--fl:rgba(255,255,255,.05)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
[hidden]{display:none!important}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px 16px;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-x:hidden}
.bg{position:fixed;inset:0;overflow:hidden;pointer-events:none;background:radial-gradient(110% 70% at 50% -10%,#0b1233,var(--bg) 65%)}
.bg:before,.bg:after{content:"";position:absolute;inset:-40%}
.bg:before{background:repeating-linear-gradient(115deg,transparent 0 90px,rgba(0,140,255,.2) 110px,transparent 150px,rgba(255,0,60,.17) 190px,transparent 240px);animation:flow 14s linear infinite;will-change:transform}
.bg:after{background:radial-gradient(circle at 20% 20%,rgba(0,120,255,.26),transparent 45%),radial-gradient(circle at 80% 85%,rgba(255,30,90,.22),transparent 45%)}
@keyframes flow{to{transform:translate3d(265px,0,0)}}
.card{position:relative;width:min(100%,440px);padding:26px 22px;border-radius:26px;background:rgba(9,12,28,.84);border:1px solid var(--ln);box-shadow:0 30px 80px -20px #000,0 0 50px -12px rgba(0,130,255,.4),0 0 50px -20px rgba(255,45,99,.35);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
@supports ((-webkit-mask-composite:xor) or (mask-composite:exclude)){.card{border-color:transparent}.card:before{content:"";position:absolute;inset:0;padding:1px;border-radius:inherit;background:linear-gradient(140deg,rgba(0,212,255,.85),rgba(60,100,255,.12) 45%,rgba(255,45,99,.75));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;pointer-events:none}}
.logo{position:relative;width:92px;height:92px;margin:0 auto 14px}
.logo:before{content:"";position:absolute;inset:-5px;border-radius:50%;background:conic-gradient(var(--cy),#2f7bff,var(--rd),var(--cy));box-shadow:0 0 26px rgba(0,212,255,.45),0 0 32px rgba(255,0,76,.3)}
.logo img,.logo b{position:relative;width:100%;height:100%;border-radius:50%;border:4px solid #090c1c;object-fit:cover;background:#0b0e22}
.logo b{display:grid;place-items:center;color:var(--cy);font-size:36px}
h1{margin:0;text-align:center;font-size:25px;font-weight:900;letter-spacing:.22em;text-indent:.22em;color:#fff;text-shadow:0 0 10px rgba(0,212,255,.8),0 0 26px rgba(255,0,76,.5)}
.sub{margin:6px 0 22px;text-align:center;color:var(--mut);font-size:14px}
.steps{display:flex;margin:0 0 22px;padding:0;list-style:none}
.steps li{position:relative;flex:1;text-align:center;font-size:12px;font-weight:600;color:var(--dim)}
.steps li:before{content:attr(data-n);position:relative;z-index:1;display:grid;place-items:center;width:26px;height:26px;margin:0 auto 5px;border-radius:50%;background:#0d1124;border:1px solid var(--ln);font-size:12px;font-weight:800;transition:.3s}
.steps li:not(:last-child):after{content:"";position:absolute;top:12px;left:calc(50% + 17px);right:calc(-50% + 17px);height:2px;background:var(--ln);transition:.3s}
.steps .on,.steps .done{color:var(--ink)}
.steps .on:before{border-color:var(--cy);color:var(--cy);box-shadow:0 0 0 4px rgba(0,212,255,.13),0 0 16px rgba(0,212,255,.5)}
.steps .done:before{border-color:transparent;background:linear-gradient(135deg,var(--cy),#2f7bff);color:#00131c}
.steps .done:after{background:var(--cy)}
.f{margin-bottom:14px}
label{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 6px;font-size:13px;font-weight:700}
label small{font-size:12px;font-weight:400;color:var(--dim)}
.w{display:flex;align-items:center;border-radius:12px;background:var(--fl);border:1px solid var(--ln);transition:border-color .2s,box-shadow .2s}
.w:focus-within{border-color:rgba(0,212,255,.7);box-shadow:0 0 0 4px rgba(0,212,255,.12)}
.w.ok{border-color:rgba(39,232,167,.55)}
.w.bad{border-color:var(--rd);box-shadow:0 0 0 4px rgba(255,45,99,.15);animation:shake .35s}
@keyframes shake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
input{flex:1;min-width:0;height:52px;padding:0 14px;background:none;border:0;outline:0;color:var(--ink);font:16px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
input::placeholder{color:var(--dim)}
input:-webkit-autofill{-webkit-text-fill-color:var(--ink);transition:background-color 9999s}
.eye{flex:none;height:52px;padding:0 14px;background:none;border:0;color:var(--cy);font:700 13px system-ui,sans-serif;cursor:pointer}
.h{margin:6px 2px 0;font-size:12.5px;color:var(--dim)}
details{margin:0 0 16px;padding:0 12px;border:1px dashed var(--ln);border-radius:12px}
details[open]{padding-bottom:12px}
summary{display:flex;justify-content:space-between;align-items:center;height:44px;list-style:none;cursor:pointer;font-size:13px;font-weight:600;color:var(--mut)}
summary::-webkit-details-marker{display:none}
summary:after{content:"+";font-size:19px;color:var(--cy)}
details[open] summary:after{content:"-"}
summary em{margin-left:8px;padding:2px 9px;border-radius:99px;background:var(--rd);color:#fff;font-size:11px;font-style:normal;font-weight:700}
.b{position:relative;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:52px;border:0;border-radius:12px;color:#fff;font:800 15px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;transition:transform .15s,opacity .2s,background .2s}
.b:active{transform:scale(.97)}
.b:disabled{opacity:.5;cursor:not-allowed}
.b:focus-visible,.eye:focus-visible,.chip:focus-visible,summary:focus-visible{outline:2px solid var(--cy);outline-offset:2px}
.pri{background:linear-gradient(100deg,#0a7cff,#6f4bff 55%,#ff2d63);box-shadow:0 10px 28px -8px rgba(70,110,255,.7),0 6px 22px -10px rgba(255,45,99,.6)}
.sec{background:var(--fl);border:1px solid var(--ln);color:var(--ink);font-weight:700}
.dng{background:rgba(255,45,99,.08);border:1px solid rgba(255,45,99,.4);color:#ff8aa6;font-weight:700}
.ld:disabled{opacity:1}
.ld:after{content:"";width:15px;height:15px;border-radius:50%;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.row{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
@media(hover:hover){.sec:hover{background:rgba(255,255,255,.09)}.dng:hover{background:rgba(255,45,99,.18)}.pri:hover{filter:brightness(1.12)}}
#res{--c:#5cc8ff;margin-top:18px;padding:18px;border-radius:16px;background:var(--fl);border:1px solid var(--ln);text-align:center;animation:rise .3s both}
#res[data-t=err]{--c:#ff7b9c;border-color:rgba(255,45,99,.5);background:rgba(255,45,99,.07)}
#res[data-t=warn]{--c:var(--am);border-color:rgba(255,195,77,.5);background:rgba(255,195,77,.07)}
#res[data-t=ok]{--c:var(--gr);border-color:rgba(39,232,167,.5);background:rgba(39,232,167,.07)}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
.dots{display:flex;justify-content:center;gap:8px;margin:4px 0 10px}
.dots i{width:13px;height:13px;border-radius:50%;background:var(--cy);box-shadow:0 0 12px var(--cy);animation:bn .9s infinite alternate}
.dots i:nth-child(2){background:var(--rd);box-shadow:0 0 12px var(--rd);animation-delay:.2s}
.dots i:nth-child(3){animation-delay:.4s}
@keyframes bn{to{transform:translateY(-12px) scale(1.2);opacity:.6}}
.nt{display:flex;gap:10px;align-items:flex-start;text-align:left}
.nt:before{content:"";flex:none;width:9px;height:9px;margin-top:7px;border-radius:50%;background:var(--c);box-shadow:0 0 10px var(--c)}
.cap{font-size:13px;font-weight:700;color:var(--mut)}
.cap em{margin-left:8px;padding:2px 9px;border-radius:99px;background:var(--rd);color:#fff;font-size:11px;font-style:normal}
.dgs{display:flex;justify-content:center;gap:5px;margin:14px 0 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.dg{flex:1;max-width:38px;height:50px;display:grid;place-items:center;border-radius:10px;border:1px solid rgba(0,212,255,.45);background:linear-gradient(180deg,rgba(0,212,255,.16),rgba(0,212,255,.03));color:#eaffff;font-size:clamp(17px,5.6vw,25px);font-weight:800;text-shadow:0 0 12px var(--cy);animation:pop .4s cubic-bezier(.2,1.5,.4,1) both}
.sp{flex:none;align-self:center;width:9px;height:3px;border-radius:3px;background:var(--rd);box-shadow:0 0 10px var(--rd)}
@keyframes pop{from{opacity:0;transform:scale(.5)}}
.raw{font-size:20px;font-weight:800;color:var(--cy);word-break:break-all}
.fo{font-size:12.5px;color:var(--dim)}
.bar{height:4px;margin:14px 0 8px;border-radius:4px;background:var(--ln);overflow:hidden}
.bar i{display:block;height:100%;transform-origin:left;background:linear-gradient(90deg,var(--cy),var(--rd));transition:transform .25s linear}
.mt{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--mut)}
.chip{height:34px;padding:0 15px;border-radius:99px;border:1px solid rgba(0,212,255,.45);background:rgba(0,212,255,.08);color:var(--cy);font:700 13px system-ui,sans-serif;cursor:pointer}
.expired .dgs{opacity:.3;filter:grayscale(1)}
.how{margin:14px 0 0;padding:0;list-style:none;counter-reset:h;text-align:left;font-size:13px;color:var(--mut)}
.how li{display:flex;gap:10px;margin-top:8px;counter-increment:h}
.how li:before{content:counter(h);flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--fl);border:1px solid var(--ln);color:var(--ink);font-size:11px;font-weight:800}
.how b{color:var(--ink)}
.tk{position:relative;width:58px;height:58px;margin:2px auto 12px;border-radius:50%;border:2px solid var(--gr);box-shadow:0 0 24px rgba(39,232,167,.5),inset 0 0 18px rgba(39,232,167,.2);animation:pop .5s cubic-bezier(.2,1.5,.4,1) both}
.tk:after{content:"";position:absolute;left:50%;top:46%;width:11px;height:22px;border:solid var(--gr);border-width:0 4px 4px 0;transform:translate(-50%,-58%) rotate(45deg)}
#vo h3{margin:0 0 4px;font-size:19px}
#vo p{margin:0;color:var(--mut);font-size:14px}
.sts{display:grid;gap:8px;text-align:left}
.st{display:flex;justify-content:space-between;align-items:center;padding:11px 14px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid var(--ln);font-size:14px;color:var(--mut)}
.st b{display:flex;align-items:center;gap:8px;color:var(--ink)}
.st b:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--dim)}
.st .y{color:var(--gr)}.st .y:before{background:var(--gr);box-shadow:0 0 10px var(--gr)}
.st .a{color:var(--am)}.st .a:before{background:var(--am);box-shadow:0 0 10px var(--am)}
.zone{margin-top:18px;padding-top:16px;border-top:1px solid var(--ln)}
.zone p{margin:0 0 10px;font-size:12.5px;color:var(--dim)}
#cf{margin-top:10px;padding:12px;border-radius:12px;border:1px solid rgba(255,45,99,.4);background:rgba(255,45,99,.06)}
#cf p{margin:0 0 8px;color:#ff9db4;font-size:13px}
@media(max-width:380px){.card{padding:22px 16px}}
@media(prefers-reduced-motion:reduce){*,:before,:after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
</style></head><body>
<div class=bg></div>
<main class=card>
<div class=logo><img src="https://cdn.jsdelivr.net/gh/mradminblue/dachxmdlite@main/assets/bot_image.jpg" alt="" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='/bot.jpg'}else{this.hidden=true;this.nextElementSibling.hidden=false}"><b hidden>V</b></div>
<h1>DACH XMD LITE</h1>
<p class=sub>Pair your WhatsApp number with the bot.</p>
<ol class=steps id=steps><li class=on data-n=1>Details</li><li data-n=2>Get code</li><li data-n=3>Link</li><li data-n=4>Live</li></ol>
<div class=f><label for=n>WhatsApp number</label><div class=w id=wn><input id=n inputmode=numeric enterkeyhint=go autocomplete=off placeholder="254110442027"></div><p class=h>Start with the country code. No + or spaces.</p></div>
<div class=f><label for=s>Session Key <small>protects Relink and Logout</small></label><div class=w id=ws><input id=s type=password autocomplete=off autocapitalize=off spellcheck=false placeholder="Create or enter your key"><button type=button class=eye data-f=s>Show</button></div><p class=h>Create one when you first pair and remember it. You need it to relink or log out.</p></div>
<details id=adm><summary><span>Admin access <em id=md hidden>Master</em></span></summary><div class=w id=wk><input id=k type=password autocomplete=off autocapitalize=off spellcheck=false placeholder="Master key"><button type=button class=eye data-f=k>Show</button></div></details>
<button class="b pri" id=bp data-m=pair>Get pairing code</button>
<div class=row><button class="b sec" data-m=status>Check status</button><button class="b sec" data-m=relink>Relink</button></div>
<section id=res hidden aria-live=polite>
<div id=vl hidden><div class=dots><i></i><i></i><i></i></div><p id=lt>Working...</p></div>
<div id=vc hidden><div class=cap>Pairing code<em id=mc hidden>Master</em></div><div class=dgs id=dgs></div><div class=fo id=fo></div><div class=bar><i id=bar></i></div><div class=mt><span id=left></span><button type=button class=chip id=cp>Copy code</button></div><p class=h id=ex hidden>Code expired. Tap Relink or Get pairing code for a new one.</p><ol class=how><li><span>Open WhatsApp and go to <b>Linked devices</b></span></li><li><span>Tap <b>Link a device</b></span></li><li><span>Choose <b>Link with phone number</b></span></li><li><span>Enter the code above</span></li></ol></div>
<div id=vo hidden><div class=tk></div><h3>Connected</h3><p id=ot></p></div>
<div id=vs hidden><div class=sts id=sts></div><p class=h id=tip hidden></p></div>
<div id=vn class=nt hidden><span id=nt></span></div>
</section>
<div class=zone><p>Logout permanently deletes your session, settings and Session Key.</p><button class="b dng" id=bd data-m=logout>Logout, delete everything</button>
<div id=cf hidden><p>Type your number to delete everything.</p><div class=w><input id=cn inputmode=numeric autocomplete=off placeholder="2567XXXXXXXX"></div><div class=row><button type=button class="b sec" id=cx>Cancel</button><button type=button class="b dng" id=cy disabled>Delete everything</button></div></div></div>
</main>
<script>
(()=>{
let poll,tick,slow,seq=0,busy=false,code='';
const $=i=>document.getElementById(i),num=$('n'),sk=$('s'),mk=$('k'),res=$('res'),V=['vl','vc','vo','vs','vn'];
const clean=v=>String(v).replace(/[^0-9]/g,''),valid=n=>/^[0-9]{7,15}$/.test(n);
const lock=on=>{busy=on;document.querySelectorAll('[data-m]').forEach(b=>b.disabled=on)};
const step=n=>[].forEach.call($('steps').children,(li,i)=>{li.className=i+1<n?'done':i+1===n?'on':''});
function view(v,t){res.hidden=!v;res.dataset.t=t||'';V.forEach(x=>$(x).hidden=x!==v);if(v)res.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'nearest'})}
const note=(t,s)=>{$('nt').textContent=s;view('vn',t)};
function bad(id){const w=$(id),i=w.querySelector('input');w.classList.remove('bad');void w.offsetWidth;w.classList.add('bad');i.focus()}
function digits(s){
 const b=$('dgs');b.textContent='';
 if(s.length>14){const r=document.createElement('div');r.className='raw';r.textContent=s;b.appendChild(r);return}
 const g=s.length===8&&s.indexOf('-')<0;
 [].forEach.call(s,(c,i)=>{
  if(g&&i===4){const p=document.createElement('i');p.className='sp';b.appendChild(p)}
  const e=document.createElement(c==='-'?'i':'span');
  if(c==='-')e.className='sp';else{e.className='dg';e.textContent=c;e.style.animationDelay=i*45+'ms'}
  b.appendChild(e)})}
function count(ms){
 clearInterval(tick);const end=Date.now()+ms,vc=$('vc'),l=$('left'),bar=$('bar');
 vc.classList.remove('expired');$('ex').hidden=true;
 const f=()=>{const r=Math.max(0,end-Date.now()),s=Math.ceil(r/1000);
  l.textContent=r?'Expires in '+Math.floor(s/60)+':'+('0'+s%60).slice(-2):'Code expired';
  bar.style.transform='scaleX('+r/ms+')';
  if(!r){clearInterval(tick);vc.classList.add('expired');$('ex').hidden=false}};
 f();tick=setInterval(f,250)}
function parse(m){
 const r=String(m||'').split(String.fromCharCode(10)).map(l=>l.trim()).filter(Boolean).map(l=>[l.indexOf(':'),l]);
 return r.length>1&&r.every(x=>x[0]>0&&x[0]<21)?r.map(x=>[x[1].slice(0,x[0]).trim(),x[1].slice(x[0]+1).trim()]):null}
function stats(rows){
 const b=$('sts'),tip=$('tip');b.textContent='';let t='';
 rows.forEach(([k,v])=>{
  const l=v.toLowerCase();let c='',s=v;
  if(l==='true'){s='Yes';c=/pending/i.test(k)?'a':'y'}
  else if(l==='false')s='No';
  else if(l==='set'){s='Set';c='y'}
  else if(l.indexOf('not set')===0){s='Not set';c='a';t='Anyone can relink or log out this number. Relink with a Session Key to protect it.'}
  const row=document.createElement('div'),a=document.createElement('span'),x=document.createElement('b');
  row.className='st';a.textContent=k;x.className=c;x.textContent=s;row.append(a,x);b.appendChild(row)});
 tip.textContent=t;tip.hidden=!t;view('vs')}
function watch(n,my){
 poll=setInterval(async()=>{
  try{
   const s=await(await fetch('/status?number='+n)).json();
   if(my!==seq||!s.connected)return;
   clearInterval(poll);clearInterval(tick);step(5);
   $('ot').textContent=s.hasSessionKey===false?'Connected. Bot is live. No Session Key set, so anyone can relink or log out this number.':'Connected. Bot is live. Session Key now active.';
   view('vo','ok')
  }catch(e){}
 },4000)}
async function run(mode,n,btn){
 const my=++seq,pr=mode==='pair'||mode==='relink';
 clearInterval(poll);clearInterval(tick);clearTimeout(slow);
 lock(true);btn.classList.add('ld');$('lt').textContent='Working...';view('vl');
 slow=setTimeout(()=>{$('lt').textContent='Still working, this can take a moment...'},7000);
 if(pr)step(2);
 try{
  const r=await fetch('/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mode,number:n,sessionKey:sk.value,masterKey:mk.value})});
  let d={};try{d=await r.json()}catch(e){}
  if(!r.ok){const e=new Error(d.error||'Request failed ('+r.status+')');e.status=r.status;throw e}
  if(d.code){
   code=String(d.code);digits(code);$('fo').textContent='for +'+n;$('mc').hidden=!d.master;$('cp').textContent='Copy code';
   step(3);view('vc');count(180000);watch(n,my)
  }else if(mode==='status'){
   const rows=parse(d.message);rows?stats(rows):note('info',d.message||JSON.stringify(d,null,2))
  }else{if(mode==='logout')step(1);note('ok',d.message||JSON.stringify(d,null,2))}
 }catch(e){
  if(pr)step(1);
  const s=e.status,m=s||e.name!=='TypeError'?e.message:'Cannot reach the server. Check your connection and try again.';
  note(s===409||s===429||s===503?'warn':'err',m);
  if(s===403){if(/master/i.test(m)){$('adm').open=true;bad('wk')}else bad('ws')}
  if(s===400)bad('wn')
 }finally{clearTimeout(slow);lock(false);btn.classList.remove('ld')}}
function act(mode,btn){
 if(busy)return;
 const n=clean(num.value);
 if(!valid(n)){note('err','Enter your full number with country code, 7 to 15 digits. Example: 2567XXXXXXXX');bad('wn');return}
 if(mode==='logout'){$('cf').hidden=false;$('cn').value='';$('cy').disabled=true;$('cn').focus();return}
 run(mode,n,btn)}
document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>act(b.dataset.m,b));
[num,sk,mk].forEach(i=>i.addEventListener('keydown',e=>{if(e.key==='Enter')act('pair',$('bp'))}));
document.querySelectorAll('.w input').forEach(i=>i.addEventListener('input',()=>i.parentNode.classList.remove('bad')));
document.querySelectorAll('.eye').forEach(b=>b.onclick=()=>{const i=$(b.dataset.f),h=i.type==='password';i.type=h?'text':'password';b.textContent=h?'Hide':'Show'});
mk.addEventListener('input',()=>{$('md').hidden=!mk.value});
num.addEventListener('input',()=>{
 const p=num.selectionStart,c=clean(num.value);
 if(c!==num.value){const k=clean(num.value.slice(0,p)).length;num.value=c;try{num.setSelectionRange(k,k)}catch(e){}}
 $('wn').classList.toggle('ok',valid(c))});
$('cp').onclick=async()=>{
 let ok=false;
 try{await navigator.clipboard.writeText(code);ok=true}catch(e){
  const t=document.createElement('textarea');t.value=code;t.style.cssText='position:fixed;opacity:0';document.body.appendChild(t);t.select();
  try{ok=document.execCommand('copy')}catch(e){}t.remove()}
 const c=$('cp');c.textContent=ok?'Copied':'Copy failed';setTimeout(()=>{c.textContent='Copy code'},1600)};
const cn=$('cn'),cy=$('cy');
cn.addEventListener('input',()=>{cn.value=clean(cn.value);cy.disabled=cn.value!==clean(num.value)});
cn.addEventListener('keydown',e=>{if(e.key==='Enter')cy.click()});
$('cx').onclick=()=>{$('cf').hidden=true};
cy.onclick=()=>{if(busy||cn.value!==clean(num.value))return;$('cf').hidden=true;run('logout',cn.value,$('bd'))};
step(1);
})();
</script></body></html>`;
function send(res,c,b,t='application/json'){res.writeHead(c,{'content-type':t});res.end(t==='application/json'?JSON.stringify(b):b)}
function start(){
 http.createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(req.method==='GET'&&url.pathname==='/')return send(res,200,PAGE,'text/html');
  if(req.method==='GET'&&url.pathname==='/bot.jpg'){
    const f=path.join(__dirname,'..','assets','bot_image.jpg');
    if(fs.existsSync(f)){res.writeHead(200,{'content-type':'image/jpeg'});return fs.createReadStream(f).pipe(res)}
    return send(res,404,{error:'no image'});
  }
  if(req.method==='GET'&&url.pathname==='/health')return send(res,200,{ok:true,tenants:landlord.list().length,master:landlord.masterStatus(),max:MAX,ramMB:Math.round(process.memoryUsage().rss/1048576)});
  if(req.method==='GET'&&url.pathname==='/status'){
    const n=(url.searchParams.get('number')||'').replace(/\D/g,'');promote(n);
    const e=landlord.list().find(t=>t.number===n),m=getMeta(n);
    return send(res,200,{running:!!e,connected:!!e?.connected,pending:!!e&&!e.connected,hasSessionKey:!!m?.hash});
  }
  if(req.method==='POST'&&url.pathname==='/action'){
    if(limited(req.socket.remoteAddress))return send(res,429,{error:'Too many attempts, wait 10 minutes'});
    let body='';req.on('data',c=>{body+=c;if(body.length>2000)req.destroy()});
    req.on('end',async()=>{
     try{
      const p=JSON.parse(body),n=String(p.number||'').replace(/\D/g,''),mode=p.mode;
      const sKey=String(p.sessionKey||''),mKey=String(p.masterKey||'');
      if(!/^\d{7,15}$/.test(n))return send(res,400,{error:'Invalid number, include country code'});
      let master=false;
      if(mKey){const exp=process.env.MASTER_SECRET||'';master=!!exp&&mKey.length===exp.length&&crypto.timingSafeEqual(Buffer.from(mKey),Buffer.from(exp));
        if(!master)return send(res,403,{error:'Invalid master key'});}
      promote(n);
      const e=landlord.list().find(t=>t.number===n),m=getMeta(n);
      if(mode==='status'){
        if(m?.hash&&!keyOk(n,sKey,master))return send(res,200,{message:'Session Key set. Enter it for full status. Connected: '+!!e?.connected});
        return send(res,200,{message:'Connected: '+!!e?.connected+'\nPending: '+(!!e&&!e.connected)+'\nSession Key: '+(m?.hash?'set':'NOT set, anyone can relink/logout')});
      }
      if(master&&mode==='pair')return send(res,200,{code:await landlord.pairMaster(n),master:true});
      if(!keyOk(n,sKey,master))return send(res,403,{error:'Wrong Session Key'});
      if(mode==='logout'){landlord.stop(n,{wipe:true});fs.rmSync(metaPath(n),{force:true});
        return send(res,200,{message:'Deleted everything. Session, settings and Session Key wiped.'});}
      if(mode==='pair'&&e?.connected)return send(res,409,{error:'Already connected. Use Relink if needed.'});
      if(mode==='pair'||mode==='relink'){
        if(!e&&landlord.list().length>=MAX)return send(res,503,{error:'Server full, try again later'});
        wipeSession(n);resetRisky(n);
        if(sKey&&!m?.hash){const salt=crypto.randomBytes(8).toString('hex');
          setMeta(n,{pendingSalt:salt,pendingHash:hash(sKey,salt),createdAt:Date.now()});}
        return send(res,200,{code:await landlord.pair(n)});
      }
      send(res,400,{error:'unknown action'});
     }catch(e){send(res,500,{error:e.message})}
    });return;
  }
  send(res,404,{error:'not found'});
 }).listen(Number(process.env.SERVER_PORT||process.env.PORT||3000),()=>console.log('[pair] listening'));
}
module.exports={start};