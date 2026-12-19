'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getStrings } = require('./strings');
const msgs = (meta) => getStrings(meta && meta.locale).MESSAGES;

let exif = null;
try { exif = require('./exif'); } catch (_) {}

const TEMP_DIR = path.join(__dirname, '..', 'temp');
const JID_RE = /@(s\.whatsapp\.net|lid)$/;
const CODE_KEY_RE = /^[A-Z][A-Z0-9_]*$/;

function ensureTempDir() {
    if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
}

function markError(res) {
    if (res && typeof res === 'object') {
        try { Object.defineProperty(res, '_isError', { value: true, enumerable: false }); } catch (_) {}
        return res;
    }
    return { _isError: true };
}

function enrichData(data, manifest, meta) {
    const out = { ...(data || {}) };
    if (out.command === undefined || out.command === null || out.command === '') {
        const fallbackCmd = (meta && meta.alias) || (manifest && manifest.name) || '';
        if (fallbackCmd) out.command = fallbackCmd;
    }
    if (out.botName === undefined || out.botName === null || out.botName === '') {
        let bn = '';
        try { bn = require('../settings').botName || ''; } catch (_) {}
        if (!bn) {
            try { bn = (typeof global.getNewsletterConfig === 'function' && global.getNewsletterConfig()?.name) || ''; } catch (_) {}
        }
        if (bn) out.botName = bn;
    }
    if (out.newsletterName === undefined) {
        try { out.newsletterName = (typeof global.getNewsletterConfig === 'function' && global.getNewsletterConfig()?.name) || ''; } catch (_) {}
    }
    if (out.prefix === undefined) out.prefix = (meta && meta.prefix) || '';
    for (const field of ['error', 'thing', 'desc', 'extra']) {
        if (typeof out[field] === 'string' && CODE_KEY_RE.test(out[field])) {
            const M = msgs(meta);
            if (M[out[field]] !== undefined) out[field] = renderCaptionCore(M[out[field]], out, M).text;
        }
    }
    return out;
}

