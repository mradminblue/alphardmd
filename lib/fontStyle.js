'use strict';
// Font hijack: wraps sock.sendMessage, restyles outgoing text per-tenant.
// Config: data/font.json { style: 'smallcaps' }  ('default'/'off' = untouched)
const fonts = require('./fonts.json');
const configManager = require('./configManager');
const tenant = require('./tenant');

const STYLES = Object.keys(fonts);
const JOIN_SPACE = new Set(['morse', 'binary']);
const NO_FLAG_PAIR = new Set(['regional', 'emoticon']);

// Segments never restyled: code blocks, inline code, URLs, @mentions, .commands
const PROTECT = /(```[\s\S]*?```|`[^`\n]+`|https?:\/\/\S+|www\.\S+|@\d{5,}|(?<=\s|^)[.!/#][a-zA-Z][\w-]*)/g;

function mapChars(text, style) {
    const map = fonts[style];
    if (!map) return text;
    const sep = JOIN_SPACE.has(style) ? ' ' : (NO_FLAG_PAIR.has(style) ? '\u200b' : '');
    return [...text].map(ch => map[ch] ?? ch).join(sep);
}

function applyFont(text, style) {
    if (typeof text !== 'string' || !text || !style || style === 'default' || style === 'off') return text;
    if (!fonts[style]) return text;
    return text.split(PROTECT).map((part, i) => (i % 2 ? part : mapChars(part, style))).join('');
}

function currentStyle(ctx) {
    const read = () => configManager.getJson('data/font.json', { style: 'default' }).style || 'default';
    try { return ctx ? tenant.run(ctx, read) : read(); } catch { return 'default'; }
}

const TEXT_KEYS = new Set(['text', 'caption', 'title', 'subtitle', 'description', 'displayText', 'footer', 'body', 'buttonText', 'name']);
function walk(node, style, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 6 || Buffer.isBuffer(node) || node instanceof Uint8Array) return node;
    if (Array.isArray(node)) { node.forEach(n => walk(n, style, depth + 1)); return node; }
    for (const [k, v] of Object.entries(node)) {
        if (typeof v === 'string' && TEXT_KEYS.has(k)) node[k] = applyFont(v, style);
        else if (v && typeof v === 'object') walk(v, style, depth + 1);
    }
    return node;
}

function hijack(sock, ctx) {
    if (!sock || sock.__fontHijacked) return sock;
    const orig = sock.sendMessage.bind(sock);
    sock.sendMessage = async (jid, content, options) => {
        try {
            const style = currentStyle(ctx);
            if (style !== 'default' && style !== 'off' && content && typeof content === 'object'
                && !content.react && !content.delete && !content.poll) {
                content = walk({ ...content }, style);
            }
        } catch (e) { console.error('[font] hijack failed, sending raw:', e.message); }
        return orig(jid, content, options);
    };
    sock.__fontHijacked = true;
    return sock;
}

module.exports = { hijack, applyFont, STYLES };
