'use strict';
const { available, globalLocale, setGlobalLocale } = require('../lib/language');

async function setgloballanguageCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const cur = globalLocale();
    const code = (args.shortText || '').toLowerCase();
    if (!code) {
        const list = available().map(p => `${p.code === cur ? '✅' : '▢'} ${p.code} — ${p.name}`).join('\n');
        return { type: 'TXT', code: 'LIST', data: { count: available().length, list }, quoted: true };
    }
    const pack = available().find(p => p.code === code);
    if (!pack) return { type: 'TXT', code: 'NOT_FOUND', data: { query: code }, quoted: true };
    if (code === cur) return { type: 'RPL', code: 'STATE_ALREADY', data: { state: `${code} — ${pack.name}` } };
    setGlobalLocale(code);
    if (meta) meta.locale = code;
    return { type: 'RPL', code: 'STATE_CHANGED', data: { state: `${code} — ${pack.name}` } };
}
setgloballanguageCommand.manifest = { name: 'setgloballanguage', category: 'owner', inputs: 'ST(5)?' };
module.exports = setgloballanguageCommand;
module.exports.manifest = setgloballanguageCommand.manifest;
