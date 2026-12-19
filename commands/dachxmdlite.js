'use strict';
const { findCommand, effectiveLocale } = require('../lib/language');

async function dachxmdliteCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const q = (args.shortText || '').trim().toLowerCase();
    if (!q) return { type: 'TXT', code: 'LIST', quoted: true,
        data: { command: 'dachxmdlite', count: 2,
                list: '.dachxmdlite kick\n.dachxmdlite setlanguage' } };
    const found = findCommand(q);
    if (!found) return { type: 'TXT', code: 'NOT_FOUND', data: { query: q }, quoted: true };
    const cur = effectiveLocale(chatId);
    const list = found.map(f =>
        `*${f.canon}*\n` + f.rows.map(r =>
            `${r.code === cur ? '✅' : r.flag} ${r.code}: .${r.local}`).join('\n')
    ).join('\n\n');
    return { type: 'TXT', code: 'LIST', quoted: true,
             data: { command: q, count: found.length, list } };
}
dachxmdliteCommand.manifest = { name:'dachxmdlite', aliases:[], inputs:'ST(30)?', category:'general', description:'Find a command in any language', captions:{} };
module.exports = dachxmdliteCommand;
module.exports.manifest = dachxmdliteCommand.manifest;
