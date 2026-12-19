'use strict';
const fs = require('fs');
const path = require('path');
const LOCALES = path.join(__dirname, 'locales');

const CRITICAL = ['setlanguage','setgloballanguage','setprefix','mode','settings','mute','unmute',
  'ban','unban','antilink','antibadword','welcome','goodbye','antidelete','autoreact',
  'autotyping','autorecording','autoread','anticall','pmblocker','chatbot','dachxmdlite'];

const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function placeholders(s){ return [...String(s).matchAll(/\{(\w+)\}/g)].map(m=>m[1]).filter((v,i,a)=>a.indexOf(v)===i).sort().join(','); }
function checkStrings(en, pack, at, errs){
  for (const k of Object.keys(en)){
    const a = en[k], b = pack && pack[k], here = at ? at+'.'+k : k;
    if (b === undefined){ errs.push('strings missing '+here); continue; }
    if (Array.isArray(a)){ if (!Array.isArray(b) || b.some(x=>typeof x!=='string')) errs.push('strings type '+here); }
    else if (a && typeof a === 'object') checkStrings(a, b, here, errs);
    else if (typeof a === 'string'){
      if (typeof b !== 'string') errs.push('strings type '+here);
      else if (placeholders(a) !== placeholders(b)) errs.push('placeholders '+here);
    }
  }
  for (const k of Object.keys(pack || {})) if (!(k in en)) errs.push('strings extra '+(at?at+'.':'')+k);
}

function loadPacks(canonical){
  const packs = new Map();
  const enStrings = require('./locales/en/strings');
  for (const code of fs.readdirSync(LOCALES)){
    const dir = path.join(LOCALES, code);
    if (!fs.statSync(dir).isDirectory()) continue;
    const errs = [];
    let pack, strings;
    try { pack = require(path.join(dir, 'pack')); } catch(e){ errs.push('pack.js: '+e.message); }
    try { strings = require(path.join(dir, 'strings')); } catch(e){ errs.push('strings.js: '+e.message); }
    if (pack){
      if (pack.code !== code) errs.push('code mismatch');
      if (!pack.name || typeof pack.name !== 'string') errs.push('name missing');
      const names = pack.names || {}, aliases = pack.aliases || require('./aliases').loadAliases(code);
      const lookup = new Map();
      const claim = (token, canon, kind, soft) => {
        const fail = msg => soft ? console.warn('[packs] '+code+' skipped '+msg) : errs.push(msg);
        if (!canonical.has(canon)){ fail(kind+' to nowhere: '+token+' -> '+canon); return; }
        const t = fold(token);
        if (!t || /\s/.test(t)) fail(kind+' bad token: '+token);
        else if (lookup.has(t) && lookup.get(t) !== canon) fail('duplicate token: '+t);
        else lookup.set(t, canon);
      };
      if (pack.identityNames) for (const c of canonical) claim(c, c, 'name');
      for (const [canon, local] of Object.entries(names)) claim(local, canon, 'name');
      for (const [local, canon] of Object.entries(aliases)) claim(local, canon, 'alias', true);
      for (const c of CRITICAL) if (canonical.has(c) && ![...lookup.values()].includes(c))
        errs.push('critical unnamed: '+c);
      pack.lookup = lookup;
    }
    if (strings && code !== 'en') checkStrings(enStrings, strings, '', errs);
    if (errs.length){ console.error('[packs] DROPPED '+code+':\n  '+errs.slice(0,20).join('\n  ')+(errs.length>20?'\n  ...'+(errs.length-20)+' more':'')); continue; }
    packs.set(code, pack);
    console.log('[packs] loaded '+code+' ('+pack.name+'), '+pack.lookup.size+' tokens');
  }
  return packs;
}
module.exports = { loadPacks, fold, CRITICAL };
