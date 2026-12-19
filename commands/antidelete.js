const tenant = require('../lib/tenant');
const tk = (k) => (tenant.current()?.id || 'master') + ':' + k;
const fs = require('fs');
const path = require('path');
const { tmpdir } = require('os');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { writeFile } = require('fs/promises');
const { tGlobal } = require('../lib/strings');

const messageStore = new Map();
const ANTIDELETE_LIVE = 'NO'; // YES = works, NO = dead
// messageStore prune interval: drop entries + media older than 1h
setInterval(() => {
    const cutoff = Date.now() - 60 * 60 * 1000;
    for (const [k, v] of messageStore) {
        if (new Date(v.timestamp).getTime() < cutoff) {
            if (v.mediaPath) fs.unlink(v.mediaPath, () => {});
            messageStore.delete(k);
        }
    }
}, 5 * 60 * 1000).unref?.();

const configManager = require('../lib/configManager');
const TEMP_MEDIA_DIR = path.join(__dirname, '../tmp');

function getCtx() { if (typeof global.getNewsletterContext === 'function') return global.getNewsletterContext(); return undefined; }

// Ensure tmp dir exists
if (!fs.existsSync(TEMP_MEDIA_DIR)) {
    fs.mkdirSync(TEMP_MEDIA_DIR, { recursive: true });
}

// Function to get folder size in MB
const getFolderSizeInMB = (folderPath) => {
    try {
        const files = fs.readdirSync(folderPath);
        let totalSize = 0;

        for (const file of files) {
            const filePath = path.join(folderPath, file);
            if (fs.statSync(filePath).isFile()) {
                totalSize += fs.statSync(filePath).size;
            }
        }

        return totalSize / (1024 * 1024); // Convert bytes to MB
    } catch (err) {
        console.error('Error getting folder size:', err);
        return 0;
    }
};

// Function to clean temp folder if size exceeds 200MB
const cleanTempFolderIfLarge = () => {
    try {
        const sizeMB = getFolderSizeInMB(TEMP_MEDIA_DIR);

        if (sizeMB > 200) {
            const files = fs.readdirSync(TEMP_MEDIA_DIR);
            for (const file of files) {
                const filePath = path.join(TEMP_MEDIA_DIR, file);
                fs.unlinkSync(filePath);
            }
        }
    } catch (err) {
        console.error('Temp cleanup error:', err);
    }
};

// Start periodic cleanup check every 1 minute
setInterval(cleanTempFolderIfLarge, 60 * 1000);

// Load config
function loadAntideleteConfig() {
    try {
        return configManager.getJson('data/antidelete.json', { enabled: false });
    } catch {
        return { enabled: false };
    }
}

// Save config
function saveAntideleteConfig(config) {
    try {
        configManager.setJson('data/antidelete.json', config);
    } catch (err) {
        console.error('Config save error:', err);
    }
}

// Command Handler
async function antideleteCommand(sock, chatId, senderId, message, args) {
    const config = loadAntideleteConfig();
    if (args.choice === 'status') {
        return { type:'TXT', code:'STATUS', quoted:true,
            data: { state: config.enabled ? 'ON' : 'OFF' } };
    }
    if (!!config.enabled === args.toggle) return { type:'TXT', code:'STATE_ALREADY', quoted:true,
        data: { state: args.toggle ? 'ON' : 'OFF' } };
    config.enabled = args.toggle;
    saveAntideleteConfig(config);
    return { type:'TXT', code:'STATE_CHANGED', quoted:true,
        data: { state: args.toggle ? 'ON' : 'OFF' } };
}
antideleteCommand.manifest = { name:'antidelete', category:'owner', aliases:[], inputs:'T|C(status)', description:'Recover deleted messages', captions:{ USAGE:'{usage}' } };

