// lib/groupEvents.js - ONE brain for welcome + goodbye - commands are tiny wrappers
const isAdmin = require('./isAdmin');
const { isSudo, addWelcome, delWelcome, isWelcomeOn, getWelcome, addGoodbye, delGoodBye, isGoodByeOn, getGoodbye } = require('./index');
const { channelInfo } = require('./messageConfig');
const fetch = require('node-fetch');
const { tChat, getStrings, chatLocale } = require('./strings');

// ── Template parsing - {user} {group} {desc} {description} ──
// {desc} and {description} both work, same value
function parseTemplate(template, { displayName, user, group, description, memberCount, chatId }) {
    if (!template) return template;
    const now = new Date();
    const timeString = now.toLocaleString(chatLocale(chatId), { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    return template
        .replace(/{user}/g, `@${displayName || user}`)
        .replace(/{group}/g, group || '')
        .replace(/{desc(?:ription)?}/g, description || tChat(chatId, 'NO_DESCRIPTION'))
        .replace(/{count}/g, String(memberCount ?? ''))
        .replace(/{time}/g, timeString);
}

function getConfig(type) {
    if (type === 'goodbye') {
        return {
            label: 'Goodbye', cmd: 'goodbye',
            isOn: isGoodByeOn, get: getGoodbye, add: addGoodbye, del: delGoodBye,
            defaultOnKey: 'GOODBYE_DEFAULT',
            imgType: 'leave', imgStyle: 'gaming1', imgColor: 'red'
        };
    }
    return {
        label: 'Welcome', cmd: 'welcome',
        isOn: isWelcomeOn, get: getWelcome, add: addWelcome, del: delWelcome,
        defaultOnKey: 'WELCOME_DEFAULT',
        imgType: 'join', imgStyle: 'gaming3', imgColor: 'green'
    };
}

// ── COMMAND: .welcome / .goodbye on/off/set ──
// Only admins / sudo / owner can turn on. Bot admin NOT required - bot can save even if not admin.
async function handleCommand(sock, chatId, senderId, message, args, type, meta) {
    const cfg = getConfig(type);
    const px = meta ? (meta.prefixUsed || '') : '.';
    const invoked = (meta && meta.aliasUsed) || type;
    let canReply = true;
    const metadata = await sock.groupMetadata(chatId).catch(() => null);
    if (metadata?.announce === true) {
        const { isBotAdmin } = await isAdmin(sock, chatId, senderId).catch(() => ({ isBotAdmin: false }));
        if (!isBotAdmin) canReply = false;
    }
    const reply = (code, data) => canReply
        ? { type: 'TXT', quoted: true, code, data: { command: invoked, cmd: invoked, prefix: px, ...(data || {}) } }
        : null;
    const parts = String(args.free || '').trim().split(/\s+/).filter(Boolean);
    const sub = (parts[0] || '').toLowerCase();
    const customMessage = parts.slice(1).join(' ').trim();
    if (!sub) return reply(type === 'goodbye' ? 'GOODBYE_HELP' : 'WELCOME_HELP');
    const enLex = getStrings('en').LEXICON;
    const locLex = getStrings(meta && meta.locale).LEXICON;
    const onWords = [...enLex.T.true, ...locLex.T.true];
    const offWords = [...enLex.T.false, ...locLex.T.false];
    const setWords = [...enLex.MS, ...locLex.MS];
    if (onWords.includes(sub)) {
        if (await cfg.isOn(chatId)) return reply('STATE_ALREADY', { state: tChat(chatId, 'STATE_ON') });
        await cfg.add(chatId, true, getStrings(meta && meta.locale).MESSAGES[cfg.defaultOnKey]);
        return reply('STATE_CHANGED', { state: tChat(chatId, 'STATE_ON') });
    }
    if (offWords.includes(sub)) {
        if (!(await cfg.isOn(chatId))) return reply('STATE_ALREADY', { state: tChat(chatId, 'STATE_OFF') });
        await cfg.del(chatId);
        return reply('STATE_CHANGED', { state: tChat(chatId, 'STATE_OFF') });
    }
    if (setWords.includes(sub)) {
        if (!customMessage) return reply(type === 'goodbye' ? 'GOODBYE_HELP' : 'WELCOME_HELP');
        await cfg.add(chatId, true, customMessage);
        return reply('ADDED', { target: tChat(chatId, 'TARGET_CUSTOM_MESSAGE') });
    }
    return reply(type === 'goodbye' ? 'GOODBYE_HELP' : 'WELCOME_HELP');
}

// ── EVENTS: join / leave ──
async function sendEvent(sock, id, participants, type) {
    const cfg = getConfig(type);
    if (!(await cfg.isOn(id))) return;
    const customMessage = await cfg.get(id);
    const groupMetadata = await sock.groupMetadata(id);
    const groupName = groupMetadata.subject;
    const groupDesc = groupMetadata.desc || tChat(id, 'NO_DESCRIPTION');

    for (const participant of participants) {
        try {
            const participantString = typeof participant === 'string' ? participant : (participant.id || participant.toString());
            const user = participantString.split('@')[0];
            let displayName = user;
            try {
                const contact = await sock.getBusinessProfile(participantString);
                if (contact && contact.name) displayName = contact.name;
                else {
                    const p = groupMetadata.participants.find(x => x.id === participantString);
                    if (p && p.name) displayName = p.name;
                }
            } catch {}

            let finalMessage;
            if (customMessage) {
                finalMessage = parseTemplate(customMessage, { displayName, user, group: groupName, description: groupDesc, memberCount: groupMetadata.participants.length, chatId: id });
            } else if (type === 'welcome') {
                const now = new Date();
                const timeString = now.toLocaleString(chatLocale(id), { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
                finalMessage = tChat(id, 'WELCOME_CARD', { user: displayName, count: groupMetadata.participants.length, time: timeString, group: groupName });
            } else {
                finalMessage = tChat(id, 'GOODBYE_FALLBACK', { user: displayName });
            }

            try {
                let profilePicUrl = `https://img.pyrocdn.com/dbKUgahg.png`;
                try {
                    const pic = await sock.profilePictureUrl(participantString, 'image');
                    if (pic) profilePicUrl = pic;
                } catch {}
                const apiUrl = `https://api.some-random-api.com/welcome/img/2/${cfg.imgStyle}?type=${cfg.imgType}&textcolor=${cfg.imgColor}&username=${encodeURIComponent(displayName)}&guildName=${encodeURIComponent(groupName)}&memberCount=${groupMetadata.participants.length}&avatar=${encodeURIComponent(profilePicUrl)}`;
                const response = await fetch(apiUrl);
                if (response.ok) {
                    const imageBuffer = await response.buffer();
                    await sock.sendMessage(id, { image: imageBuffer, caption: finalMessage, mentions: [participantString], ...channelInfo });
                    continue;
                }
            } catch { console.log('Image generation failed, falling back to text'); }

            await sock.sendMessage(id, { text: finalMessage, mentions: [participantString], ...channelInfo });
        } catch (e) {
            console.error(`Error sending ${type} message:`, e);
            const participantString = typeof participant === 'string' ? participant : (participant.id || participant.toString());
            const user = participantString.split('@')[0];
            let fallback = customMessage ? parseTemplate(customMessage, { displayName: user, user, group: groupName, description: groupDesc, memberCount: groupMetadata.participants.length, chatId: id }) : (type === 'welcome' ? tChat(id, 'WELCOME_DEFAULT', { user: '@' + user, group: groupName }) : tChat(id, 'GOODBYE_FALLBACK', { user }));
            await sock.sendMessage(id, { text: fallback, mentions: [participantString], ...channelInfo });
        }
    }
}

async function handleJoinEvent(sock, id, participants) { return sendEvent(sock, id, participants, 'welcome'); }
async function handleLeaveEvent(sock, id, participants) { return sendEvent(sock, id, participants, 'goodbye'); }

module.exports = { handleCommand, handleJoinEvent, handleLeaveEvent, parseTemplate };
