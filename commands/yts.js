'use strict';
const yts = require('yt-search');
const { getStrings, chatLocale } = require('../lib/strings');
const msgs = chatId => getStrings(chatLocale(chatId)).MESSAGES;

function formatViews(views) {
    if (!views) return '-';
    if (views >= 1000000) return (views / 1000000).toFixed(1) + 'M';
    if (views >= 1000) return (views / 1000).toFixed(1) + 'K';
    return String(views);
}

async function ytsCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const query = (args && args.free || '').trim();
    try {
        const { videos } = await yts(query);
        if (!videos || !videos.length) return { type:'ERR', code:'NOT_FOUND', quoted:true, data:{ query } };
        const berries = [...(msgs(chatId).YTS_BERRIES || '')];
        const top = videos.slice(0, 5);
        const data = { query, list: top.map((v, i) => ({
            berry: berries.length ? berries[i % berries.length] : '',
            n: i + 1, title: v.title || '-', channel: (v.author && v.author.name) || '-',
            duration: v.timestamp || '-', views: formatViews(v.views), url: v.url || '-',
        })) };
        if (top[0] && top[0].thumbnail)
            return { type:'IMG', url:top[0].thumbnail, quoted:true, code:'YTS_RESULTS', data };
        return { type:'TXT', quoted:true, code:'YTS_RESULTS', data };
    } catch (err) {
        console.error('[yts] failed:', err && err.message || err);
        return { type:'ERR', code:'ERROR_IN_COMMAND', quoted:true,
            data:{ command:'yts', error:(err && err.message) || 'search failed' } };
    }
}
ytsCommand.manifest = { name:'yts', category:'general', aliases:['ytsearch'], inputs:'F', description:'Search YouTube' };
module.exports = ytsCommand;
module.exports.default = ytsCommand;
