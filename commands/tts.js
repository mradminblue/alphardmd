'use strict';
const gTTS = require('gtts');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

async function ttsCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const text = args.free;
    const lang = args.lang || 'en';
    if (text.length > 500) {
        return { type: 'ERR', code: 'ERROR_IN_COMMAND',
            data: { error: 'TTS_TOO_LONG' }, quoted: true };
    }
    const dir = path.join(__dirname, '..', 'assets');
    await fs.promises.mkdir(dir, { recursive: true });
    const filePath = path.join(dir, `tts-${crypto.randomUUID()}.mp3`);
    try {
        await new Promise((resolve, reject) =>
            new gTTS(text, lang).save(filePath, err => err ? reject(err) : resolve()));
        const buffer = await fs.promises.readFile(filePath);
        if (!buffer.length) throw new Error('TTS file not created');
        return { type: 'AUD', buffer, mimetype: 'audio/mpeg', ptt: true, quoted: true };
    } catch (err) {
        console.error('[tts] failed:', err?.message || err);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND',
            data: { error: 'TTS_FAILED' }, quoted: true };
    } finally {
        await fs.promises.unlink(filePath).catch(() => {});
    }
}
ttsCommand.manifest = { name: 'tts', category:'general', aliases: [], inputs: 'LG? F', description: 'Text to speech' };
module.exports = ttsCommand;
module.exports.default = ttsCommand;
