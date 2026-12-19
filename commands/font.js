'use strict';
const configManager = require('../lib/configManager');
const { STYLES, applyFont } = require('../lib/fontStyle');

async function fontCommand(sock, chatId, senderId, message, args, mentioned, meta) {
    const want = String(args.free || '').trim().toLowerCase();
    const current = configManager.getJson('data/font.json', { style: 'default' }).style || 'default';
    if (!want) {
        const lines = STYLES.map(s => `• ${s} — ${applyFont('DachXmd', s)}`);
        return { type: 'TXT', code: 'FONT_LIST', quoted: true,
            data: { current, list: lines.join('\n') } };
    }
    const style = want === 'off' ? 'default' : want;
    if (!STYLES.includes(style)) {
        return { type: 'TXT', code: 'FONT_UNKNOWN', quoted: true,
            data: { font: want } };
    }
    if (style === current) return { type: 'TXT', code: 'STATE_ALREADY', data: { state: style }, quoted: true };
    configManager.setJson('data/font.json', { style });
    return { type: 'TXT', code: 'STATE_CHANGED', data: { state: style }, quoted: true };
}
fontCommand.manifest = { name: 'font', category: 'owner', inputs: 'F?', description: 'Set output font style for this bot' };
module.exports = fontCommand;
module.exports.fontCommand = fontCommand;
