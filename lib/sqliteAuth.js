'use strict';
const fs=require('fs'),path=require('path');
const {initAuthCreds,BufferJSON}=require('@whiskeysockets/baileys');
const TYPES=['app-state-sync-version','app-state-sync-key','sender-key-memory','lid-mapping-reverse','identity-key','sender-key','device-list','lid-mapping','pre-key','tctoken','session','message'];
const fixName=id=>String(id).replace(/\//g,'__').replace(/:/g,'-');
async function useSQLiteAuthState(dir){
let DatabaseSync;
try{({DatabaseSync}=require('node:sqlite'));}catch{return null;}
fs.mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(path.join(dir,'auth.db'));
db.exec('PRAGMA journal_mode=WAL;PRAGMA synchronous=NORMAL;PRAGMA busy_timeout=5000;PRAGMA journal_size_limit=4194304;');
db.exec('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT NOT NULL)');
const getS=db.prepare('SELECT v FROM kv WHERE k=?');
const setS=db.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v');
const delS=db.prepare('DELETE FROM kv WHERE k=?');
const K=(t,id)=>t+'\x00'+id;
const {n}=db.prepare('SELECT COUNT(*) AS n FROM kv').get();
if(n===0){
let imp=0,skip=0;
db.exec('BEGIN');
try{
for(const f of fs.readdirSync(dir)){
if(!f.endsWith('.json')||f==='creds.json'||f==='creds.json.bak')continue;
const base=f.slice(0,-5);
const type=TYPES.find(t=>base.startsWith(t+'-'));
if(!type){skip++;continue;}
try{
const raw=fs.readFileSync(path.join(dir,f),'utf8');
JSON.parse(raw,BufferJSON.reviver);
setS.run(K(type,base.slice(type.length+1)),raw);imp++;
}catch{skip++;}
}
db.exec('COMMIT');
}catch(e){db.exec('ROLLBACK');throw e;}
if(imp)console.log('[sqliteAuth] '+dir+': migrated '+imp+' keys, skipped '+skip);
}
const credsPath=path.join(dir,'creds.json');
let creds;
try{creds=JSON.parse(fs.readFileSync(credsPath,'utf8'),BufferJSON.reviver);}
catch{creds=initAuthCreds();}
const saveCreds=async()=>{
fs.writeFileSync(credsPath+'.tmp',JSON.stringify(creds,BufferJSON.replacer));
fs.renameSync(credsPath+'.tmp',credsPath);
};
if(!fs.existsSync(credsPath))await saveCreds();
const keys={
get:async(type,ids)=>{
const out={};
for(const id of ids){
const row=getS.get(K(type,id))||getS.get(K(type,fixName(id)));
if(row){try{out[id]=JSON.parse(row.v,BufferJSON.reviver);}catch{}}
}
return out;
},
set:async(data)=>{
db.exec('BEGIN');
try{
for(const type in data)for(const id in data[type]){
const val=data[type][id];
if(val){
setS.run(K(type,id),JSON.stringify(val,BufferJSON.replacer));
if(fixName(id)!==id)delS.run(K(type,fixName(id)));
}else{delS.run(K(type,id));delS.run(K(type,fixName(id)));}
}
db.exec('COMMIT');
}catch(e){db.exec('ROLLBACK');throw e;}
}
};
const pruneS=db.prepare("DELETE FROM kv WHERE k LIKE 'message'||char(0)||'%' AND json_extract(v,'$.timestampS')<?");
const maintain=()=>{try{pruneS.run(Math.floor(Date.now()/1000)-3*86400);db.exec('PRAGMA wal_checkpoint(TRUNCATE)');}catch{}};
maintain();
const timer=setInterval(maintain,10*60*1000);if(timer.unref)timer.unref();
return {state:{creds,keys},saveCreds};
}
module.exports={useSQLiteAuthState};
