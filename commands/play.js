// commands/play.js — source of truth, migrated to dual engine
// Worker: state only (search, download, convert). Returns reports.
// Wrappers: playCommand (audio) + play2Command (document). Song via alias, song2 via alias.

const axios = require('axios');
const yts = require('yt-search');
const { toAudio } = require('../lib/converter');

const AXIOS_DEFAULTS = {
    timeout: 60000,
    headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*'
    }
};

async function tryRequest(getter, attempts = 2) {
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt++) {
        try { return await getter(); } catch (err) {
            lastError = err;
            if (attempt < attempts) await new Promise(r => setTimeout(r, 1000 * attempt));
        }
    }
    throw lastError;
}

// ── CHANNELS ────────────────────────────────────────────────
async function getWolvarexMp3(youtubeUrl) {
    const base = (global.APIs && global.APIs.wolvarex) || 'https://apix.wolvarex.com';
    const key = (global.APIKeys && global.APIKeys[base]) || (global.APIKeys && global.APIKeys['https://apix.wolvarex.com']) || '';
    const apiUrl = `${base}/api/music/ytmp3-download?url=${encodeURIComponent(youtubeUrl)}&bitrate=256&provider=ytmp3&key=${key}`;
    const res = await tryRequest(() => axios.get(apiUrl, AXIOS_DEFAULTS));
    if (res?.data?.success && res?.data?.downloadURL) return { download: res.data.downloadURL, title: res.data.title };
    throw new Error('Wolvarex ytmp3 returned no downloadURL');
}

async function getFaaMp3(youtubeUrl) {
    const base = (global.APIs && global.APIs.faa) || 'https://api-faa.my.id';
    const apiUrl = `${base}/faa/ytmp3?url=${encodeURIComponent(youtubeUrl)}`;
    const res = await tryRequest(() => axios.get(apiUrl, AXIOS_DEFAULTS));
    if (res?.data?.status && res?.data?.result?.mp3) return {
        download: res.data.result.mp3,
        title: res.data.result.title,
        thumbnail: res.data.result.thumbnail
    };
    throw new Error('Faa ytmp3 returned no mp3');
}

const CHANNELS = [
    { name: 'Wolvarex', method: getWolvarexMp3 },
    { name: 'Faa', method: getFaaMp3 }
];

