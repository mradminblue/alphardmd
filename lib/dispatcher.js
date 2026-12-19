'use strict';

const { parsePhoneNumberFromString } = require('libphonenumber-js');
const { getStrings } = require('./strings');
const lexFor = locale => getStrings(locale).LEXICON;
const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ── Q types (quoted global + specific) ──────────────────────
const Q_TYPES = ['Q', 'QS', 'QP', 'QV', 'QA', 'QT', 'QD', 'QC', 'QL', 'QX'];

// MS — media set: literal 'set' + quoted settable message (no contact/location)
const SETTABLE_Q = ['S', 'P', 'V', 'A', 'D', 'T'];
function isSettableQuoted(qm) {
    return !!qm && SETTABLE_Q.includes(quotedType(qm));
}

// ── Unwrap nested message wrappers (incl. documentWithCaptionMessage) ──
function unwrapInner(msg) {
    let m = msg || {};
    let guard = 0;
    while (guard++ < 10 && (
        m.viewOnceMessage || m.ephemeralMessage ||
        m.viewOnceMessageV2 || m.viewOnceMessageV2Extension ||
        m.documentWithCaptionMessage
    )) {
        m = (m.viewOnceMessage?.message ||
             m.ephemeralMessage?.message ||
             m.viewOnceMessageV2?.message ||
             m.viewOnceMessageV2Extension?.message ||
             m.documentWithCaptionMessage?.message) || {};
    }
    return m;
}

function unwrapMessage(message) {
    return unwrapInner(message && message.message);
}

function norm(jid) {
    if (!jid) return '';
    return String(jid).split('@')[0].split(':')[0];
}

function stripFormatting(s) {
    return String(s).replace(/^[_~*`]+|[_~*`]+$/g, '');
}

function extractRawText(message) {
    const m = unwrapMessage(message);
    return (
        (m.conversation || '') ||
        (m.extendedTextMessage && m.extendedTextMessage.text) ||
        (m.imageMessage && m.imageMessage.caption) ||
        (m.videoMessage && m.videoMessage.caption) ||
        (m.documentMessage && m.documentMessage.caption) ||
        ''
    ).trim();
}

const MESSAGE_TYPES = [
    'extendedTextMessage', 'imageMessage', 'videoMessage',
    'documentMessage', 'stickerMessage', 'audioMessage',
    'contactMessage', 'contactsArrayMessage',
    'locationMessage', 'liveLocationMessage'
];

function pickJid(...candidates) {
    const re = /@(s\.whatsapp\.net|lid)$/;
    for (const c of candidates) {
        if (typeof c === 'string' && re.test(c)) return c;
    }
    for (const c of candidates) {
        if (typeof c === 'string' && c) return c;
    }
    return null;
}

function extractMentionedJids(message) {
    const m = unwrapMessage(message);
    const out = new Set();
    for (const t of MESSAGE_TYPES) {
        const ctx = m[t] && m[t].contextInfo;
        if (!ctx) continue;
        if (Array.isArray(ctx.mentionedJid)) ctx.mentionedJid.forEach(j => j && out.add(j));
        if (Array.isArray(ctx.mentionedJidAlt)) ctx.mentionedJidAlt.forEach(j => j && out.add(j));
    }
    return [...out];
}

function extractQuotedSender(message) {
    const m = unwrapMessage(message);
    for (const t of MESSAGE_TYPES) {
        const ctx = m[t] && m[t].contextInfo;
        if (!ctx) continue;
        const jid = pickJid(ctx.participantAlt, ctx.participant);
        if (jid) return jid;
    }
    return null;
}

function extractQuotedSenderCandidates(message) {
    const m = unwrapMessage(message);
    const out = [];
    for (const t of MESSAGE_TYPES) {
        const ctx = m[t] && m[t].contextInfo;
        if (!ctx) continue;
        if (typeof ctx.participantAlt === 'string' && ctx.participantAlt) out.push(ctx.participantAlt);
        if (typeof ctx.participant === 'string' && ctx.participant) out.push(ctx.participant);
        if (out.length) break;
    }
    return out;
}

function extractQuotedMessage(message) {
    const m = unwrapMessage(message);
    for (const t of MESSAGE_TYPES) {
        const ctx = m[t] && m[t].contextInfo;
        if (!ctx) continue;
        if (ctx.quotedMessage) {
            return unwrapInner(ctx.quotedMessage);
        }
    }
    return null;
}

function quotedType(qm) {
    if (!qm) return null;
    if (qm.stickerMessage) return 'S';
    if (qm.imageMessage) return 'P';
    if (qm.videoMessage) return 'V';
    if (qm.audioMessage) return 'A';
    if (qm.conversation || qm.extendedTextMessage) return 'T';
    if (qm.documentMessage) return 'D';
    if (qm.contactMessage || qm.contactsArrayMessage) return 'C';
    if (qm.locationMessage || qm.liveLocationMessage) return 'L';
    return null;
}

