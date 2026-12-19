'use strict';
const fs = require('fs');
const path = require('path');
const err = code => ({ type: 'TXT', quoted: true, code });
const isAdmin = require('./isAdmin');
const masterStore = require('./lightweight_store');
const tenant = require('./tenant');
const { getStrings, chatLocale } = require('./strings');
const { renderCaption } = require('./output');

const num = j => String(j).split('@')[0];
const list = us => us.map(u => '• @' + num(u)).join('\n');

async function promoteCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const users = args.users || [];
    if (!users.length) return err('MENTION_PROMOTE');
    try {
        await sock.groupParticipantsUpdate(chatId, users, 'promote');
        return { type: 'TXT', code: 'PROMOTED', mentions: [...users, senderId],
            data: { plural: users.length > 1 ? 's' : '', userList: list(users), by: '@' + num(senderId), date: new Date().toLocaleString(meta && meta.locale) } };
    } catch (e) { console.error(e); return err('PROMOTE_FAILED'); }
}
promoteCommand.manifest = { name: 'promote', category:'admin', aliases: [], inputs: '@+', scope: 'group', description: 'Promote to admin' };

async function demoteCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const users = args.users || [];
    if (!users.length) return err('MENTION_DEMOTE');
    try {
        await sock.groupParticipantsUpdate(chatId, users, 'demote');
        return { type: 'TXT', code: 'DEMOTED', mentions: [...users, senderId],
            data: { plural: users.length > 1 ? 's' : '', userList: list(users), by: '@' + num(senderId), date: new Date().toLocaleString(meta && meta.locale) } };
    } catch (e) { console.error(e); return err('DEMOTE_FAILED'); }
}
demoteCommand.manifest = { name: 'demote', category:'admin', aliases: [], inputs: '@+', scope: 'group', description: 'Demote from admin' };

function event(kind) {
    return async function (sock, groupId, participants, author) {
        try {
            if (!Array.isArray(participants) || !participants.length) return;
            const ids = participants.map(j => typeof j === 'string' ? j : (j.id || String(j)));
            const mentions = [...ids];
            const locale = chatLocale(groupId);
            const MESSAGES = getStrings(locale).MESSAGES;
            let by = MESSAGES.SYSTEM;
            if (author && author.length) {
                const a = typeof author === 'string' ? author : (author.id || String(author));
                by = '@' + num(a); mentions.push(a);
            }
            const code = kind === 'PROMOTION' ? 'PROMOTED' : 'DEMOTED';
            const { text } = renderCaption(MESSAGES[code], {
                plural: ids.length > 1 ? 's' : '',
                userList: list(ids), by,
                date: new Date().toLocaleString(locale)
            }, { messages: MESSAGES });
            await sock.sendMessage(groupId, { text, mentions });
        } catch (e) { console.error(e); }
    };
}
const handlePromotionEvent = event('PROMOTION');
const handleDemotionEvent = event('DEMOTION');

async function deleteCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    try {
        const { isSenderAdmin, isBotAdmin } = await isAdmin(sock, chatId, senderId);
        if (!isBotAdmin) return err('BOT_ADMIN_DELETE');
        if (!isSenderAdmin) return err('ONLY_ADMIN_DELETE');
        let count = args.number ? Math.min(args.number, 50) : null;
        const ctx = message.message?.extendedTextMessage?.contextInfo || {};
        const replied = ctx.participant || null, repliedId = ctx.stanzaId || null;
        const mentioned = (mentionedJids && mentionedJids[0]) || null;
        if (count === null && (replied || mentioned)) count = 1;
        if (count === null) return { type: 'TXT', quoted: true, code: 'DELETE_USAGE', data: { prefix: meta ? meta.prefixUsed : '.' } };
        const target = (replied && repliedId) ? replied : mentioned;
        const store = tenant.current()?.store || masterStore;
        const msgs = Array.isArray(store.messages[chatId]) ? store.messages[chatId] : [];
        const seen = new Set(), items = [];
        const push = m => { seen.add(m.key.id);
            items.push({ type: 'DEL', delay: 300, key: { remoteJid: chatId, fromMe: false, id: m.key.id, participant: m.key.participant || target } }); };
        if (!target) {
            for (let i = msgs.length - 1; i >= 0 && items.length < count; i--) {
                const m = msgs[i];
                if (!seen.has(m.key.id) && !m.message?.protocolMessage && !m.key.fromMe && m.key.id !== message.key.id) push(m);
            }
        } else {
            if (repliedId) {
                const found = msgs.find(m => m.key.id === repliedId && (m.key.participant || m.key.remoteJid) === target);
                if (found) push(found);
                else { items.push({ type: 'DEL', delay: 0, key: { remoteJid: chatId, fromMe: false, id: repliedId, participant: replied } }); count = Math.max(0, count - 1); }
            }
            for (let i = msgs.length - 1; i >= 0 && items.length < count; i--) {
                const m = msgs[i];
                if ((m.key.participant || m.key.remoteJid) === target && !seen.has(m.key.id) && !m.message?.protocolMessage) push(m);
            }
        }
        if (!items.length) return err(target ? 'DELETE_NONE_USER' : 'DELETE_NONE_GROUP');
        return { type: 'SEQ', items };
    } catch (e) { console.error(e); return err('DELETE_FAILED'); }
}
deleteCommand.manifest = { name: 'delete', category:'admin', aliases: ['del'], inputs: 'N? @?', scope: 'group', description: 'Delete messages' };

const configManager = require('./configManager');
async function warnCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const metadata = await sock.groupMetadata(chatId).catch(() => null);
    const user = args.user;
    if (!user) return err('MENTION_WARN');
    if (user === sock.user.id.split(':')[0] + '@s.whatsapp.net') return err('CANT_WARN_BOT');
    if (user === senderId) return err('CANT_WARN_SELF');
    if (metadata?.participants.find(p => p.id === user)?.admin != null) return err('CANT_WARN_ADMIN');
    try {
        const warnings = configManager.getJson('data/warnings.json', {});
        warnings[chatId] = warnings[chatId] || {};
        warnings[chatId][user] = (warnings[chatId][user] || 0) + 1;
        const count = warnings[chatId][user];
        const items = [{ type: 'TXT', quoted: true, code: 'WARNED', mentions: [user, senderId],
            data: { user: num(user), count, sender: num(senderId), date: new Date().toLocaleString(meta && meta.locale) } }];
        if (count >= 3) {
            await sock.groupParticipantsUpdate(chatId, [user], 'remove');
            delete warnings[chatId][user];
            items.push({ type: 'TXT', code: 'AUTO_KICK', mentions: [user], data: { user: num(user) } });
        }
        configManager.setJson('data/warnings.json', warnings);
        return { type: 'SEQ', items };
    } catch (e) { console.error(e); return err('WARN_FAILED'); }
}
warnCommand.manifest = { name: 'warn', category:'admin', aliases: [], inputs: '@', scope: 'group', description: 'Warn a user' };

module.exports = { promoteCommand, demoteCommand, deleteCommand, warnCommand, handlePromotionEvent, handleDemotionEvent };
