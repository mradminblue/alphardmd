// commands/antitag.js
const { registerEnforcer } = require('../lib/enforcer');

// Tunable: how many mentions = mass tag?
const MASS_TAG_THRESHOLD = 5;

function getMentionedJids(message) {
    const msg = message?.message || {};
    const contexts = [
        msg.extendedTextMessage?.contextInfo,
        msg.imageMessage?.contextInfo,
        msg.videoMessage?.contextInfo,
        msg.documentMessage?.contextInfo,
        msg.stickerMessage?.contextInfo,
        msg.buttonsResponseMessage?.contextInfo,
        msg.listResponseMessage?.contextInfo,
    ].filter(Boolean);

    let mentioned = [];
    for (const c of contexts) {
        if (Array.isArray(c.mentionedJid)) mentioned = mentioned.concat(c.mentionedJid);
    }
    if (Array.isArray(msg.extendedTextMessage?.mentionedJid)) mentioned = mentioned.concat(msg.extendedTextMessage.mentionedJid);
    if (Array.isArray(msg.mentionedJid)) mentioned = mentioned.concat(msg.mentionedJid);
    return [...new Set(mentioned)];
}

function detectAntitag(message, text) {
    const raw = String(text || '');
    const mentioned = getMentionedJids(message);

    if (!mentioned.length) return { hit: false };

    // 1. Mass tag: >= 5 mentions
    if (mentioned.length >= MASS_TAG_THRESHOLD) {
        return { hit: true, reason: 'mass tagging' };
    }

    // 2. Hidetag: has mentions but text has NO @ visible
    if (mentioned.length >= 2 && !raw.includes('@')) {
        return { hit: true, reason: 'hidetag' };
    }

    // 3. Explicit @all / @everyone / @here
    if (/@all\b|@everyone\b|@here\b/i.test(raw)) {
        return { hit: true, reason: 'tagging everyone' };
    }

    return { hit: false };
}

const antitagDef = {
    name: 'antitag',
    label: 'tags',
    detect: detectAntitag,
    manifest: {
        name: 'antitag',
        aliases: [],
        inputs: 'C(delete,warn,kick,remove,off)?',
        description: 'Enforce no mass-tag / hidetag in this group',
        captions: {}
    }
};

try { registerEnforcer(antitagDef); } catch (_) {}

module.exports = antitagDef;
module.exports.antitagDef = antitagDef;
module.exports.detectAntitag = detectAntitag;