function quotedTypeToQ(qt) {
    const map = { S: 'QS', P: 'QP', V: 'QV', A: 'QA', T: 'QT', D: 'QD', C: 'QC', L: 'QL' };
    return map[qt] || null;
}

function extractQuotedText(qm) {
    if (!qm) return '';
    return qm.conversation ||
        qm.extendedTextMessage?.text ||
        qm.imageMessage?.caption ||
        qm.videoMessage?.caption ||
        qm.documentMessage?.caption || '';
}

function channelCodeFromUrl(str) {
    try {
        const u = new URL(str);
        const host = u.hostname.toLowerCase();
        if ((host === 'whatsapp.com' || host === 'www.whatsapp.com') && u.pathname.startsWith('/channel/')) {
            const rest = u.pathname.split('/channel/')[1] || '';
            const code = rest.split(/[?/\s]/)[0];
            return code || null;
        }
        return null;
    } catch (_) {
        return null;
    }
}

function parseUrl(str) {
    try {
        const u = new URL(str);
        const host = u.hostname.toLowerCase();
        const path = u.pathname;

        // WhatsApp channel URL — strict: requires channel code, no downgrade to U
        if ((host === 'whatsapp.com' || host === 'www.whatsapp.com') &&
            (path === '/channel' || path.startsWith('/channel/'))) {
            return channelCodeFromUrl(str) ? 'UCh' : null;
        }

        // YouTube URL — loose: any YouTube host is UYt; downstream validates ID
        if (
            host === 'youtube.com' || host.endsWith('.youtube.com') ||
            host === 'youtu.be' || host.endsWith('.youtu.be') ||
            host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com')
        ) {
            return 'UYt';
        }

        // TikTok URL — loose: any TikTok host is UTt; downstream/API validates
        if (
            host === 'tiktok.com' || host.endsWith('.tiktok.com')
        ) {
            return 'UTt';
        }

        // Facebook URL — loose: any FB host is UFb; downstream validates
        if (
            host === 'facebook.com' || host.endsWith('.facebook.com') ||
            host === 'fb.watch' || host === 'fb.com' || host.endsWith('.fb.com')
        ) {
            return 'UFb';
        }

        // Telegram sticker pack — strict: t.me/addstickers/<name> only, no downgrade to U
        if (host === 't.me' || host === 'www.t.me' || host === 'telegram.me' || host === 'www.telegram.me') {
            const m = path.match(/^\/addstickers\/([A-Za-z0-9_]+)\/?$/);
            return m ? 'UTg' : null;
        }

        return 'U';
    } catch (_) {
        return null;
    }
}

// Strict international phone validator via libphonenumber-js (single token only)
function parsePhone(token) {
    if (typeof token !== 'string') return null;
    // Gate: optional +, digits only, first digit cannot be 0
    if (!/^\+?[1-9]\d*$/.test(token)) return null;
    const withPlus = token.startsWith('+') ? token : '+' + token;
    try {
        const pn = parsePhoneNumberFromString(withPlus);
        if (!pn || !pn.isValid() || !pn.country) return null;
        return pn.number.replace(/^\+/, '');
    } catch (_) {
        return null;
    }
}

const durationCache = new WeakMap();
function durationUnits(lex) {
    let units = durationCache.get(lex);
    if (!units) {
        units = {};
        for (const [ms, words] of Object.entries(lex.D))
            for (const w of words) units[w] = Number(ms);
        durationCache.set(lex, units);
    }
    return units;
}

function parseDuration(token, lex) {
    const DURATION_UNITS = durationUnits(lex || lexFor('en'));
    const t = fold(token).trim();
    if (!/^\d/.test(t)) return null;
    if (!/[a-z]/.test(t)) return null;

    const re = /(\d+)([a-z]+)/g;
    let total = 0, consumed = 0, matched = false, m;
    while ((m = re.exec(t)) !== null) {
        if (m.index !== consumed) return null;
        consumed = m.index + m[0].length;
        const n = parseInt(m[1], 10);
        const mult = DURATION_UNITS[m[2]];
        if (!mult || !Number.isFinite(n)) return null;
        total += n * mult;
        matched = true;
    }
    if (!matched || consumed !== t.length || !Number.isFinite(total)) return null;
    return total;
}

// ST — short text, single literal token, exact case, max length typed in manifest: ST(10)
function parseShortText(token, maxLength) {
    if (typeof token !== 'string' || !token) return null;
    if (/\s/.test(token)) return null;
    const max = Number.isInteger(maxLength) && maxLength > 0 ? maxLength : 10;
    if (token.length > max) return null;
    return token;
}

// PX — prefix, single literal token, exact case, max 10
function parsePrefix(token, lex) {
    if (typeof token !== 'string' || !token) return null;
    if (/\s/.test(token)) return null;
    if ((lex || lexFor('en')).PX.none.includes(fold(token))) return '';
    if (token.length > 10) return null;
    return token;
}

