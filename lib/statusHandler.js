'use strict';
const configManager = require('./configManager');

function readConfig() {
    const cfg = configManager.getJson('data/autoStatus.json', { enabled: false, reactOn: false });
    return { enabled: !!cfg.enabled, reactOn: !!cfg.enabled && !!cfg.reactOn };
}
function writeConfig(cfg) {
    if (!cfg.enabled) cfg.reactOn = false;
    configManager.setJson('data/autoStatus.json', cfg);
    return cfg;
}
async function reactToStatus(sock, key) {
    await sock.relayMessage('status@broadcast', {
        reactionMessage: {
            key: { remoteJid: 'status@broadcast', id: key.id, participant: key.participant || key.remoteJid, fromMe: false },
            text: '💚'
        }
    }, { messageId: key.id, statusJidList: [key.remoteJid, key.participant || key.remoteJid] });
}
async function handleStatusUpdate(sock, status) {
    try {
        const cfg = readConfig();
        if (!cfg.enabled) return;
        await new Promise(r => setTimeout(r, 1000));
        const key = status.messages?.[0]?.key || status.key || status.reaction?.key || null;
        if (!key || key.remoteJid !== 'status@broadcast') return;
        if (cfg.reactOn) return await reactToStatus(sock, key);
        try { await sock.readMessages([key]); }
        catch (err) {
            if (!err.message?.includes('rate-overlimit')) throw err;
            await new Promise(r => setTimeout(r, 2000));
            await sock.readMessages([key]);
        }
    } catch (e) { console.error('Error in auto status:', e.message); }
}
function makeStatusCommand(name, kind, description) {
    async function command(sock, chatId, senderId, message, args, mentionedJids, meta) {
        const cfg = readConfig();
        const on = args.toggle;
        const txt = code => ({ type: 'TXT', code, data: { command: name, state: on ? 'on' : 'off' }, quoted: true });

        if (kind === 'view') {
            if (cfg.enabled === on) return txt('STATE_ALREADY');
            cfg.enabled = on;
            if (!on) cfg.reactOn = false;
        } else {
            if (cfg.reactOn === on) return txt('STATE_ALREADY');
            cfg.reactOn = on;
            if (on) cfg.enabled = true;
        }
        writeConfig(cfg);
        return txt('STATE_CHANGED');
    }
    command.manifest = { name, category:'owner', aliases: [], inputs: 'T', description };
    return command;
}
module.exports = { handleStatusUpdate, readConfig, makeStatusCommand };