// Store incoming messages (also handles anti-view-once by forwarding immediately)
async function storeMessage(sock, message) {
    if (ANTIDELETE_LIVE !== 'YES') return;
    try {
        const config = loadAntideleteConfig();
        if (!config.enabled) return; // Don't store if antidelete is disabled

        if (!message.key?.id) return;
        if (message.key.fromMe) return; // own messages: no antidelete store/report

        const messageId = message.key.id;
        let content = '';
        let mediaType = '';
        let mediaPath = '';
        let isViewOnce = false;

        const sender = message.key.participant || message.key.remoteJid;

        // Detect content (including view-once wrappers)
        const viewOnceContainer = message.message?.viewOnceMessageV2?.message || message.message?.viewOnceMessage?.message;
        if (viewOnceContainer) {
            // unwrap view-once content
            if (viewOnceContainer.imageMessage) {
                mediaType = 'image';
                content = viewOnceContainer.imageMessage.caption || '';
                const buffer = await downloadContentFromMessage(viewOnceContainer.imageMessage, 'image');
                mediaPath = path.join(TEMP_MEDIA_DIR, `${tk(messageId).replace(/[^a-zA-Z0-9_-]/g, "_")}.jpg`);
                await writeFile(mediaPath, buffer);
                isViewOnce = true;
            } else if (viewOnceContainer.videoMessage) {
                mediaType = 'video';
                content = viewOnceContainer.videoMessage.caption || '';
                const buffer = await downloadContentFromMessage(viewOnceContainer.videoMessage, 'video');
                mediaPath = path.join(TEMP_MEDIA_DIR, `${tk(messageId).replace(/[^a-zA-Z0-9_-]/g, "_")}.mp4`);
                await writeFile(mediaPath, buffer);
                isViewOnce = true;
            }
        } else if (message.message?.conversation) {
            content = message.message.conversation;
        } else if (message.message?.extendedTextMessage?.text) {
            content = message.message.extendedTextMessage.text;
        } else if (message.message?.imageMessage) {
            mediaType = 'image';
            content = message.message.imageMessage.caption || '';
            const buffer = await downloadContentFromMessage(message.message.imageMessage, 'image');
            mediaPath = path.join(TEMP_MEDIA_DIR, `${tk(messageId).replace(/[^a-zA-Z0-9_-]/g, "_")}.jpg`);
            await writeFile(mediaPath, buffer);
        } else if (message.message?.stickerMessage) {
            mediaType = 'sticker';
            const buffer = await downloadContentFromMessage(message.message.stickerMessage, 'sticker');
            mediaPath = path.join(TEMP_MEDIA_DIR, `${tk(messageId).replace(/[^a-zA-Z0-9_-]/g, "_")}.webp`);
            await writeFile(mediaPath, buffer);
        } else if (message.message?.videoMessage) {
            mediaType = 'video';
            content = message.message.videoMessage.caption || '';
            const buffer = await downloadContentFromMessage(message.message.videoMessage, 'video');
            mediaPath = path.join(TEMP_MEDIA_DIR, `${tk(messageId).replace(/[^a-zA-Z0-9_-]/g, "_")}.mp4`);
            await writeFile(mediaPath, buffer);
        } else if (message.message?.audioMessage) {
            mediaType = 'audio';
            const mime = message.message.audioMessage.mimetype || '';
            const ext = mime.includes('mpeg') ? 'mp3' : (mime.includes('ogg') ? 'ogg' : 'mp3');
            const buffer = await downloadContentFromMessage(message.message.audioMessage, 'audio');
            mediaPath = path.join(TEMP_MEDIA_DIR, `${tk(messageId).replace(/[^a-zA-Z0-9_-]/g, "_")}.${ext}`);
            await writeFile(mediaPath, buffer);
        }

        messageStore.set(tk(messageId), {
            content,
            mediaType,
            mediaPath,
            sender,
            group: message.key.remoteJid.endsWith('@g.us') ? message.key.remoteJid : null,
            timestamp: new Date().toISOString()
        });

        // Anti-ViewOnce: forward immediately to owner if captured
        if (isViewOnce && mediaType && fs.existsSync(mediaPath)) {
            try {
                const ownerNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                const senderName = sender.split('@')[0];
                const mediaOptions = {
                    caption: tGlobal('ANTIDELETE_VIEWONCE_CAPTION', { mediaType, senderName }),
                    mentions: [sender]
                };
                if (mediaType === 'image') {
                    await sock.sendMessage(ownerNumber, { image: { url: mediaPath }, ...mediaOptions });
                } else if (mediaType === 'video') {
                    await sock.sendMessage(ownerNumber, { video: { url: mediaPath }, ...mediaOptions });
                }
                // Cleanup immediately for view-once forward
                try { fs.unlinkSync(mediaPath); } catch {}
            } catch (e) {
                // ignore
            }
        }

    } catch (err) {
        console.error('storeMessage error:', err);
    }
}