function cleanFileName(title) {
    let n = String(title || 'song').replace(/[<>:"/\\|?*\x00-\x1F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!n) n = 'song';
    return n + '.mp3';
}

// ── CORE ────────────────────────────────────────────────────
async function audioCommand(sock, chatId, senderId, message, args, mentionedJids, opts = {}, meta) {
    const showThumbnail = opts.showThumbnail !== false;
    const label = opts.label || 'song';
    const asDocument = opts.asDocument === true;

    const query = Array.isArray(args)
        ? args.join(' ').trim()
        : (args?.url || args?.open || '');

    if (!query) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { command: label, error: 'NO_SONG_INPUT' },
            quoted: true
        };
    }

    const isYtUrl = !!args?.url || /(?:youtube\.com|youtu\.be)\//.test(query);

    try {
        await meta.react('SEARCH');

        let video;
        if (isYtUrl) {
            video = { url: query, title: 'YouTube Audio', thumbnail: undefined, timestamp: '' };
            try {
                const id = query.match(/(?:youtu\.be\/|v=|shorts\/)([a-zA-Z0-9_-]{11})/)?.[1];
                if (id) {
                    const info = await yts({ videoId: id });
                    if (info?.title) video.title = info.title;
                    if (info?.thumbnail) video.thumbnail = info.thumbnail;
                    if (info?.timestamp) video.timestamp = info.timestamp;
                }
            } catch {}
        } else {
            const search = await yts(query);
            if (!search?.videos?.length) {
                return { type: 'TXT', code: 'NOT_FOUND', data: { query }, quoted: true };
            }
            video = search.videos[0];
        }

        await meta.react('DOWNLOAD');

        let audioData, audioBuffer, downloadSuccess = false;
        for (const ch of CHANNELS) {
            try {
                audioData = await ch.method(video.url);
                const audioUrl = audioData.download;
                if (!audioUrl) continue;
                try {
                    const r = await axios.get(audioUrl, {
                        responseType: 'arraybuffer',
                        timeout: 90000,
                        maxContentLength: Infinity,
                        maxBodyLength: Infinity,
                        decompress: true,
                        validateStatus: s => s >= 200 && s < 400,
                        headers: {
                            'User-Agent': AXIOS_DEFAULTS.headers['User-Agent'],
                            'Accept': '*/*',
                            'Accept-Encoding': 'identity'
                        }
                    });
                    audioBuffer = Buffer.from(r.data);
                    if (audioBuffer?.length > 0) { downloadSuccess = true; break; }
                } catch (downloadErr) {
                    if ((downloadErr.response?.status || downloadErr.status) === 451) continue;
                    try {
                        const r = await axios.get(audioUrl, {
                            responseType: 'stream',
                            timeout: 90000,
                            maxContentLength: Infinity,
                            maxBodyLength: Infinity,
                            validateStatus: s => s >= 200 && s < 400,
                            headers: {
                                'User-Agent': AXIOS_DEFAULTS.headers['User-Agent'],
                                'Accept': '*/*',
                                'Accept-Encoding': 'identity'
                            }
                        });
                        const chunks = [];
                        await new Promise((resolve, reject) => {
                            r.data.on('data', c => chunks.push(c));
                            r.data.on('end', resolve);
                            r.data.on('error', reject);
                        });
                        audioBuffer = Buffer.concat(chunks);
                        if (audioBuffer?.length > 0) { downloadSuccess = true; break; }
                    } catch { continue; }
                }
            } catch (apiErr) {
                console.log(`${ch.name} API failed:`, apiErr.message);
                continue;
            }
        }

        if (!downloadSuccess || !audioBuffer) throw new Error('All download sources failed.');

        const asciiSig = audioBuffer.slice(4, 8).toString('ascii');
        let fileExtension = 'mp3', detectedFormat = 'MP3';
        if (asciiSig === 'ftyp' || audioBuffer.slice(0, 3).toString('hex').startsWith('000000')) { fileExtension = 'm4a'; detectedFormat = 'M4A/MP4'; }
        else if (audioBuffer.toString('ascii', 0, 3) === 'ID3' || (audioBuffer[0] === 0xFF && (audioBuffer[1] & 0xE0) === 0xE0)) { fileExtension = 'mp3'; detectedFormat = 'MP3'; }
        else if (audioBuffer.toString('ascii', 0, 4) === 'OggS') { fileExtension = 'ogg'; detectedFormat = 'OGG/Opus'; }
        else if (audioBuffer.toString('ascii', 0, 4) === 'RIFF') { fileExtension = 'wav'; detectedFormat = 'WAV'; }
        else { fileExtension = 'm4a'; detectedFormat = 'Unknown (defaulting to M4A)'; }

        let finalBuffer = audioBuffer;
        if (fileExtension !== 'mp3') {
            await meta.react('PROCESS_MEDIA');
            try {
                finalBuffer = await toAudio(audioBuffer, fileExtension);
                if (!finalBuffer || finalBuffer.length === 0) throw new Error('Conversion returned empty buffer');
            } catch (convErr) {
                throw new Error(`Failed to convert ${detectedFormat} to MP3: ${convErr.message}`);
            }
        }

        const fileName = cleanFileName(audioData.title || video.title || 'song');

        await meta.react('UPLOAD');

        const audioItem = asDocument
            ? { type: 'DOC', buffer: finalBuffer, mimetype: 'audio/mpeg', fileName, caption: 'PLAY_DOC_CAPTION', data: { title: fileName.replace('.mp3', '') }, quoted: true }
            : { type: 'AUD', buffer: finalBuffer, mimetype: 'audio/mpeg', fileName, ptt: false, quoted: true };

        const items = [];
        if (showThumbnail && video.thumbnail) {
            items.push({
                type: 'IMG',
                url: video.thumbnail,
                caption: 'PLAY_THUMB', data: { title: video.title, timestamp: video.timestamp || '' },
                quoted: true
            });
        }
        items.push(audioItem);

        return { type: 'SEQ', delay: 500, items, stopOnError: false };
    } catch (err) {
        console.error(`[${label}] error:`, err);
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { command: label, error: err.message || String(err) },
            quoted: true
        };
    }
}

// ── WRAPPER 1: play (audio) ─────────────────────────────────
async function playCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return audioCommand(sock, chatId, senderId, message, args, mentionedJids, {
        showThumbnail: true,
        label: 'play',
        asDocument: false
    }, meta);
}

playCommand.manifest = {
    name: 'play', category:'downloader',
    aliases: ['song'],
    inputs: 'O|UYt',
    description: 'Download and send audio from YouTube'
};

// ── WRAPPER 2: play2 (document) ─────────────────────────────
async function play2Command(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return audioCommand(sock, chatId, senderId, message, args, mentionedJids, {
        showThumbnail: true,
        label: 'play2',
        asDocument: true
    }, meta);
}

play2Command.manifest = {
    name: 'play2', category:'downloader',
    aliases: ['song2'],
    inputs: 'O|UYt',
    description: 'Download and send audio as document'
};

module.exports = playCommand;
module.exports.playCommand = playCommand;
module.exports.play2Command = play2Command;
module.exports.audioCommand = audioCommand;
module.exports.default = playCommand;
module.exports.CHANNELS = CHANNELS;