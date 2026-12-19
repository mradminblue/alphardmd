'use strict';
const { available, effectiveLocale, setChatLocale } = require('../lib/language');

async function setlanguageCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const cur = effectiveLocale(chatId);
    const code = (args.shortText || '').toLowerCase();
    if (!code) {
        const list = available().map(p => `${p.code === cur ? '✅' : '▢'} ${p.flag} ${p.code} — ${p.name}`).join('\n');
        return { type: 'TXT', code: 'LANGUAGE_LIST', data: { count: available().length, list }, quoted: true };
    }
    const pack = available().find(p => p.code === code);
    if (!pack) return { type: 'TXT', code: 'NOT_FOUND', data: { query: code }, quoted: true };
    if (code === cur) return { type: 'RPL', code: 'LANGUAGE_ALREADY', data: { language: `${pack.flag} ${code} — ${pack.name}` } };
    setChatLocale(chatId, code);
    if (meta) meta.locale = code;
    return { type: 'RPL', code: 'LANGUAGE_CHANGED', data: { language: `${pack.flag} ${code} — ${pack.name}` } };
}
setlanguageCommand.manifest = { name: 'setlanguage', category: 'admin', inputs: 'ST(5)?' };
module.exports = setlanguageCommand;
module.exports.manifest = setlanguageCommand.manifest;