let LANGUAGE_CODES = null;
function parseLanguage(token) {
    if (typeof token !== 'string') return null;
    const lang = token.toLowerCase();
    if (!/^[a-z]{2,3}(-[a-z]{2,3})?$/.test(lang)) return null;
    if (!LANGUAGE_CODES) {
        const gTTS = require('gtts');
        LANGUAGE_CODES = new Set(Object.keys(new gTTS('x', 'en').LANGUAGES));
    }
    return LANGUAGE_CODES.has(lang) ? lang : null;
}

function parseInputs(inputStr) {
    if (!inputStr || !String(inputStr).trim()) return [];
    const groups = String(inputStr).trim().split(/\s+/).filter(Boolean);
    return groups.map(g => {
        const alts = g.split('|').map(p => {
            const optional = p.endsWith('?');
            const clean = optional ? p.slice(0, -1) : p;
            const m = clean.match(/^([A-Za-z@+.]+)(?:\(([^)]+)\))?$/);
            if (!m) return { type: clean, modifier: null, optional };
            return { type: m[1], modifier: m[2] || null, optional };
        });
        return { alternatives: alts };
    });
}

function hasTypeInSlots(type, slots) {
    return slots.some(s => s.alternatives.some(a => a.type === type));
}

function stripCommandHeader(message, meta) {
    const prefix = meta.prefixUsed || '';
    const alias = meta.aliasUsed || '';
    let body = extractRawText(message);
    // Exact-case prefix match only
    if (prefix && body.startsWith(prefix)) {
        body = body.slice(prefix.length);
    }
    body = body.trimStart();
    if (alias) {
        const lower = body.toLowerCase();
        const aLower = alias.toLowerCase();
        if (lower === aLower) {
            body = '';
        } else if (lower.startsWith(aLower) && /^\s/.test(body.slice(alias.length))) {
            body = body.slice(alias.length).trimStart();
        }
    }
    return body;
}

