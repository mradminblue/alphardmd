'use strict';
const fs = require('fs');
const isOwner = require('./isOwner');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

async function download(msg, kind) {
    const stream = await downloadContentFromMessage(msg, kind);
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    return Buffer.concat(chunks);
}

async function relay(message, text, mentions, fallback) {
    const q = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (q?.imageMessage)
        return { type: 'IMG', buffer: await download(q.imageMessage, 'image'),
            caption: text || q.imageMessage.caption || '', mentions };
    if (q?.videoMessage)
        return { type: 'VID', buffer: await download(q.videoMessage, 'video'),
            caption: text || q.videoMessage.caption || '', mentions };
    if (q?.conversation || q?.extendedTextMessage)
        return { type: 'TXT', text: q.conversation || q.extendedTextMessage.text, mentions };
    if (q?.documentMessage)
        return { type: 'DOC', buffer: await download(q.documentMessage, 'document'),
            fileName: q.documentMessage.fileName, caption: text || '', mentions };
    if (q) return null;
    return { type: 'TXT', text: text || fallback, mentions };
}

async function tagCommand(sock, chatId, senderId, message, args) {
    const allowed = message.key.fromMe || await isOwner(senderId, sock, chatId);
    if (!allowed) {
        const p = './assets/sticktag.webp';
        return fs.existsSync(p) ? { type: 'STK', buffer: fs.readFileSync(p), quoted: true } : null;
    }
    const metadata = await sock.groupMetadata(chatId);
    const mentions = metadata.participants.map(p => p.id);
    return relay(message, (args.free || '').trim(), mentions, 'Tagged message');
}
tagCommand.manifest = { name: 'tag', category:'admin', aliases: [], inputs: 'F?', scope: 'group', description: 'Tag all members' };

async function hidetagCommand(sock, chatId, senderId, message, args) {
    const metadata = await sock.groupMetadata(chatId);
    const mentions = (metadata.participants || []).filter(p => !p.admin).map(p => p.id);
    return relay(message, (args.free || '').trim(), mentions, 'Tagged members (excluding admins).');
}
hidetagCommand.manifest = { name: 'hidetag', category:'admin', aliases: [], inputs: 'F?', scope: 'group', description: 'Tag non-admins silently' };

module.exports = { tagCommand, hidetagCommand };
