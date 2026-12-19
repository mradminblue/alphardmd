// commands/video.js — source of truth, migrated to dual engine
// Worker: state only (search, download, send). Returns reports.
// Wrappers: videoCommand (video) + video2Command (document). song/ytmp4 aliases via aliases.js.

const axios = require('axios');
const yts = require('yt-search');

const AXIOS_DEFAULTS = {
    timeout: 60000,
    headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*'
    }
};

async function tryRequest(getter, attempts = 3) {
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt++) {
        try { return await getter(); } catch (err) {
            lastError = err;
            if (attempt < attempts) await new Promise(r => setTimeout(r, 1000 * attempt));
        }
    }
    throw lastError;
}

function getBotName() {
    if (global.configManager && global.configManager.get) {
        return global.configManager.get('botName') || 'DACH XMD LITE';
    }
    return 'DACH XMD LITE';
}

// ── CHANNELS ────────────────────────────────────────────────
async function getWolvarexVideoByUrl(youtubeUrl) {
    const base = (global.APIs && global.APIs.wolvarex) || 'https://apix.wolvarex.com';
    const key = (global.APIKeys && global.APIKeys[base]) || (global.APIKeys && global.APIKeys['https://apix.wolvarex.com']) || '';
    const apiUrl = `${base}/api/music/ytmp4-download?url=${encodeURIComponent(youtubeUrl)}&quality=1080&provider=ytmp4&key=${key}`;
    const res = await tryRequest(() => axios.get(apiUrl, AXIOS_DEFAULTS));
    if (res?.data?.success && res?.data?.downloadURL) return { download: res.data.downloadURL, title: res.data.title };
    throw new Error('Wolvarex ytmp4-download returned no downloadURL');
}

async function getFaaVideoByUrl(youtubeUrl) {
    const base = (global.APIs && global.APIs.faa) || 'https://api-faa.my.id';
    const apiUrl = `${base}/faa/ytmp4?url=${encodeURIComponent(youtubeUrl)}`;
    const res = await tryRequest(() => axios.get(apiUrl, AXIOS_DEFAULTS));
    if (res?.data?.status && res?.data?.result?.download_url) return { download: res.data.result.download_url, title: null };
    throw new Error('Faa ytmp4 returned no download_url');
}

const CHANNELS = [
    { name: 'Wolvarex', method: getWolvarexVideoByUrl },
    { name: 'Faa', method: getFaaVideoByUrl }
];

function extractYouTubeId(url) {
    const m = String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
}

function cleanFileName(title) {
    let n = String(title || 'video').replace(/[<>:"/\\|?*\x00-\x1F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!n) n = 'video';
    return n + '.mp4';
}

// ── CORE ────────────────────────────────────────────────────
async function runVideo(sock, chatId, senderId, message, args, mentionedJids, opts = {}, meta) {
    const asDocument = opts.asDocument === true;
    const label = opts.label || 'video';

    // Query — object args from dispatcher, array from chatbot/legacy
    const query = Array.isArray(args)
        ? args.join(' ').trim()
        : (args?.url || args?.open || '');

    if (!query) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { command: label, error: 'NO_VIDEO_INPUT' },
            quoted: true
        };
    }

    const isYtUrl = !!args?.url || /(?:youtube\.com|youtu\.be)\//.test(query);

    // Non-YouTube URL passed via O slot? Reject (matches original "not a valid YouTube link")
    if (!isYtUrl && /^https?:\/\//.test(query)) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { command: label, error: 'INVALID_YOUTUBE_LINK' },
            quoted: true
        };
    }

    try {
        await meta.react('SEARCH');

        let videoUrl = '', videoTitle = '', videoThumbnail = '', videoTimestamp = '';

        if (isYtUrl) {
            videoUrl = query;
            try {
                const id = extractYouTubeId(videoUrl);
                if (id) {
                    const info = await yts({ videoId: id });
                    if (info?.title) videoTitle = info.title;
                    if (info?.thumbnail) videoThumbnail = info.thumbnail;
                    if (info?.timestamp) videoTimestamp = info.timestamp;
                }
            } catch {}
        } else {
            const { videos } = await yts(query);
            if (!videos || videos.length === 0) {
                return { type: 'TXT', code: 'NOT_FOUND', data: { query }, quoted: true };
            }
            videoUrl = videos[0].url;
            videoTitle = videos[0].title;
            videoThumbnail = videos[0].thumbnail;
            videoTimestamp = videos[0].timestamp || '';
        }

        // Fallback thumbnail from YouTube ID
        if (!videoThumbnail) {
            const id = extractYouTubeId(videoUrl);
            if (id) videoThumbnail = `https://i.ytimg.com/vi/${id}/sddefault.jpg`;
        }

        await meta.react('DOWNLOAD');

        let videoData, downloadSuccess = false;
        for (const ch of CHANNELS) {
            try {
                videoData = await ch.method(videoUrl);
                if (!videoData.download) {
                    console.log(`${ch.name} no URL, next...`);
                    continue;
                }
                downloadSuccess = true;
                break;
            } catch (e) {
                console.log(`${ch.name} failed:`, e.message);
                continue;
            }
        }

        if (!downloadSuccess || !videoData) throw new Error('All download sources failed.');

        await meta.react('UPLOAD');

        const title = videoData.title || videoTitle || 'Video';
        const botName = getBotName();

        const items = [];
        if (videoThumbnail) {
            items.push({
                type: 'IMG',
                url: videoThumbnail,
                caption: 'VIDEO_THUMB',
                data: { title, timestamp: videoTimestamp },
                quoted: true
            });
        }

        if (asDocument) {
            items.push({
                type: 'DOC',
                url: videoData.download,
                mimetype: 'video/mp4',
                fileName: cleanFileName(title),
                caption: 'VIDEO_DOC_CAPTION',
                data: { title, botName },
                quoted: true
            });
        } else {
            items.push({
                type: 'VID',
                url: videoData.download,
                mimetype: 'video/mp4',
                fileName: cleanFileName(title),
                caption: 'VIDEO_CAPTION',
                data: { title, botName },
                quoted: true
            });
        }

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

// ── WRAPPER 1: video ────────────────────────────────────────
async function videoCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return runVideo(sock, chatId, senderId, message, args, mentionedJids, {
        asDocument: false,
        label: 'video'
    }, meta);
}

videoCommand.manifest = {
    name: 'video', category:'downloader',
    aliases: ['yt'],
    inputs: 'O|UYt',
    description: 'Download and send video from YouTube',
    captions: {}
};

// ── WRAPPER 2: video2 ───────────────────────────────────────
async function video2Command(sock, chatId, senderId, message, args, mentionedJids, meta) {
    return runVideo(sock, chatId, senderId, message, args, mentionedJids, {
        asDocument: true,
        label: 'video2'
    }, meta);
}

video2Command.manifest = {
    name: 'video2', category:'downloader',
    aliases: ['ytmp4doc', 'viddoc', 'videodoc', 'vdoc'],
    inputs: 'O|UYt',
    description: 'Download and send video as document',
    captions: {}
};

module.exports = videoCommand;
module.exports.videoCommand = videoCommand;
module.exports.video2Command = video2Command;
module.exports.runVideo = runVideo;
module.exports.default = videoCommand;
module.exports.CHANNELS = CHANNELS;