function classifyToken(token, ctx, slots, opts) {
    opts = opts || {};
    const lex = opts.lexicon || lexFor('en');
    const allowContextual = opts.allowContextual !== false;
    const skipTypes = opts.skipTypes || new Set();
    const skipLOp = !!opts.skipLOp;
    const skipLScope = !!opts.skipLScope;
    
        // PX / ST — literal token, exact case, no N/T/L/C/PN/URL interpretation
    // Only when PX/ST is the first unfilled slot, so order matters for literal text
    const assignedMap = opts.assigned || new Map();
    const firstUnfilled = slots.findIndex((s, i) => (assignedMap.get(i) || []).length === 0);
    if (firstUnfilled >= 0) {
        const alts = slots[firstUnfilled].alternatives;
        if (alts.some(a => a.type === 'PX')) {
            const value = parsePrefix(token, lex);
            return value !== null ? { type: 'PX', value } : null;
        }
        const stAlt = alts.find(a => a.type === 'ST');
        if (stAlt) {
            const max = stAlt.modifier ? parseInt(stAlt.modifier, 10) : 10;
            const value = parseShortText(token, max);
            return value ? { type: 'ST', value } : null;
        }
    }

    // @ mentions only match real mentionedJid entries (no 10-15 digit fuzzy fallback)
    if (/^@\d+$/.test(token)) {
        const digits = token.slice(1);
        const match = ctx.mentionedJid.find(j => norm(j) === digits);
        if (match) return { type: '@', value: match, targetType: 'user' };
        if (hasTypeInSlots('N', slots) || hasTypeInSlots('N+', slots)) {
            const n = parseInt(digits, 10);
            if (Number.isFinite(n)) return { type: 'N', value: n };
        }
        return null;
    }

    if (/^\d+(-\d+)?@g\.us$/.test(token)) return { type: 'Ic', value: token };
    if (/^\d+@newsletter$/.test(token)) return { type: 'In', value: token };
    if (/^\d+(:\d+)?@lid$/.test(token)) return { type: 'Il', value: token };
    if (/^\d+(:\d+)?@s\.whatsapp\.net$/.test(token)) return { type: 'Ij', value: token };

    if (/^https?:\/\//i.test(token)) {
        const kind = parseUrl(token);
        if (!kind) return null;
        return { type: kind, value: token };
    }

    if (hasTypeInSlots('UTt', slots) && /^([a-z0-9-]+\.)*tiktok\.com([/?#]\S*)?$/i.test(token)) return { type: 'UTt', value: 'https://' + token };

    if (hasTypeInSlots('UTg', slots) && /^(www\.)?(t\.me|telegram\.me)\/addstickers\/[A-Za-z0-9_]+\/?$/i.test(token)) return { type: 'UTg', value: 'https://' + token };

    if (hasTypeInSlots('U', slots) && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#]\S*)?$/i.test(token)) return { type: 'U', value: 'https://' + token };

    // MS — literal 'set', quoted-media requirement validated in dispatch
    if (hasTypeInSlots('MS', slots) && lex.MS.includes(fold(token).replace(/[,.;:]+$/, ''))) {
        return { type: 'MS', value: 'set' };
    }

    // Check C(...) before numeric N so choices like C(1,2,3) match C
    if (allowContextual && !skipTypes.has('C')) {
        const lowerC = fold(token).replace(/[,.;:]+$/, '');
        for (const slot of slots) {
            for (const alt of slot.alternatives) {
                if (alt.type === 'C' && alt.modifier) {
                    const choices = alt.modifier.split(',').map(s => s.trim().toLowerCase());
                    if (choices.includes(lowerC)) return { type: 'C', value: lowerC };
                    for (const canon of choices) {
                        const words = lex.C[canon];
                        if (words && words.includes(lowerC)) return { type: 'C', value: canon };
                    }
                }
            }
        }
    }

    // PN — strict international phone validated by libphonenumber-js (single token only)
    if (hasTypeInSlots('PN', slots)) {
        const digits = parsePhone(token);
        if (digits) return { type: 'PN', value: digits + '@s.whatsapp.net', targetType: 'user' };
    }

    const dur = parseDuration(token, lex);
    if (dur !== null) {
        if (hasTypeInSlots('D', slots)) return { type: 'D', value: dur };
        return null;
    }

    if (/^-?\d+$/.test(token)) {
        const n = parseInt(token, 10);
        return Number.isFinite(n) ? { type: 'N', value: n } : null;
    }
    if (/^-?\d+\.\d+$/.test(token)) {
        const n = parseFloat(token);
        return Number.isFinite(n) ? { type: 'N', value: n } : null;
    }

    if (allowContextual) {
        const lower = fold(token).replace(/[,.;:]+$/, '');
        for (const slot of slots) {
            for (const alt of slot.alternatives) {
                if (alt.type === 'T' && !skipTypes.has('T')) {
                    const yes = lex.T.true;
                    const no = lex.T.false;
                    if (yes.includes(lower)) return { type: 'T', value: true };
                    if (no.includes(lower)) return { type: 'T', value: false };
                }
                if (alt.type === 'E' && !skipTypes.has('E')) {
                    const map = {};
                    for (const [canon, words] of Object.entries(lex.E))
                        for (const w of words) map[w] = canon;
                    if (map[lower]) return { type: 'E', value: map[lower] };
                }
                if (alt.type === 'L') {
                    if (!skipLScope) {
                        const scopeMap = lex.L.scope;
                        for (const [canon, syns] of Object.entries(scopeMap)) {
                            if (syns.includes(lower)) return { type: 'L', value: canon, kind: 'scope' };
                        }
                    }
                    if (!skipLOp) {
                        const opMap = lex.L.op;
                        for (const [canon, syns] of Object.entries(opMap)) {
                            if (syns.includes(lower)) return { type: 'L', value: canon, kind: 'op' };
                        }
                    }
                }
            }
        }
    }

    if (hasTypeInSlots('O', slots)) return { type: 'O', value: token };
    return null;
}

// Pass 1: exact match across all slots. Pass 2: superset fallbacks (N -> N+, UCh/UYt -> U).
const SINGLE_TYPES = ['N', 'N+', 'T', 'E', 'C', 'MS', 'U', 'UCh', 'UYt', 'UTt', 'UFb', 'UTg', 'PN', 'PX', 'ST', 'In', 'Il', 'Ij', 'Ic', ...Q_TYPES];
function findSlot(info, slots, assigned) {
    for (let i = 0; i < slots.length; i++) {
        for (const alt of slots[i].alternatives) {
            if (alt.type !== info.type) continue;
            if (alt.type === 'C' && alt.modifier && !alt.modifier.split(',').map(x => x.trim().toLowerCase()).includes(info.value)) continue;
            const filled = assigned && (assigned.get(i) || []).some(v => v.alt.type === alt.type);
            if (filled && SINGLE_TYPES.includes(alt.type)) continue;
            return { slotIndex: i, alt };
        }
    }
    for (let i = 0; i < slots.length; i++) {
        for (const alt of slots[i].alternatives) {
            if (info.type === 'N' && alt.type === 'N+') return { slotIndex: i, alt };
            if (info.type === '@' && alt.type === '@+') return { slotIndex: i, alt };
            if (alt.type === 'U' && (info.type === 'UCh' || info.type === 'UYt' || info.type === 'UTt' || info.type === 'UFb' || info.type === 'UTg')) return { slotIndex: i, alt };
        }
    }
    return null;
}

function placeholderFor(alt, S) {
    const USAGE = S.USAGE, LEXICON = S.LEXICON;
    const t = alt.type;
    const mod = alt.modifier;
    if (t === '@' && mod === '2') return USAGE.placeholders['@2'];
    if (t === 'O' && mod) return Array.from({length:Number(mod.split('-')[0])},(_,i)=>USAGE.part+(i+1)).join('|');
    if (t === 'C' && mod) return mod.split(',').map(c => (LEXICON.C[c.trim()] || [c])[0]).join('|');
    if (t === 'T') return LEXICON.T.true[0] + '/' + LEXICON.T.false[0];
    if (t === 'E') return Object.values(LEXICON.E).map(w => w[0]).join('|');
    if (t === 'L') return [...Object.values(LEXICON.L.scope), ...Object.values(LEXICON.L.op)].map(w => w[0]).join('|');
    if (t === 'MS') return LEXICON.MS[0] + USAGE.placeholders.MS.replace(/^\S+/, '');
    if (t === 'PX') return USAGE.placeholders.PX.split('|')[0] + '|' + LEXICON.PX.none[0];
    return USAGE.placeholders[t] || t.toLowerCase();
}

function buildUsage(manifest, meta) {
    const S = getStrings(meta && meta.locale);
    const USAGE = S.USAGE;
    const prefix = (meta && meta.prefixUsed) || '';
    const alias = (meta && meta.aliasUsed) || manifest.name || '';
    const rawInputs = String(manifest.inputs || '').trim();
    if (!rawInputs || rawInputs === '.') return USAGE.frame + prefix + alias;
    const slots = parseInputs(rawInputs);
    if (slots.length === 0) return USAGE.frame + prefix + alias;
    const parts = [];
    for (const slot of slots) {
        const altParts = slot.alternatives.map(a => placeholderFor(a, S)).filter(Boolean);
        if (altParts.length === 0) continue;
        const isOptional = slot.alternatives.some(a => a.optional);
        const joined = altParts.join(USAGE.or);
        parts.push(isOptional ? `[${joined}]` : `<${joined}>`);
    }
    return USAGE.frame + prefix + alias + (parts.length ? ' ' + parts.join(' ') : '');
}

function dispatch(message, manifest, meta) {
    meta = meta || {};
    const inputs = String(manifest.inputs || '').trim();

    // Direct no-input support ('' or '.')
    if (!inputs || inputs === '.') return { ok: true, args: {}, meta };

    const slots = parseInputs(inputs);
    if (slots.length === 0) return { ok: true, args: {}, meta };

    if (hasTypeInSlots('T', slots) && hasTypeInSlots('L', slots)) {
        console.error(`[dispatcher] ${manifest.name || '?'}: cannot mix T and L`);
        return { ok: false, usage: getStrings(meta.locale).USAGE.misconfigured, reason: 'manifest-error' };
    }

    const body = meta.bodyOverride !== undefined
        ? String(meta.bodyOverride).trim()
        : stripCommandHeader(message, meta);

    // ── F: free text — absorbs whole body ────────────────────
    const fSlotIndex = slots.findIndex(s => s.alternatives.some(a => a.type === 'F'));
    if (fSlotIndex >= 0) {
        const hasLG = slots.length === 2 && fSlotIndex === 1 &&
            slots[0].alternatives.length === 1 &&
            slots[0].alternatives[0].type === 'LG' &&
            slots[0].alternatives[0].optional;
        if ((slots.length > 1 && !hasLG) || slots[fSlotIndex].alternatives.length > 1) {
            console.error(`[dispatcher] ${manifest.name || '?'}: F must be alone or LG? F in manifest`);
            return { ok: false, usage: buildUsage(manifest, meta), reason: 'manifest-error' };
        }
        let free = body, lang;
        if (hasLG) {
            const m = body.match(/^(\S+)\s+([\s\S]+)$/);
            const parsed = m && parseLanguage(m[1]);
            if (parsed) { lang = parsed; free = m[2].trim(); }
        }
        const isOptional = slots[fSlotIndex].alternatives.some(a => a.optional);
        if (!free && !isOptional) {
            return { ok: false, usage: buildUsage(manifest, meta), reason: 'missing-required' };
        }
        return { ok: true, args: { free, ...(lang ? { lang } : {}) }, meta };
    }

    const rawTokens = body.split(/\s+/).filter(Boolean);
    const quotedSenderCandidates = extractQuotedSenderCandidates(message);
    const quotedSenderNorms = new Set(quotedSenderCandidates.map(norm).filter(Boolean));

    const ctx = {
        mentionedJid: extractMentionedJids(message),
        quotedSender: extractQuotedSender(message),
        quotedMessage: extractQuotedMessage(message),
        currentChatId: message.key.remoteJid,
        senderJid: pickJid(
            message.key.participantAlt, message.key.participant,
            message.key.remoteJidAlt, message.key.remoteJid
        ) || message.key.participant || message.key.remoteJid
    };

    const tokens = (hasTypeInSlots('PX', slots) || hasTypeInSlots('ST', slots))
        ? rawTokens.filter(Boolean)
        : rawTokens.map(stripFormatting).filter(Boolean);

    const assigned = new Map();
    const extra = [];
    const hasO = hasTypeInSlots('O', slots);
    const oSlotIndex = slots.findIndex(s => s.alternatives.some(a => a.type === 'O'));
    const hasStructured = hasTypeInSlots('C', slots) || hasTypeInSlots('E', slots) ||
                          hasTypeInSlots('T', slots) || hasTypeInSlots('L', slots);

    // Track single-use structured types when O is present so open text doesn't leak keywords
    const findSlotIndexOf = (type) => slots.findIndex(s => s.alternatives.some(a => a.type === type));

    for (let idx = 0; idx < tokens.length; idx++) {
        const token = tokens[idx];
        const allowContextual = hasStructured || !hasO;
        const skipTypes = new Set();
        let skipLOp = false;
        let skipLScope = false;

        if (hasO && allowContextual) {
            const oHasToken = oSlotIndex >= 0 && ((assigned.get(oSlotIndex) || []).length > 0 || extra.length > 0);
            for (const sType of ['T', 'E', 'C']) {
                const sIdx = findSlotIndexOf(sType);
                if (sIdx < 0) continue;
                const alreadyFilled = (assigned.get(sIdx) || []).some(v => v.alt.type === sType);
                if (alreadyFilled || (oHasToken && sIdx < oSlotIndex)) {
                    skipTypes.add(sType);
                }
            }
            const lIdx = findSlotIndexOf('L');
            if (lIdx >= 0) {
                const lVals = (assigned.get(lIdx) || []).filter(v => v.alt.type === 'L');
                const hasOp = lVals.some(v => v.info.kind === 'op');
                const hasScope = lVals.some(v => v.info.kind === 'scope');
                if (hasOp || hasScope || (oHasToken && lIdx < oSlotIndex)) {
                    skipLOp = true;
                    skipLScope = true;
                }
            }
        }

        const info = classifyToken(token, ctx, slots, { allowContextual, skipTypes, skipLOp, skipLScope, assigned, lexicon: lexFor(meta.locale) });
        if (!info) { extra.push({ token, idx }); continue; }
        const found = findSlot(info, slots, assigned);
        if (!found) { extra.push({ token, idx }); continue; }
        if (!assigned.has(found.slotIndex)) assigned.set(found.slotIndex, []);
        assigned.get(found.slotIndex).push({ info, alt: found.alt, idx });
    }

    // Exclusive O|UYt — keep first UYt and drop competing O/extra tokens
    let ytWonO = false;
    for (let i = 0; i < slots.length; i++) {
        const alts = slots[i].alternatives;
        if ((alts.some(a => a.type === 'UYt') || alts.some(a => a.type === 'UTt')) && alts.some(a => a.type === 'O')) {
            const values = assigned.get(i) || [];
            const ytVals = values.filter(v => v.alt.type === 'UYt' || v.alt.type === 'UTt');
            if (ytVals.length > 0) {
                assigned.set(i, ytVals.slice(0, 1));
                ytWonO = true;
            }
        }
    }
    if (ytWonO) {
        extra.length = 0;
    }

    // Determine whether L needs an Ic(here) target fallback
    const hasL = hasTypeInSlots('L', slots);
    const assignedLOps = [];
    if (hasL) {
        for (const vals of assigned.values()) {
            for (const v of vals) {
                if (v.alt.type === 'L' && v.info.kind === 'op') {
                    assignedLOps.push(v.info.value);
                }
            }
        }
    }
    const needsLHere = assignedLOps.includes('add') || assignedLOps.includes('rem');

    // ── Union-aware fallbacks ────────────────────────────────
    for (let i = 0; i < slots.length; i++) {
        const values = assigned.get(i) || [];

        // @(2) — 1 explicit @user + distinct quoted sender (never quoted alone; 2+ explicit ignores quote)
        const at2Alt = slots[i].alternatives.find(a => a.type === '@' && a.modifier === '2');
        if (at2Alt && !hasL && values.length === 1 && values[0].alt.type === '@' && ctx.quotedSender) {
            const existingNorm = norm(values[0].info.value);
            if (!quotedSenderNorms.has(existingNorm)) {
                values.push({ info: { type: '@', value: ctx.quotedSender, targetType: 'user' }, alt: at2Alt, idx: -1 });
                assigned.set(i, values);
            }
            continue;
        }

        if (values.length > 0) continue;

        // Q*: specific media/text types first, then QX (non-empty text), then generic Q
        const qAltsInSlot = slots[i].alternatives.filter(a => Q_TYPES.includes(a.type));
        if (qAltsInSlot.length && ctx.quotedMessage) {
            const mediaQ = qAltsInSlot.filter(a => a.type !== 'Q' && a.type !== 'QX');
            const qxAlt = qAltsInSlot.find(a => a.type === 'QX');
            const anyQ = qAltsInSlot.find(a => a.type === 'Q');

            for (const qAlt of mediaQ) {
                const qt = quotedType(ctx.quotedMessage);
                const expected = quotedTypeToQ(qt);
                if (expected === qAlt.type) {
                    assigned.set(i, [{ info: { type: qAlt.type, value: ctx.quotedMessage }, alt: qAlt, idx: -1 }]);
                    break;
                }
            }
            if ((assigned.get(i) || []).length === 0 && qxAlt) {
                const qText = extractQuotedText(ctx.quotedMessage);
                if (qText && qText.trim().length > 0) {
                    assigned.set(i, [{ info: { type: 'QX', value: qText }, alt: qxAlt, idx: -1 }]);
                }
            }
            if ((assigned.get(i) || []).length === 0 && anyQ) {
                assigned.set(i, [{ info: { type: 'Q', value: ctx.quotedMessage }, alt: anyQ, idx: -1 }]);
            }
            if ((assigned.get(i) || []).length > 0) continue;
        }

        // @ — quoted sender fallback (always ignored for L commands)
        const atAlt = slots[i].alternatives.find(a => (a.type === '@' && !a.modifier) || a.type === '@+');
        if (atAlt && !hasL && ctx.quotedSender) {
            assigned.set(i, [{ info: { type: atAlt.type, value: ctx.quotedSender, targetType: 'user' }, alt: atAlt, idx: -1 }]);
            continue;
        }

        // @(self) — quoted → sender (always ignored for L commands)
        const selfAlt = slots[i].alternatives.find(a => a.type === '@' && a.modifier === 'self');
        if (selfAlt && !hasL) {
            const target = ctx.quotedSender || ctx.senderJid;
            assigned.set(i, [{ info: { type: '@', value: target, targetType: 'user' }, alt: selfAlt, idx: -1 }]);
            continue;
        }

        // Ic(here) — skip when paired with L unless op is add/rem
        const hereAlt = slots[i].alternatives.find(a => a.type === 'Ic' && a.modifier === 'here');
        if (hereAlt && (!hasL || needsLHere)) {
            assigned.set(i, [{ info: { type: 'Ic', value: ctx.currentChatId }, alt: hereAlt, idx: -1 }]);
            continue;
        }
    }

    // O absorbs leftovers, order preserved by idx (skip if UYt won exclusive O|UYt slot)
    if (oSlotIndex >= 0 && extra.length > 0 && !ytWonO) {
        const existing = assigned.get(oSlotIndex) || [];
        const oAlt = slots[oSlotIndex].alternatives.find(a => a.type === 'O');
        const newItems = extra.map(e => ({ info: { type: 'O', value: e.token }, alt: oAlt, idx: e.idx }));
        assigned.set(oSlotIndex, [...existing, ...newItems].sort((a, b) => (a.idx ?? Infinity) - (b.idx ?? Infinity)));
        extra.length = 0;
    }

    // MS requires a quoted settable message
    for (let i = 0; i < slots.length; i++) {
        const values = assigned.get(i) || [];
        if (values.some(v => v.alt.type === 'MS') && !isSettableQuoted(ctx.quotedMessage)) {
            return { ok: false, usage: buildUsage(manifest, meta), reason: 'missing-quoted-media' };
        }
    }

    const singleTypes = SINGLE_TYPES;

    for (let i = 0; i < slots.length; i++) {
        const values = assigned.get(i) || [];
        const isOptional = slots[i].alternatives.some(a => a.optional);

        if (values.length === 0 && !isOptional) {
            const isUnusedLHere = hasL && !needsLHere &&
                slots[i].alternatives.some(a => a.type === 'Ic' && a.modifier === 'here');
            if (isUnusedLHere) continue;
            return { ok: false, usage: buildUsage(manifest, meta), reason: 'missing-required' };
        }
        if (values.length === 0) continue;

        const distinctTypes = new Set(values.map(v => v.alt.type));
        if (distinctTypes.size > 1) {
            return { ok: false, usage: buildUsage(manifest, meta), reason: 'mixed-types' };
        }

        const type0 = values[0].alt.type;
        if (singleTypes.includes(type0) && values.length > 1) {
            return { ok: false, usage: buildUsage(manifest, meta), reason: 'single-value-only' };
        }
        if (hasL && type0 === '@' && values.length > 1) {
            return { ok: false, usage: buildUsage(manifest, meta), reason: 'single-value-only' };
        }

        if (type0 === 'L') {
            const ops = values.filter(v => v.info.kind === 'op');
            const scopes = values.filter(v => v.info.kind === 'scope');
            if (ops.length > 1 || scopes.length > 1 || (ops.length > 0 && scopes.length > 0)) {
                return { ok: false, usage: buildUsage(manifest, meta), reason: 'conflicting-list-args' };
            }
        }

        for (const v of values) {
            const alt = v.alt;
            if (alt.type === '@' && alt.modifier === 'self' && values.length > 1) {
                return { ok: false, usage: buildUsage(manifest, meta), reason: 'self-one-user-only' };
            }
            if (alt.type === '@' && alt.modifier === '2' && values.length !== 2) {
                return { ok: false, usage: buildUsage(manifest, meta), reason: 'exactly-two' };
            }
            if (alt.type === 'N' || alt.type === 'N+') {
                const num = v.info.value;
                if (typeof num !== 'number' || !Number.isFinite(num)) {
                    return { ok: false, usage: buildUsage(manifest, meta), reason: 'invalid-number' };
                }
            }
            if (alt.type === 'N+') {
                const num = v.info.value;
                if (num <= 0) {
                    return { ok: false, usage: buildUsage(manifest, meta), reason: 'must-be-positive' };
                }
                if (alt.modifier !== 'dec' && !Number.isInteger(num)) {
                    return { ok: false, usage: buildUsage(manifest, meta), reason: 'no-decimals' };
                }
            }
        }
    }

    if (extra.length > 0) {
        return { ok: false, usage: buildUsage(manifest, meta), reason: 'extra-tokens' };
    }

    // ── Build args ───────────────────────────────────────────
    const args = {};
    for (let i = 0; i < slots.length; i++) {
        const values = assigned.get(i) || [];
        if (!values.length) continue;

        const groups = {};
        for (const v of values) {
            const t = v.alt.type;
            if (!groups[t]) groups[t] = [];
            groups[t].push(v);
        }

        if (groups['@'] || groups['@+']) {
            args.users = (groups['@'] || groups['@+']).map(v => v.info.value);
            args.user = args.users[0];
        }
        if (groups['D']) args.duration = groups['D'].reduce((s, v) => s + v.info.value, 0);
        if (groups['N+']) { args.number = groups['N+'][0].info.value; args.numberType = 'N+'; }
        else if (groups['N']) { args.number = groups['N'][0].info.value; args.numberType = 'N'; }
        if (groups['T']) args.toggle = groups['T'][0].info.value;
        if (groups['E']) args.enforcer = groups['E'][0].info.value;
        if (groups['C']) { if (!args.choice) args.choice = groups['C'][0].info.value; args.choices = (args.choices || []).concat(groups['C'].map(v => v.info.value)); }
        if (groups['L']) {
            args.listOps = groups['L'].filter(v => v.info.kind === 'op').map(v => v.info.value);
            args.listScopes = groups['L'].filter(v => v.info.kind === 'scope').map(v => v.info.value);
            args.listOp = args.listOps[0] || undefined;
            args.listScope = args.listScopes[0] || undefined;
        }
        if (groups['O']) {
            args.open = groups['O'].map(v => v.info.value).join(' ');
            const mod = groups['O'][0].alt.modifier;
            const m = mod && mod.match(/^(\d+)(?:-(\d+))?$/);
            if (m) {
                args.parts = args.open.split('|').map(x => x.trim());
                const min = Number(m[1]), max = Number(m[2] || m[1]);
                if (args.parts.length < min || args.parts.length > max || args.parts.slice(0,min).some(x=>!x)) {
                    return { ok:false, usage:buildUsage(manifest,meta), reason:'invalid-parts' };
                }
            }
        }
        if (groups['MS']) {
            args.mediaSet = {
                action: 'set',
                quoted: ctx.quotedMessage,
                mediaType: quotedType(ctx.quotedMessage)
            };
            args.quoted = ctx.quotedMessage;
            args.quotedType = 'MS';
            args.choice = 'set';
        }
                if (groups['PX']) args.prefix = groups['PX'][0].info.value;
        if (groups['ST']) args.shortText = groups['ST'][0].info.value;

        for (const qT of Q_TYPES) {
            if (groups[qT]) {
                args.quoted = groups[qT][0].info.value;
                args.quotedType = qT;
                break;
            }
        }

        if (groups['U']) args.url = groups['U'][0].info.value;
        if (groups['UCh']) args.url = groups['UCh'][0].info.value;
        if (groups['UYt']) args.url = groups['UYt'][0].info.value;
        if (groups['UTt']) args.url = groups['UTt'][0].info.value; if (groups['UFb']) args.url = groups['UFb'][0].info.value;
        if (groups['UTg']) args.url = groups['UTg'][0].info.value;
        if (groups['PN']) { args.target = groups['PN'][0].info.value; args.targetType = 'user'; }
        if (groups['In']) { args.target = groups['In'][0].info.value; args.targetType = 'newsletter'; }
        if (groups['Il']) { args.target = groups['Il'][0].info.value; args.targetType = 'lid'; }
        if (groups['Ij']) { args.target = groups['Ij'][0].info.value; args.targetType = 'jid'; }
        if (groups['Ic']) { args.target = groups['Ic'][0].info.value; args.targetType = 'chat'; }
    }

    if (!Array.isArray(args.users)) args.users = [];
    if (args.user === undefined) args.user = args.users[0] || null;

    return { ok: true, args, meta };
}

module.exports = {
    dispatch, parseInputs, parsePhone, parseUrl, parseDuration,
    buildUsage, extractMentionedJids, extractQuotedSender, channelCodeFromUrl,
    extractQuotedMessage, extractQuotedText, quotedType, quotedTypeToQ,
    extractRawText, unwrapMessage, pickJid, isSettableQuoted ,parseShortText, parsePrefix, parseLanguage
};
