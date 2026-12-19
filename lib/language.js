// lib/language.js - per-chat locale + scoped token resolution
const configManager = require('./configManager');
const { fold } = require('./packs');

const warned = new Set();
function packs() { return global.packs || new Map(); }
function available() { return [...packs().values()].map(p => ({ code: p.code, name: p.name, flag: p.flag || '🌐' })); }

function globalLocale() {
    let code = configManager.get('globallanguage');
    if (!code) { try { code = require('../settings.js').locale; } catch (_) {} }
    if (!code || code === 'en' || packs().size === 0) return 'en';
    if (packs().has(code)) return code;
    if (code && !warned.has('g:' + code)) { warned.add('g:' + code); console.error(`[language] global locale "${code}" has no valid pack, using en`); }
    return 'en';
}
function chatMap() { return configManager.getJson('data/grouplanguage.json', {}); }
function effectiveLocale(chatId) {
    const code = chatMap()[chatId];
    if (!code) return globalLocale();
    if (packs().has(code)) return code;
    if (!warned.has(chatId + code)) { warned.add(chatId + code); console.error(`[language] chat ${chatId} locale "${code}" has no valid pack, using global`); }
    return globalLocale();
}
function resolveToken(chatId, token) {
    if (!token) return null;
    const pack = packs().get(effectiveLocale(chatId));
    if (!pack) return null;
    return pack.lookup.get(fold(token)) || null;
}
function setChatLocale(chatId, code) {
    if (!packs().has(code)) return false;
    const m = chatMap(); m[chatId] = code;
    configManager.setJson('data/grouplanguage.json', m);
    return true;
}
function setGlobalLocale(code) {
    if (!packs().has(code)) return false;
    configManager.set('globallanguage', code);
    return true;
}
function findCommand(query) {
    const q = fold(query || '');
    if (!q) return null;
    const canons = new Set();
    for (const p of packs().values()) {
        if (p.names && p.names[q] !== undefined) canons.add(q);
        const hit = p.lookup.get(q);
        if (hit) canons.add(hit);
    }
    if (!canons.size) return null;
    return [...canons].map(canon => ({
        canon,
        rows: [...packs().values()].map(p => ({
            code: p.code, name: p.name, flag: p.flag || '🌐',
            local: (p.names && p.names[canon]) || (p.identityNames ? canon : null),
        })).filter(r => r.local),
    }));
}
module.exports = { findCommand, available, globalLocale, effectiveLocale, resolveToken, setChatLocale, setGlobalLocale };
