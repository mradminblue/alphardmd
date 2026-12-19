'use strict';
const fs = require('fs');
const { tmpdir } = require('os');
const Crypto = require('crypto');
const ff = require('fluent-ffmpeg');
let sharp = null;
try { sharp = require('sharp'); } catch (_) { sharp = null; }
const webp = require('node-webpmux');
const path = require('path');

const tmp = ext => path.join(tmpdir(), `${Crypto.randomBytes(6).readUIntLE(0, 6).toString(36)}.${ext}`);

function vf(crop) {
    return crop
        ? "crop='min(iw,ih)':'min(iw,ih)',scale=512:512,fps=15,format=rgba"
        : "scale=512:512:force_original_aspect_ratio=decrease,fps=15,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000";
}

async function convert(media, inExt, crop, extra) {
    const tmpFileOut = tmp('webp'), tmpFileIn = tmp(inExt);
    fs.writeFileSync(tmpFileIn, media);
    try {
        await new Promise((resolve, reject) => {
            ff(tmpFileIn).on('error', reject).on('end', () => resolve(true))
                .addOutputOptions(['-vcodec', 'libwebp', '-vf', vf(crop),
                    '-loop', '0', '-preset', 'default', '-an', '-vsync', '0',
                    '-pix_fmt', 'yuva420p', '-quality', '75', '-compression_level', '6', ...(extra || [])])
                .toFormat('webp').save(tmpFileOut);
        });
        return fs.readFileSync(tmpFileOut);
    } finally {
        try { fs.unlinkSync(tmpFileOut); } catch (_) {}
        try { fs.unlinkSync(tmpFileIn); } catch (_) {}
    }
}

async function imageToWebp(media, opts) { return convert(media, 'jpg', opts && opts.crop); }
async function videoToWebp(media, opts) {
    return convert(media, 'mp4', opts && opts.crop, ['-ss', '00:00:00', '-t', (opts && opts.crop) ? '00:00:03' : '00:00:05']);
}

// EXIF onto already-webp buffer, returns buffer
async function writeExifWebp(webpBuf, metadata) {
    metadata = metadata || {};
    if (!metadata.packname && !metadata.author) return webpBuf;
    const img = new webp.Image();
    await img.load(webpBuf);
    const json = {
        'sticker-pack-id': Crypto.randomBytes(32).toString('hex'),
        'sticker-pack-name': metadata.packname || '',
        'sticker-pack-publisher': metadata.author || '',
        'emojis': metadata.categories || metadata.emojis || ['🤖']
    };
    const exifAttr = Buffer.from([0x49,0x49,0x2A,0x00,0x08,0x00,0x00,0x00,0x01,0x00,0x41,0x57,0x07,0x00,0x00,0x00,0x00,0x00,0x16,0x00,0x00,0x00]);
    const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8');
    const exif = Buffer.concat([exifAttr, jsonBuff]);
    exif.writeUIntLE(jsonBuff.length, 14, 4);
    img.exif = exif;
    return await img.save(null);
}

// Legacy: convert + exif, returns file path (stickertelegram)
async function writeExifImg(media, metadata) {
    const out = tmp('webp');
    fs.writeFileSync(out, await writeExifWebp(await imageToWebp(media), metadata || {}));
    return out;
}
async function writeExifVid(media, metadata) {
    const out = tmp('webp');
    fs.writeFileSync(out, await writeExifWebp(await videoToWebp(media), metadata || {}));
    return out;
}
async function writeExif(media, metadata) {
    const wMedia = /webp/.test(media.mimetype) ? media.data
        : /image/.test(media.mimetype) ? await imageToWebp(media.data)
        : /video/.test(media.mimetype) ? await videoToWebp(media.data) : '';
    const out = tmp('webp');
    fs.writeFileSync(out, await writeExifWebp(wMedia, metadata || {}));
    return out;
}


async function animatedWebpToMp4(media) {
    const tmpFileOut = tmp('mp4'), tmpFileIn = tmp('webp');
    fs.writeFileSync(tmpFileIn, media);
    try {
        await new Promise((resolve, reject) => {
            ff(tmpFileIn).on('error', reject).on('end', () => resolve(true))
                .addOutputOptions(['-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white,format=yuv420p',
                    '-c:v', 'libx264', '-movflags', '+faststart', '-an'])
                .toFormat('mp4').save(tmpFileOut);
        });
        return fs.readFileSync(tmpFileOut);
    } finally {
        try { fs.unlinkSync(tmpFileOut); } catch (_) {}
        try { fs.unlinkSync(tmpFileIn); } catch (_) {}
    }
}

async function webpToPng(media) {
    if (sharp) {
        try { return await sharp(media).png().toBuffer(); } catch (_) {}
    }
    const tmpFileOut = tmp('png'), tmpFileIn = tmp('webp');
    fs.writeFileSync(tmpFileIn, media);
    try {
        await new Promise((resolve, reject) => {
            ff(tmpFileIn).on('error', reject).on('end', () => resolve(true))
                .frames(1).toFormat('png').save(tmpFileOut);
        });
        return fs.readFileSync(tmpFileOut);
    } finally {
        try { fs.unlinkSync(tmpFileOut); } catch (_) {}
        try { fs.unlinkSync(tmpFileIn); } catch (_) {}
    }
}

module.exports = { webpToPng, animatedWebpToMp4, imageToWebp, videoToWebp, writeExifImg, writeExifVid, writeExif, writeExifWebp };
