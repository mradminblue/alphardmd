'use strict';
// Middleman: consumers import here, aliases live in locales/<code>/aliases.js
// Sealed like strings: a locale's aliases are used only if its pack
// validated at startup (global.packs). loadAliases is the unsealed
// loader path used by packs.js during validation itself.
const cache = {};
function loadAliases(code){
  code = String(code || 'en').toLowerCase();
  if (cache[code]) return cache[code];
  let aliases = {};
  try { aliases = require(`./locales/${code}/aliases`); } catch(_) {}
  cache[code] = aliases;
  return aliases;
}
function getAliases(locale){
  const code = String(locale || 'en').toLowerCase();
  if (code !== 'en' && (!global.packs || !global.packs.has(code))) return loadAliases('en');
  return loadAliases(code);
}
module.exports = { loadAliases, getAliases };
