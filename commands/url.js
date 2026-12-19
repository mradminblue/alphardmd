'use strict';
const fs = require('fs');
const path = require('path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { UploadFileUgu, TelegraPh } = require('../lib/uploader');
const { uploadImage } = require('../lib/uploadImage');

async function getMedia(m) {
    if (!m) return null;
    const dl = async (msg, type) => {
        const stream = await downloadContentFromMessage(msg, type);
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        return Buffer.concat(chunks);
    };
    if (m.imageMessage) return { buffer: await dl(m.imageMessage, 'image'), ext: '.jpg' };
    if (m.videoMessage) return { buffer: await dl(m.videoMessage, 'video'), ext: '.mp4' };
    if (m.audioMessage) return { buffer: await dl(m.audioMessage, 'audio'), ext: '.mp3' };
    if (m.documentMessage) return { buffer: await dl(m.documentMessage, 'document'), ext: path.extname(m.documentMessage.fileName || '') || '.bin' };
    if (m.stickerMessage) return { buffer: await dl(m.stickerMessage, 'sticker'), ext: '.webp' };
    return null;
}

async function urlCommand(sock, chatId, senderId, message, args) {
    let tempPath = null;
    try {
        const media = await getMedia(message.message) || await getMedia(args.quoted);
        if (!media) return { type: 'TXT', code: 'URL_HINT', quoted: true };
        const tempDir = path.join(__dirname, '../temp');
        fs.mkdirSync(tempDir, { recursive: true });
        tempPath = path.join(tempDir, Date.now() + media.ext);
        fs.writeFileSync(tempPath, media.buffer);
        let url = '';
        const ugu = async () => { const r = await UploadFileUgu(tempPath); return typeof r === 'string' ? r : (r.url || r.url_full || ''); };
        if (['.jpg', '.png', '.webp', '.jpeg'].includes(media.ext))
            url = await TelegraPh(tempPath).catch(() => '');
        if (!url) url = await ugu().catch(() => '');
        if (!url) url = await uploadImage(media.buffer).catch(() => '');
        if (!url) throw new Error('all uploaders failed');
        return { type: 'TXT', code: 'MEDIA_URL', data: { url }, quoted: true };
    } catch (e) {
        console.error('[url] failed:', e?.message || e);
        return { type: 'ERR', code: 'FUN_TEXT_FAILED', data: { thing: 'THING_MEDIA_URL' }, quoted: true };
    } finally {
        if (tempPath) setTimeout(() => fs.unlink(tempPath, () => {}), 2000);
    }
}
urlCommand.manifest = { name: 'url', category:'sticker', aliases: [], inputs: 'Q?', description: 'Upload media and get a URL' };
module.exports = urlCommand;
module.exports.urlCommand = urlCommand;
module.exports.default = urlCommand;
