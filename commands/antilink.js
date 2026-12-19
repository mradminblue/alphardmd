// commands/antilink.js
const { registerEnforcer } = require('../lib/enforcer');

const WHITELIST = [
    'whatsapp.com/channel/0029Vb6RoNb0bIdgZPwcst2Y',
    'chat.whatsapp.com/L3Ffs0kD6xj3zRb2lExrC7',
];

const LINK_PATTERNS = [
    /https?:\/\/[^\s]+/i,
    /www\.[^\s]+\.[a-z]{2,}/i,
    /\bwa\.me\/[^\s]+/i,
    /\bt\.me\/[^\s]+/i,
    /\bchat\.whatsapp\.com\/[^\s]+/i,
    /\bwhatsapp\.com\/channel\/[^\s]+/i,
    /\byoutu\.be\/[^\s]+/i,
    /\byoutube\.com\/[^\s]+/i,
    /\btiktok\.com\/[^\s]+/i,
    /\binstagram\.com\/[^\s]+/i,
    /\b[^\s]+\.[a-z]{2,}\/[^\s]+/i,
];

function detectAntilink(message, text) {
    const raw = String(text || '');
    if (!raw) return { hit: false };

    let found = false;
    for (const pat of LINK_PATTERNS) {
        if (pat.test(raw)) { found = true; break; }
    }
    if (!found) return { hit: false };

    let cleaned = raw;
    for (const w of WHITELIST) cleaned = cleaned.split(w).join('');
    let stillHasLink = false;
    for (const pat of LINK_PATTERNS) {
        if (pat.test(cleaned)) { stillHasLink = true; break; }
    }
    if (!stillHasLink) return { hit: false };

    return { hit: true, reason: 'links' };
}

const antilinkDef = {
    name: 'antilink',
    label: 'links',
    whitelist: WHITELIST,
    detect: detectAntilink,
    manifest: {
        name: 'antilink',
        aliases: [],
        inputs: 'C(delete,warn,kick,remove,off)?',
        description: 'Enforce no-links in this group',
        captions:{}
    }
};

try { registerEnforcer(antilinkDef); } catch (_) {}

module.exports = antilinkDef;
module.exports.antilinkDef = antilinkDef;
module.exports.detectAntilink = detectAntilink;