function sanitizeTitle(s) {
    // Strip WhatsApp markdown markers that break surrounding *...* formatting
    return String(s).replace(/[*~`]/g, '');
}

// ── Caption renderer ────────────────────────────────────────
function renderCaptionCore(template, data, MESSAGES) {
    MESSAGES = MESSAGES || msgs(null);
    if (!template) return { text: '', mentions: [] };
    data = data || {};

    const lines = String(template).split('\n');
    const kept = [];
    const mentionSet = new Set();

    for (const line of lines) {
        const rep = line.match(/^\{(\w+):(\w+)\}$/);
        if (rep && Array.isArray(data[rep[1]]) && MESSAGES[rep[2]] !== undefined) {
            for (const item of data[rep[1]]) {
                const r = renderCaptionCore(MESSAGES[rep[2]], item, MESSAGES);
                if (r.text) kept.push(r.text, '');
                r.mentions.forEach(m => mentionSet.add(m));
            }
            if (kept[kept.length - 1] === '') kept.pop();
            continue;
        }
        const vars = [...line.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
        const missing = vars.some(v => {
            const val = data[v];
            if (val === undefined || val === null) return true;
            if (val === '' && v !== 'prefix' && v !== 'plural') return true;
            if (Array.isArray(val) && val.length === 0) return true;
            return false;
        });
        if (missing) continue;

        let rendered = line;
        for (const v of vars) {
            const rawVal = data[v];
            let formatted = '';

            if (Array.isArray(rawVal)) {
                const items = rawVal.map(item => {
                    const s = String(item);
                    if (JID_RE.test(s)) {
                        mentionSet.add(s);
                        return '@' + s.split('@')[0].split(':')[0];
                    }
                    return s;
                });
                formatted = items.join(', ');
                rendered = rendered.replace(new RegExp(`@\\{${v}\\}`, 'g'), () => formatted);
                rendered = rendered.replace(new RegExp(`\\{${v}\\}`, 'g'), () => formatted);
            } else {
                const s = String(rawVal);
                if (JID_RE.test(s)) {
                    mentionSet.add(s);
                    formatted = '@' + s.split('@')[0].split(':')[0];
                    rendered = rendered.replace(new RegExp(`@\\{${v}\\}`, 'g'), () => formatted);
                    rendered = rendered.replace(new RegExp(`\\{${v}\\}`, 'g'), () => formatted);
                } else {
                    formatted = (v === 'title') ? sanitizeTitle(s) : s;
                    rendered = rendered.replace(new RegExp(`\\{${v}\\}`, 'g'), () => formatted);
                }
            }
        }
        kept.push(rendered);
    }

    return { text: kept.join('\n').trim(), mentions: [...mentionSet] };
}

function renderCaption(template, data, opts) {
    const maxLength = opts && opts.maxLength;
    let working = data || {};
    let result = renderCaptionCore(template, working, opts && opts.messages);

    if (maxLength && result.text.length > maxLength) {
        if (typeof working.title === 'string' && working.title.length > 0) {
            const overflow = result.text.length - maxLength;
            const targetLen = Math.max(0, working.title.length - overflow - 3);
            const truncatedTitle = targetLen > 0 ? working.title.slice(0, targetLen).trimEnd() + '...' : '...';
            working = { ...working, title: truncatedTitle };
            result = renderCaptionCore(template, working, opts && opts.messages);
        }
        if (result.text.length > maxLength) {
            result = {
                text: result.text.slice(0, Math.max(0, maxLength - 3)).trimEnd() + '...',
                mentions: result.mentions
            };
        }
    }
    return result;
}

// ── Resolve template: text (literal) | code/caption (lookup or raw caption) | fallback ──
function resolveTemplate(report, manifest, meta, type) {
    const MESSAGES = msgs(meta);
    if (report.text !== undefined) return { literal: String(report.text) };

    const key = report.code || report.caption;
    if (key) {
        if (type === 'ERR') {
            if (manifest.errors && manifest.errors[key] !== undefined) return { template: manifest.errors[key] };
            if (MESSAGES[key] !== undefined) return { template: MESSAGES[key] };
            const cmdName = manifest.name || meta.alias || '?';
            return { literal: `❎ Error in ${cmdName} command: ${key}${report.data ? ' ' + JSON.stringify(report.data) : ''}` };
        }
        if (manifest.captions && manifest.captions[key] !== undefined) return { template: manifest.captions[key] };
        if (MESSAGES[key] !== undefined) return { template: MESSAGES[key] };
        // One-off raw caption string (doesn't look like an UPPER_SNAKE_CASE key)
        if (!report.code && report.caption !== undefined && !CODE_KEY_RE.test(String(key))) {
            return { template: String(key) };
        }
        console.warn(`[output] ${manifest.name || meta.alias || '?'}: unknown caption code "${key}"`);
        return { literal: `${key}${report.data ? ' ' + JSON.stringify(report.data) : ''}` };
    }

    if (type === 'ERR') {
        return { template: MESSAGES.ERROR_IN_COMMAND };
    }
    if (report.data && manifest.captions && manifest.captions.default) {
        return { template: manifest.captions.default };
    }
    return { literal: '' };
}

function resolveText(report, manifest, meta, type, maxLength) {
    const r = resolveTemplate(report, manifest, meta, type);
    if (r.literal !== undefined) {
        const text = (maxLength && r.literal.length > maxLength)
            ? r.literal.slice(0, Math.max(0, maxLength - 3)).trimEnd() + '...'
            : r.literal;
        return { text, mentions: [] };
    }
    const data = enrichData(report.data, manifest, meta);
    return renderCaption(r.template, data, { maxLength, messages: msgs(meta) });
}

// ── Default quoted flag per type ────────────────────────────
function defaultQuoted(type) {
    if (type === 'TXT') return false;
    if (type === 'ERR' || type === 'RPL') return true;
    return true;
}

function getCtx() {
    if (typeof global.getNewsletterContext === 'function') return global.getNewsletterContext() || {};
    return {};
}

function buildContextInfo(mentions) {
    const nl = getCtx();
    const ctx = {};
    if (nl && Object.keys(nl).length) Object.assign(ctx, nl);
    if (mentions && mentions.length) ctx.mentionedJid = [...new Set(mentions)];
    return Object.keys(ctx).length ? { contextInfo: ctx } : {};
}

function buildKey(report, to, message, defaultFromMe) {
    if (report.key) return report.key;
    if (report.messageId) {
        const key = {
            remoteJid: report.remoteJid || to,
            fromMe: report.fromMe !== undefined ? !!report.fromMe : defaultFromMe,
            id: report.messageId
        };
        if (report.participant) key.participant = report.participant;
        return key;
    }
    return message ? message.key : undefined;
}

async function sendText(sock, to, message, text, mentions, quoted) {
    const payload = { text, ...buildContextInfo(mentions) };
    if (mentions && mentions.length) payload.mentions = [...new Set(mentions)];
    return await sock.sendMessage(to, payload, quoted ? { quoted: message } : {});
}

// ── Referer is per-domain, not per-command ──
function getReferer(url) {
    try {
        const host = new URL(url).hostname.toLowerCase();
        if (host.includes('pinimg.com') || host.includes('pinterest.')) {
            return 'https://www.pinterest.com/';
        }
        return new URL(url).origin + '/';
    } catch {
        return undefined;
    }
}

function buildHeaderAttempts(url, report) {
    const baseHeaders = { 'User-Agent': 'Mozilla/5.0' };
    if (report.headers) Object.assign(baseHeaders, report.headers);

    const attempts = [];
    if (report.referer) {
        attempts.push({ ...baseHeaders, Referer: report.referer });
    } else {
        const referer = getReferer(url);
        if (referer) attempts.push({ ...baseHeaders, Referer: referer });
        attempts.push({ ...baseHeaders });
        attempts.push({ ...baseHeaders, Referer: 'https://www.google.com/' });
    }
    return attempts;
}

function sniff(buf, headers, kind) {
    if (!buf || !buf.length) return false;

    const type = String(headers['content-type'] || '').toLowerCase().split(';')[0].trim();

    // Error page, never media
    if (type === 'text/html' || type === 'application/json') return false;

    if (kind === 'image') {
        if (type && !type.startsWith('image/')) return false;
        if (buf[0] === 0xFF && buf[1] === 0xD8) return true; // JPEG
        if (buf[0] === 0x89 && buf[1] === 0x50) return true; // PNG
        if (buf.slice(0, 3).toString() === 'GIF') return true; // GIF
        if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return true; // WebP
        if (buf.slice(4, 12).toString().includes('ftyp')) return true; // AVIF / HEIC
        if (buf.slice(0, 2).toString() === 'BM') return true; // BMP
        if (buf.slice(0, 5).toString().trim().startsWith('<svg')) return true; // SVG
        if (type.startsWith('image/')) return true;
        return false;
    }

    if (kind === 'video') {
        if (type && !type.startsWith('video/') && type !== 'application/octet-stream') return false;
        if (buf.slice(4, 8).toString() === 'ftyp') return true; // MP4 / MOV
        if (buf[0] === 0x1A && buf[1] === 0x45 && buf[2] === 0xDF && buf[3] === 0xA3) return true; // WebM / MKV
        if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'AVI ') return true; // AVI
        if (type.startsWith('video/')) return true;
        return false;
    }

    if (kind === 'audio') {
        if (type && !type.startsWith('audio/') && type !== 'application/octet-stream' && type !== 'video/mp4') return false;
        if (buf.slice(0, 3).toString() === 'ID3') return true; // MP3
        if (buf[0] === 0xFF && (buf[1] & 0xE0) === 0xE0) return true; // MP3 / ADTS AAC frame
        if (buf.slice(0, 4).toString() === 'OggS') return true; // OGG / Opus
        if (buf.slice(0, 4).toString() === 'RIFF') return true; // WAV
        if (buf.slice(0, 4).toString() === 'fLaC') return true; // FLAC
        if (buf.slice(4, 8).toString() === 'ftyp') return true; // M4A / MP4 audio
        if (type.startsWith('audio/')) return true;
        return false;
    }

    if (kind === 'document') {
        if (buf.slice(0, 4).toString() === '%PDF') return true; // PDF
        if (buf.slice(0, 2).toString() === 'PK') return true; // ZIP / DOCX / XLSX
        if (['text/plain', 'text/csv', 'text/markdown', 'text/xml', 'application/xml'].includes(type)) return true;
        if (type && !type.startsWith('text/')) return true;
        return false;
    }

    return true;
}

function isVideoBufferOrMime(buf, headers, filePath) {
    const type = String((headers && headers['content-type']) || '').toLowerCase().split(';')[0].trim();
    if (type.startsWith('video/')) return true;
    if (buf && buf.length >= 12) {
        if (buf.slice(4, 8).toString() === 'ftyp') {
            const brand = buf.slice(8, 12).toString().toLowerCase();
            if (!['avif', 'avis', 'heic', 'heix', 'hevc', 'mif1'].includes(brand)) return true;
        }
        if (buf[0] === 0x1A && buf[1] === 0x45 && buf[2] === 0xDF && buf[3] === 0xA3) return true;
    }
    if (filePath && /\.(mp4|mov|mkv|webm|avi)$/i.test(filePath)) return true;
    return false;
}

function isWebpBuffer(buf) {
    return !!(buf && buf.length >= 12 &&
        buf.slice(0, 4).toString() === 'RIFF' &&
        buf.slice(8, 12).toString() === 'WEBP');
}

function fileTooLargeError(size) {
    const err = new Error(`File too large: ${size}`);
    err.code = 'FILE_TOO_LARGE';
    return err;
}

async function downloadWithRetryBuffer(url, report, defaultMax) {
    const axios = require('axios');
    const maxSize = report.maxSize || defaultMax || 10 * 1024 * 1024;
    const attempts = buildHeaderAttempts(url, report);
    let lastErr = null;

    for (const headers of attempts) {
        try {
            const res = await axios.get(url, {
                responseType: 'arraybuffer',
                timeout: report.timeout || 30000,
                maxContentLength: maxSize,
                maxRedirects: 5,
                headers,
                validateStatus: (s) => s >= 200 && s < 400
            });
            return { data: Buffer.from(res.data), headers: res.headers || {} };
        } catch (e) {
            if (e.message && /maxContentLength/i.test(e.message)) {
                throw fileTooLargeError(maxSize);
            }
            lastErr = e;
            const status = e.response?.status;
            if (status !== 403 && status !== 429 && status !== 401) throw e;
        }
    }
    throw lastErr || new Error(`Failed to download: ${url}`);
}

// Stream URL directly to ./temp so large videos don't spike RSS toward the 400 MB watchdog
async function downloadToTemp(url, report, kind) {
    const axios = require('axios');
    ensureTempDir();
    const defaultMax = (kind === 'video' || kind === 'document') ? 50 * 1024 * 1024 : 15 * 1024 * 1024;
    const maxSize = report.maxSize || defaultMax;
    const attempts = buildHeaderAttempts(url, report);
    let lastErr = null;

    for (const headers of attempts) {
        const tmpPath = path.join(TEMP_DIR, `dach_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`);
        try {
            const res = await axios.get(url, {
                responseType: 'stream',
                timeout: report.timeout || 30000,
                maxRedirects: 5,
                headers,
                validateStatus: (s) => s >= 200 && s < 400
            });

            const resHeaders = res.headers || {};
            const ct = String(resHeaders['content-type'] || '').toLowerCase().split(';')[0].trim();
            if (ct === 'text/html' || ct === 'application/json') {
                res.data.destroy();
                throw new Error(`URL did not return valid ${kind}: ${url}`);
            }

            const contentLen = Number(resHeaders['content-length'] || 0);
            if (contentLen > 0 && contentLen > maxSize) {
                res.data.destroy();
                throw fileTooLargeError(contentLen);
            }

            await new Promise((resolve, reject) => {
                let bytes = 0;
                let settled = false;
                const ws = fs.createWriteStream(tmpPath);

                const fail = (err) => {
                    if (settled) return;
                    settled = true;
                    res.data.destroy();
                    ws.destroy();
                    reject(err);
                };

                res.data.on('data', (chunk) => {
                    bytes += chunk.length;
                    if (bytes > maxSize) fail(fileTooLargeError(bytes));
                });
                res.data.on('error', fail);
                ws.on('error', fail);
                ws.on('finish', () => {
                    if (settled) return;
                    settled = true;
                    resolve();
                });

                res.data.pipe(ws);
            });

            // Read only first 64 bytes for magic-byte sniff
            const fd = fs.openSync(tmpPath, 'r');
            const headBuf = Buffer.alloc(64);
            let bytesRead = 0;
            try { bytesRead = fs.readSync(fd, headBuf, 0, 64, 0); } finally { fs.closeSync(fd); }

            if (!sniff(headBuf.slice(0, bytesRead), resHeaders, kind)) {
                try { fs.unlinkSync(tmpPath); } catch (_) {}
                throw new Error(`URL did not return valid ${kind}: ${url}`);
            }

            const stream = fs.createReadStream(tmpPath);
            const out = {
                upload: { [kind]: { stream } },
                _stream: stream,
                _cleanup: tmpPath
            };
            if (ct && ct !== 'application/octet-stream') out.mimetype = ct;
            return out;
        } catch (e) {
            try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) {}
            if (e.code === 'FILE_TOO_LARGE') throw e;
            lastErr = e;
            const status = e.response?.status;
            if (status !== 403 && status !== 429 && status !== 401) throw e;
        }
    }
    throw lastErr || new Error(`Failed to download: ${url}`);
}

async function resolveMedia(report, kind) {
    if (report.buffer) {
        return { upload: { [kind]: report.buffer } };
    }

    if (report.filePath) {
        if (!fs.existsSync(report.filePath)) throw new Error(`filePath not found: ${report.filePath}`);
        const stream = fs.createReadStream(report.filePath);
        return {
            upload: { [kind]: { stream } },
            _stream: stream,
            _cleanup: report.cleanup ? report.filePath : null
        };
    }

    if (report.url) {
        return await downloadToTemp(report.url, report, kind);
    }

    return null;
}

async function cleanup(media) {
    if (!media) return;
    if (media._stream && typeof media._stream.destroy === 'function') {
        try { if (!media._stream.destroyed) media._stream.destroy(); } catch (_) {}
    }
    if (media._cleanup) {
        try { if (fs.existsSync(media._cleanup)) fs.unlinkSync(media._cleanup); } catch (_) {}
    }
}

async function sendError(sock, chatId, message, manifest, errorMsg, meta) {
    const text = renderCaption(msgs(meta).ERROR_IN_COMMAND, {
        command: manifest.name || (meta && meta.alias) || 'output',
        error: errorMsg
    }).text;
    const sent = await sendText(sock, chatId, message, text, [], true);
    return markError(sent);
}

function mapNativeButtons(buttons) {
    return buttons.map(b => {
        const label = b.text || b.label || '';
        if (b.url) {
            return {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({ display_text: label, url: b.url, merchant_url: b.url })
            };
        }
        if (b.copy || b.copyCode) {
            return {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({ display_text: label, copy_code: b.copy || b.copyCode })
            };
        }
        if (b.phone || b.call) {
            return {
                name: 'cta_call',
                buttonParamsJson: JSON.stringify({ display_text: label, phone_number: b.phone || b.call })
            };
        }
        return {
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({ display_text: label, id: b.id || label })
        };
    });
}

async function prepareImageHeader(sock, imageSrc, prepareWAMessageMedia) {
    if (!imageSrc || typeof prepareWAMessageMedia !== 'function') return null;
    try {
        let mediaInput;
        if (Buffer.isBuffer(imageSrc)) {
            mediaInput = { image: imageSrc };
        } else if (typeof imageSrc === 'string') {
            mediaInput = /^https?:\/\//i.test(imageSrc)
                ? { image: { url: imageSrc } }
                : { image: { stream: fs.createReadStream(imageSrc) } };
        } else if (imageSrc.buffer) {
            mediaInput = { image: imageSrc.buffer };
        } else if (imageSrc.url) {
            mediaInput = { image: { url: imageSrc.url } };
        } else if (imageSrc.filePath && fs.existsSync(imageSrc.filePath)) {
            mediaInput = { image: { stream: fs.createReadStream(imageSrc.filePath) } };
        } else {
            return null;
        }
        return await prepareWAMessageMedia(mediaInput, { upload: sock.waUploadToServer });
    } catch (_) {
        return null;
    }
}

// ── Main renderer ────────────────────────────────────────────
async function render(sock, chatId, message, report, manifest, meta) {
    if (Array.isArray(report)) {
        let last = null;
        for (const r of report) last = await render(sock, chatId, message, r, manifest, meta);
        return last;
    }
    if (!report || !report.type) return null;
    manifest = manifest || {};
    meta = meta || {};
    const MESSAGES = msgs(meta);

    const type = report.type;
    const quoted = report.quoted !== undefined ? report.quoted : defaultQuoted(type);
    const to = report.to || chatId;
    const maxCaptionLen = report.captionLimit !== undefined ? report.captionLimit : (['IMG', 'VID', 'DOC'].includes(type) ? 1024 : undefined);

    // ── ERR ──────────────────────────────────────────────
    if (type === 'ERR') {
        const resolved = resolveText(report, manifest, meta, 'ERR');
        let text = resolved.text;
        if (!text) {
            text = renderCaption(MESSAGES.ERROR_IN_COMMAND, {
                command: manifest.name || meta.alias || '?',
                error: MESSAGES.UNKNOWN_ERROR || 'unknown'
            }).text;
        }
        const mentions = [...new Set([...(report.mentions || []), ...resolved.mentions])];
        return await sendText(sock, to, message, text, mentions, quoted);
    }

    const resolved = resolveText(report, manifest, meta, type, maxCaptionLen);
    const caption = resolved.text;
    const mentions = [...new Set([...(report.mentions || []), ...resolved.mentions])];

    // ── TXT / RPL ────────────────────────────────────────
    if (type === 'TXT' || type === 'RPL') {
        return await sendText(sock, to, message, caption, mentions, quoted);
    }

    // ── RCT ──────────────────────────────────────────────
    if (type === 'RCT') {
        const key = buildKey(report, to, message, false);
        const emoji = report.emoji === undefined ? '' : report.emoji;
        return await sock.sendMessage(to, { react: { text: emoji, key } });
    }

    // ── DEL ──────────────────────────────────────────────
    if (type === 'DEL') {
        const key = buildKey(report, to, message, false);
        return await sock.sendMessage(to, { delete: key });
    }

    // ── EDT ──────────────────────────────────────────────
    if (type === 'EDT') {
        const key = report.key ? report.key : (report.messageId ? buildKey(report, to, message, true) : null);
        if (!key) return await sendError(sock, chatId, message, manifest, 'EDT requires key or messageId', meta);
        const payload = { text: caption, edit: key, ...buildContextInfo(mentions) };
        if (mentions.length) payload.mentions = mentions;
        return await sock.sendMessage(to, payload);
    }

    // ── RAW ──────────────────────────────────────────────
    if (type === 'RAW') {
        return await sock.sendMessage(to, report.content || {}, quoted ? { quoted: message } : {});
    }

    // ── SEQ ──────────────────────────────────────────────
    if (type === 'SEQ') {
        const delay = report.delay || 0;
        const stopOnError = report.stopOnError !== false;
        const items = report.items || [];
        let last = null;
        let succeeded = 0;
        let failed = 0;
        let aborted = false;

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            try {
                let resolvedItem = item;
                if (item && (item.type === 'EDT' || item.type === 'DEL') && item.key === 'last' && last && last.key) {
                    resolvedItem = { ...item, key: last.key };
                }
                if (resolvedItem && resolvedItem.to === undefined && report.to) {
                    resolvedItem = { ...resolvedItem, to: report.to };
                }
                last = await render(sock, chatId, message, resolvedItem, manifest, meta);
                if (last && !last._isError) {
                    succeeded++;
                } else {
                    failed++;
                    if (stopOnError) { aborted = true; break; }
                }
            } catch (err) {
                console.error('[SEQ] item failed:', err);
                failed++;
                if (stopOnError) { aborted = true; break; }
            }
            if (delay > 0 && i < items.length - 1) {
                await new Promise(res => setTimeout(res, delay));
            }
        }
        if ((aborted || (succeeded === 0 && failed > 0)) && items.length > 0) {
            return markError(last);
        }
        return last;
    }

    // ── IMG / VID / AUD / DOC ────────────────────────────
    if (['IMG', 'VID', 'AUD', 'DOC'].includes(type)) {
        const kindMap = { IMG: 'image', VID: 'video', AUD: 'audio', DOC: 'document' };
        const kind = kindMap[type];

        let media;
        try {
            media = await resolveMedia(report, kind);
        } catch (e) {
            if (e.code === 'FILE_TOO_LARGE') {
                const sent = await sendText(sock, chatId, message, MESSAGES.FILE_TOO_LARGE, [], true);
                return markError(sent);
            }
            return await sendError(sock, chatId, message, manifest, e.message || String(e), meta);
        }

        if (!media) {
            return await sendError(sock, chatId, message, manifest, 'media source missing (no url/buffer/filePath)', meta);
        }

        const payload = { ...media.upload, ...buildContextInfo(mentions) };
        if (type !== 'AUD' && caption) payload.caption = caption;
        if (mentions.length) payload.mentions = mentions;
        if (type === 'VID') {
            if (report.ptv) payload.ptv = true;
            if (report.gifPlayback) payload.gifPlayback = true;
            if (report.mimetype) payload.mimetype = report.mimetype;
            else if (media.mimetype) payload.mimetype = media.mimetype;
            if (report.fileName) payload.fileName = report.fileName;
        }
        if (type === 'IMG') {
            if (report.mimetype) payload.mimetype = report.mimetype;
            else if (media.mimetype) payload.mimetype = media.mimetype;
        }
        if (type === 'AUD') {
            if (report.seconds !== undefined) payload.seconds = report.seconds;
            if (report.ptt) payload.ptt = true;
            if (report.mimetype) payload.mimetype = report.mimetype;
            else if (media.mimetype) payload.mimetype = media.mimetype;
        }
        if (type === 'DOC') {
            payload.mimetype = report.mimetype || media.mimetype || 'application/octet-stream';
            payload.fileName = report.fileName || report.filename || 'file';
        }

        try {
            return await sock.sendMessage(to, payload, quoted ? { quoted: message } : {});
        } catch (e) {
            return await sendError(sock, chatId, message, manifest, e.message || String(e), meta);
        } finally {
            await cleanup(media);
        }
    }

    // ── STK (auto image or video WebP + EXIF) ────────────
    if (type === 'STK') {
        if (!exif) return await sendError(sock, chatId, message, manifest, 'exif module not loaded', meta);

        let srcBuf = null;
        let headers = {};
        let cleanupPath = null;
        let exifOutPath = null;

        try {
            if (report.buffer) {
                srcBuf = report.buffer;
            } else if (report.filePath) {
                if (!fs.existsSync(report.filePath)) {
                    return await sendError(sock, chatId, message, manifest, `filePath not found: ${report.filePath}`, meta);
                }
                const stat = fs.statSync(report.filePath);
                if (stat.size > (report.maxSize || 15 * 1024 * 1024)) {
                    const sent = await sendText(sock, chatId, message, MESSAGES.FILE_TOO_LARGE, [], true);
                    return markError(sent);
                }
                cleanupPath = report.cleanup ? report.filePath : null;
                srcBuf = fs.readFileSync(report.filePath);
            } else if (report.url) {
                const dl = await downloadWithRetryBuffer(report.url, report, 10 * 1024 * 1024);
                srcBuf = dl.data;
                headers = dl.headers;
                const ct = String(headers['content-type'] || '').toLowerCase().split(';')[0].trim();
                if (ct === 'text/html' || ct === 'application/json') {
                    return await sendError(sock, chatId, message, manifest, `URL did not return valid media: ${report.url}`, meta);
                }
            } else {
                return await sendError(sock, chatId, message, manifest, 'media source missing (no url/buffer/filePath)', meta);
            }

            const packname = report.packname || global.packname || 'DACH XMD';
            const author = report.author || global.author || 'Admin Blue';
            const isVideo = isVideoBufferOrMime(srcBuf, headers, report.filePath);

            let webpBuf;
            const isAnimatedWebp = isWebpBuffer(srcBuf) && srcBuf.indexOf('ANIM') !== -1;
            if (isWebpBuffer(srcBuf) && !report.crop) {
                webpBuf = srcBuf;
            } else if (isVideo || isAnimatedWebp) {
                if (typeof exif.videoToWebp !== 'function') {
                    return await sendError(sock, chatId, message, manifest, 'videoToWebp not available in lib/exif', meta);
                }
                webpBuf = await exif.videoToWebp(srcBuf, { crop: !!report.crop });
            } else {
                webpBuf = await exif.imageToWebp(srcBuf, { crop: !!report.crop });
            }

            const withExif = await exif.writeExifWebp(webpBuf, { packname, author, emojis: report.emojis });

            let stickerUpload;
            if (typeof withExif === 'string') {
                exifOutPath = withExif;
                stickerUpload = { stream: fs.createReadStream(withExif) };
            } else {
                stickerUpload = withExif;
            }

            return await sock.sendMessage(to, { sticker: stickerUpload, ...buildContextInfo() }, quoted ? { quoted: message } : {});
        } catch (e) {
            if (e.code === 'FILE_TOO_LARGE') {
                const sent = await sendText(sock, chatId, message, MESSAGES.FILE_TOO_LARGE, [], true);
                return markError(sent);
            }
            return await sendError(sock, chatId, message, manifest, e.message || String(e), meta);
        } finally {
            if (cleanupPath) { try { if (fs.existsSync(cleanupPath)) fs.unlinkSync(cleanupPath); } catch (_) {} }
            if (exifOutPath) { try { if (fs.existsSync(exifOutPath)) fs.unlinkSync(exifOutPath); } catch (_) {} }
        }
    }

    // ── POL ──────────────────────────────────────────────
    if (type === 'POL') {
        const poll = {
            name: report.question || report.name || 'Poll',
            values: report.options || report.values || [],
            selectableCount: report.selectableCount || 1
        };
        return await sock.sendMessage(to, { poll, ...buildContextInfo(mentions) }, quoted ? { quoted: message } : {});
    }

    // ── LOC (handles 0 coords & isLive) ──────────────────
    if (type === 'LOC') {
        const lat = report.lat ?? report.latitude;
        const lng = report.lng ?? report.longitude;
        if (lat === undefined || lng === undefined || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
            return await sendError(sock, chatId, message, manifest, 'LOC requires valid lat and lng', meta);
        }
        if (report.isLive) {
            try {
                const { generateWAMessageFromContent } = require('@whiskeysockets/baileys');
                const content = generateWAMessageFromContent(to, {
                    liveLocationMessage: {
                        degreesLatitude: Number(lat),
                        degreesLongitude: Number(lng),
                        caption: report.comment || caption || report.name || '',
                        accuracyInMeters: 0,
                        speedInMps: 0,
                        degreesClockwiseFromMagneticNorth: 0,
                        sequenceNumber: 0,
                        ...buildContextInfo(mentions)
                    }
                }, {
                    userJid: sock.user?.id || sock.authState?.creds?.me?.id,
                    quoted: quoted ? message : undefined
                });
                await sock.relayMessage(to, content.message, { messageId: content.key.id });
                return content;
            } catch (e) {
                return await sendError(sock, chatId, message, manifest, e.message || String(e), meta);
            }
        }
        const loc = {
            degreesLatitude: Number(lat),
            degreesLongitude: Number(lng),
            name: report.name || '',
            address: report.address || ''
        };
        return await sock.sendMessage(to, { location: loc, ...buildContextInfo(mentions) }, quoted ? { quoted: message } : {});
    }

    // ── CNT ──────────────────────────────────────────────
    if (type === 'CNT') {
        const contacts = report.contacts || (report.name && report.phone ? [{ name: report.name, phone: report.phone, org: report.org }] : []);
        if (!contacts.length) return null;
        const formatted = contacts.map(c => {
            const digits = String(c.phone || '').replace(/\D/g, '');
            const orgLine = c.org ? `ORG:${c.org};\n` : '';
            return {
                displayName: c.name || c.displayName || digits,
                vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${c.name || ''}\n${orgLine}TEL;type=CELL;type=VOICE;waid=${digits}:+${digits}\nEND:VCARD`
            };
        });
        const outerName = formatted.length > 1 ? `${formatted.length} Contacts` : formatted[0].displayName;
        return await sock.sendMessage(to, {
            contacts: { displayName: outerName, contacts: formatted },
            ...buildContextInfo()
        }, quoted ? { quoted: message } : {});
    }

    if (type === 'USAGE') {
        const { buildUsage } = require('./dispatcher');
        return await sendText(sock, to, message, buildUsage(manifest, meta), [], true);
    }

    // ── BTN / LST / CAR via relayMessage + newsletter context ──
    if (['BTN', 'LST', 'CAR'].includes(type)) {
        try {
            const { generateWAMessageFromContent, prepareWAMessageMedia } = require('@whiskeysockets/baileys');
            const ctxInfo = buildContextInfo(mentions).contextInfo;
            const genOpts = {
                userJid: sock.user?.id || sock.authState?.creds?.me?.id,
                quoted: quoted ? message : undefined
            };
            let interactive;

            if (type === 'BTN') {
                const buttons = report.buttons || [];
                if (!buttons.length) return await sendError(sock, chatId, message, manifest, 'BTN needs buttons[]', meta);
                interactive = {
                    body: { text: caption || report.body || '' },
                    footer: { text: report.footer || '' },
                    nativeFlowMessage: { buttons: mapNativeButtons(buttons) }
                };
                if (report.header) interactive.header = { title: report.header, hasMediaAttachment: false };
            } else if (type === 'LST') {
                const sections = report.sections || [];
                if (!sections.length) return await sendError(sock, chatId, message, manifest, 'LST needs sections[]', meta);
                const normalizedSections = sections.map(s => ({
                    title: s.title || '',
                    rows: (s.rows || []).map(r => ({
                        header: r.header || '',
                        title: r.title || r.text || r.label || '',
                        description: r.description || '',
                        id: r.id || r.rowId || r.title || ''
                    }))
                }));
                interactive = {
                    body: { text: caption || report.body || '' },
                    footer: { text: report.footer || '' },
                    nativeFlowMessage: {
                        buttons: [{
                            name: 'single_select',
                            buttonParamsJson: JSON.stringify({
                                title: report.buttonText || report.title || 'Select',
                                sections: normalizedSections
                            })
                        }]
                    }
                };
                if (report.header || report.title) {
                    interactive.header = { title: report.header || report.title, hasMediaAttachment: false };
                }
            } else {
                const cards = report.cards || [];
                if (!cards.length) return await sendError(sock, chatId, message, manifest, 'CAR needs cards[]', meta);

                // 1 card auto-converts to BTN
                if (cards.length === 1) {
                    const c = cards[0];
                    const imgHeader = await prepareImageHeader(sock, c.image, prepareWAMessageMedia);
                    interactive = {
                        body: { text: c.body || caption || report.body || '' },
                        footer: { text: c.footer || report.footer || '' },
                        nativeFlowMessage: { buttons: mapNativeButtons(c.buttons || report.buttons || []) }
                    };
                    if (imgHeader) {
                        interactive.header = { title: c.title || '', hasMediaAttachment: true, ...imgHeader };
                    } else if (c.title || report.title) {
                        interactive.header = { title: c.title || report.title, hasMediaAttachment: false };
                    }
                } else {
                    const capped = cards.slice(0, 10);
                    const builtCards = [];
                    for (const c of capped) {
                        const imgHeader = await prepareImageHeader(sock, c.image, prepareWAMessageMedia);
                        const cardObj = {
                            body: { text: c.body || '' },
                            footer: { text: c.footer || report.footer || '' },
                            nativeFlowMessage: { buttons: mapNativeButtons(c.buttons || []) }
                        };
                        if (imgHeader) {
                            cardObj.header = { title: c.title || '', hasMediaAttachment: true, ...imgHeader };
                        } else {
                            cardObj.header = { title: c.title || '', hasMediaAttachment: false };
                        }
                        builtCards.push(cardObj);
                    }
                    interactive = {
                        body: { text: caption || report.body || report.title || '' },
                        footer: { text: report.footer || '' },
                        carouselMessage: { cards: builtCards }
                    };
                }
            }

            if (ctxInfo) interactive.contextInfo = ctxInfo;

            const content = generateWAMessageFromContent(to, {
                viewOnceMessage: {
                    message: {
                        messageContextInfo: {
                            deviceListMetadata: {},
                            deviceListMetadataVersion: 2
                        },
                        interactiveMessage: interactive
                    }
                }
            }, genOpts);

            await sock.relayMessage(to, content.message, { messageId: content.key.id });
            return content;
        } catch (err) {
            return await sendError(sock, chatId, message, manifest, err.message || String(err), meta);
        }
    }

    if (type === 'NON' || type === 'PHS') return null;

    return await sendError(sock, chatId, message, manifest, `unknown output type: ${type}`, meta);
}

module.exports = { render, renderCaption, defaultQuoted };
