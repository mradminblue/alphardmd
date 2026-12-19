'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { renderCaption } = require('../lib/output');
const settings = require('../settings');
const READ_MORE = '\u200e'.repeat(4000);
const { getStrings } = require('../lib/strings');
const ORDER = ['general','admin','owner','sticker','games','fun','ai','textmaker','downloader','misc','pies','github'];
const INDEX_FILE = path.join(__dirname, '../lib/menu-index.json');
const IMAGE_FILE = path.join(__dirname, '../assets/bot_image.jpg');
let cache = null;
let imageCache = null;

function fingerprint(files) {
    const h = crypto.createHash('sha1');
    for (const f of files) {
        const st = fs.statSync(path.join(__dirname, f));
        h.update(f + ':' + st.size + ':' + Math.floor(st.mtimeMs) + ';');
    }
    try {
        const st = fs.statSync(path.join(__dirname, '../lib/enforcer.js'));
        h.update('enforcer:' + st.size + ':' + Math.floor(st.mtimeMs));
    } catch (_) {}
    return h.digest('hex');
}

function collect() {
    if (cache) return cache;
    const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.js')).sort();
    const fp = fingerprint(files);
    try {
        const idx = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8'));
        if (idx.fp === fp && idx.entries) {
            cache = new Map(idx.entries);
            return cache;
        }
    } catch (_) {}
    const byName = new Map();
    for (const f of files) {
        try {
            const mod = require('./' + f);
            const fn = typeof mod === 'function' ? mod
                : (mod.default || Object.values(mod).find(v => typeof v === 'function' && v.manifest));
            const mf = fn && fn.manifest;
            if (mf && mf.name && !mf.hidden) byName.set(mf.name, mf.category || 'general');
        } catch (_) {}
    }
    try {
        const { listEnforcers, getEnforcer } = require('../lib/enforcer');
        for (const name of listEnforcers()) {
            const mf = getEnforcer(name).manifest;
            if (mf) byName.set(name, mf.category || 'admin');
        }
    } catch (_) {}
    cache = byName;
    try { fs.writeFileSync(INDEX_FILE, JSON.stringify({ fp, entries: [...byName] })); } catch (_) {}
    return cache;
}

function build(prefix, filter, CAPTIONS, locale) {
    const byName = collect();
    const pack = global.packs && global.packs.get(locale);
    const localNames = (pack && pack.names) || {};
    const cats = {};
    for (const [name, cat] of byName) (cats[cat] = cats[cat] || []).push(name);
    const keys = [...ORDER.filter(k => cats[k]), ...Object.keys(cats).filter(k => !ORDER.includes(k))];
    if (filter && !cats[filter]) return null;
    const shown = filter ? [filter] : keys;
    const body = shown.map(k => renderCaption(CAPTIONS.MENU_CATEGORY, {
        title: CAPTIONS['CAT_' + k.toUpperCase()] || k,
        commands: cats[k].map(cmd => localNames[cmd] || cmd).sort().map(cmd =>
            renderCaption(CAPTIONS.MENU_CMD, { prefix, cmd }, { messages: CAPTIONS }).text).join('\n')
    }, { messages: CAPTIONS }).text).join('\n\n');
    return { body, count: byName.size, available: keys.join(', ') };
}

async function menuCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const CAPTIONS = getStrings(meta && meta.locale).MESSAGES;
    const prefix = typeof global.getPrefix === 'function' ? global.getPrefix() : '.';
    const filter = ((args && args.open) || '').trim().toLowerCase();
    const r = build(prefix, filter, CAPTIONS, meta && meta.locale);
    if (!r) return { type:'ERR', code:'MENU_NO_CATEGORY', quoted:true,
                      data:{ filter, available: build(prefix, undefined, CAPTIONS, meta && meta.locale).available } };
    if (filter) return { type:'TXT', quoted:true, text: r.body };
    const header = renderCaption(CAPTIONS.MENU_HEADER,
        { botName: settings.botName, prefix, version: settings.version, count: r.count }, { messages: CAPTIONS }).text;
    const text = header + '\n' + READ_MORE + '\n\n' + r.body + '\n\n' + CAPTIONS.MENU_FOOTER;
    try {
        if (!imageCache) imageCache = fs.readFileSync(IMAGE_FILE);
        return { type:'IMG', buffer:imageCache, quoted:true, captionLimit:0, text };
    } catch (_) {
        return { type:'TXT', quoted:true, text };
    }
}
menuCommand.manifest = { name:'menu', aliases:[], inputs:'O?', category:'general', description:'Show command menu', captions:{} };
module.exports = menuCommand;
module.exports.menuCommand = menuCommand;
module.exports.default = menuCommand;
