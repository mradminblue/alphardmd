'use strict';
const fs = require('fs');
const path = require('path');

async function clearsessionCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    try {
        const sessionDir = path.join(__dirname, '../session');
        if (!fs.existsSync(sessionDir))
            return { type: 'ERR', code: 'NOT_FOUND', data: { query: 'session directory' } };
        await meta.send({ type: 'TXT', code: 'SEARCHING', data: { query: 'session files' } });
        const files = fs.readdirSync(sessionDir);
        const appState = files.filter(f => f.startsWith('app-state-sync-')).length;
        const preKeys = files.filter(f => f.startsWith('pre-key-')).length;
        let cleared = 0;
        const errors = [];
        for (const file of files) {
            if (file === 'creds.json') continue;
            try { fs.unlinkSync(path.join(sessionDir, file)); cleared++; }
            catch (e) { errors.push(`${file}: ${e.message}`); }
        }
        return { type: 'TXT', code: 'CLEARSESSION_DONE', data: {
            cleared, appState, preKeys,
            errorCount: errors.length || '',
            errors: errors.join('\n')
        }};
    } catch (e) {
        console.error('[clearsession] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message } };
    }
}
clearsessionCommand.manifest = { name: 'clearsession', category:'owner', aliases: [], inputs: '', description: 'Clear session files except creds' };
module.exports = clearsessionCommand;
module.exports.clearsessionCommand = clearsessionCommand;
module.exports.clearSessionCommand = clearsessionCommand;
module.exports.default = clearsessionCommand;
