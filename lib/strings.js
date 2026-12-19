'use strict';
// Middleman: consumers import here, packs live in locales/<code>/strings.js
// Sealed: a locale's strings are used only if its pack validated at startup
// (global.packs). No English merge underneath.
const en = require('./locales/en/strings');

const cache = { en };
function getStrings(locale){
  const code = String(locale || 'en').toLowerCase().split('-')[0];
  if (code === 'en') return en;
  if (cache[code]) return cache[code];
  if (!global.packs || !global.packs.has(code)) return en;
  let pack;
  try { pack = require(`./locales/${code}/strings`); }
  catch(_) { return en; }
  cache[code] = pack;
  return pack;
}
function globalLocale(){
  try { return require('./language').globalLocale(); } catch(_) { return 'en'; }
}
function fill(tpl, data){
  for(const [k,v] of Object.entries(data||{})) tpl = tpl.replaceAll('{'+k+'}', String(v));
  return tpl;
}
function tGlobal(key, data){
  return fill(getStrings(globalLocale()).MESSAGES[key] || key, data);
}
function tChat(chatId, key, data){
  let locale = 'en';
  try { locale = require('./language').effectiveLocale(chatId); } catch(_) {}
  return fill(getStrings(locale).MESSAGES[key] || key, data);
}
const BCP47 = { en:'en-US', es:'es-ES' };
const localeTag = locale => BCP47[locale] || locale || 'en-US';
function chatLocale(chatId){
  let locale = 'en';
  try { locale = require('./language').effectiveLocale(chatId); } catch(_) {}
  return localeTag(locale);
}
// Top-level packs delegate to the bot-global locale (per-command code
// returns still localize via meta.locale in output).
const delegate = key => new Proxy({}, {
  get: (_, prop) => getStrings(globalLocale())[key][prop],
  has: (_, prop) => prop in getStrings(globalLocale())[key],
  ownKeys: () => Reflect.ownKeys(getStrings(globalLocale())[key]),
  getOwnPropertyDescriptor: (_, prop) =>
    Reflect.getOwnPropertyDescriptor(getStrings(globalLocale())[key], prop),
});
module.exports = { REACTIONS: delegate('REACTIONS'), MESSAGES: delegate('MESSAGES'),
  USAGE: delegate('USAGE'), LEXICON: delegate('LEXICON'),
  getStrings, tGlobal, tChat, globalLocale, chatLocale, localeTag };