// Handle message deletion
async function handleMessageRevocation(sock, revocationMessage) {
    if (ANTIDELETE_LIVE !== 'YES') return;
    try {
        const config = loadAntideleteConfig();
        if (!config.enabled) return;

        if (revocationMessage.key.fromMe) return; // I deleted it myself
        const messageId = revocationMessage.message.protocolMessage.key.id;
        const deletedBy = revocationMessage.participant || revocationMessage.key.participant || revocationMessage.key.remoteJid;
        const ownerNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net';

        if (deletedBy.includes(sock.user.id) || deletedBy === ownerNumber) return;

        const original = messageStore.get(tk(messageId));
        if (!original) return;

        const sender = original.sender;
        const senderName = sender.split('@')[0];
        const groupName = original.group ? (await sock.groupMetadata(original.group)).subject : '';

        const time = new Date().toLocaleString('en-US', {
            timeZone: 'Asia/Kolkata',
            hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit',
            day: '2-digit', month: '2-digit', year: 'numeric'
        });

        // Invisible "Read more" padding (replaces the long literal run, which can break terminal pasting)
        const readMore = '\u200E'.repeat(4001);

        let text = `*🚮DELETED CONTENT 🚮*${readMore}\n\n` +
            `*🚮 Deleted By:* @${deletedBy.split('@')[0]}\n` +
            `*📤 Sent by:* @${senderName}\n` +
            `*☎️ Number:* ${sender}\n` +
            `*⏳️ Time:* ${time}\n`;

        if (groupName) text += `*👥 Group:* ${groupName}\n`;

        if (original.content) {
            text += `\n*📄 Deleted Message📄:*\n${original.content}`;
        }

        await sock.sendMessage(ownerNumber, {
            text,
            mentions: [deletedBy, sender]
        });

        // Media sending
        if (original.mediaType && fs.existsSync(original.mediaPath)) {
            const mediaOptions = {
                caption: tGlobal('ANTIDELETE_DELETED_CAPTION', { mediaType: original.mediaType, senderName }),
                mentions: [sender]
            };

            try {
                switch (original.mediaType) {
                    case 'image':
                        await sock.sendMessage(ownerNumber, { image: { url: original.mediaPath }, ...mediaOptions });
                        break;
                    case 'sticker':
                        await sock.sendMessage(ownerNumber, { sticker: { url: original.mediaPath }, ...mediaOptions });
                        break;
                    case 'video':
                        await sock.sendMessage(ownerNumber, { video: { url: original.mediaPath }, ...mediaOptions });
                        break;
                    case 'audio':
                        await sock.sendMessage(ownerNumber, {
                            audio: { url: original.mediaPath },
                            mimetype: 'audio/mpeg',
                            ptt: false,
                            ...mediaOptions
                        });
                        break;
                }
            } catch (err) {
                await sock.sendMessage(ownerNumber, { text: tGlobal('ANTIDELETE_SEND_ERROR', { error: err.message }) });
            }

            // Cleanup
            try {
                fs.unlinkSync(original.mediaPath);
            } catch (err) {
                console.error('Media cleanup error:', err);
            }
        }

        messageStore.delete(tk(messageId));

    } catch (err) {
        console.error('handleMessageRevocation error:', err);
    }
}

module.exports = antideleteCommand;
module.exports.antideleteCommand = antideleteCommand;
module.exports.default = antideleteCommand;
module.exports.handleAntideleteCommand = antideleteCommand;
module.exports.handleMessageRevocation = handleMessageRevocation;
module.exports.storeMessage = storeMessage;
