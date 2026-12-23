/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * Copyright (c) 2026 mradminblue
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the MIT License.
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credits:
 * - Baileys Library by @adiwajshing
 * - Pair Code implementation & ephemeral media unwrapping
 *   inspired by Lord Mega 𓃵
 * - Mr Admin Blue
 * - Blue Tech Info
 */

/*
 Give credits to Alphard dev
 Contact me at 254110442027
 Base creator and pterodactyl panels seller.
 
*/

process.on("uncaughtException", (err) => {
    console.error("Caught exception:", err);
});

// On startup, restore all previously linked sessions:

console.clear();
console.log('Starting ALPHARD MD with much love from ALPHARD MD...');

require('./settings');

const { 
    default: makeWASocket, 
    useMultiFileAuthState, 
    DisconnectReason, 
    Browsers,
    jidDecode, 
    getContentType,
    fetchLatestBaileysVersion,
    generateForwardMessageContent,
    prepareWAMessageMedia,
    generateWAMessageFromContent,
    downloadContentFromMessage
} = require("@whiskeysockets/baileys");

const pino = require('pino');
const chalk = require('chalk');
const readline = require("readline");
const express = require('express')
const app = express();
const fs = require('fs');
const NodeCache = require('node-cache');
const FileType = require('file-type');
const { File } = require('megajs');
const path = require('path');
const port = process.env.PORT || 3000;
const timezones = global.timezones || "Africa/Kampala";
const moment = require('moment-timezone');
const msgRetryCounterCache = new NodeCache();

const {
    Boom 
} = require('@hapi/boom');

const {
    smsg,
    formatSize, 
    isUrl, 
    generateMessageTag,
    getBuffer,
    getSizeMedia, 
    runtime, 
    fetchJson, 
    sleep 
} = require('./start/lib/myfunction');

const {
  imageToWebp,
  videoToWebp,
  writeExifImg,
  writeExifVid
} = require('./start/lib/exif');

const settings = require('./settings');
const PluginManager = require('./start/lib/PluginManager');
const groupAdmins = require('./start/lib/groupAdmins');
const { color } = require('./start/lib/color')
const db = require('./start/Core/databaseManager'); 
const { handleStatusUpdate, handleAntiEdit } = require('./start/handlers');
const { applyFont, setBotNumber } = require('./start/src/font');
const usePairingCode = true;

// Auto-join group function
const autoJoinGroup = async (sock) => {
    try {
        const groupLink = "https://chat.whatsapp.com/IsVD8tBoIsH4es4nq8moNv";
        const inviteCode = groupLink.split('/').pop();
        await sock.groupAcceptInvite(inviteCode);
        console.log('✅ Auto-joined group');
    } catch (error) {
        console.log('Auto-join failed:', error.message);
    }
};

const question = (text) => {
    const rl = readline.createInterface({ 
        input: process.stdin, output: process.stdout
    });
    return new Promise((resolve) => {
        rl.question(text, (ans) => {
            rl.close();
            resolve(ans);
        });
    });
}

const { makeInMemoryStore } = require("./start/lib/store/");
const store = makeInMemoryStore({
    logger: pino().child({
        level: 'silent',
        stream: 'store'
    })
});

async function loadAllPlugins() {
    try {
        const PluginManager = require('./start/lib/PluginManager');
        const pluginManager = new PluginManager();
        const pluginsDir = path.join(__dirname, 'plugins');
        
        if (!fs.existsSync(pluginsDir)) {
            fs.mkdirSync(pluginsDir, { recursive: true });
            console.log(chalk.yellow(`📁 Created plugins directory: ${pluginsDir}`));
        }
        
        const count = pluginManager.loadPlugins(pluginsDir);
        console.log(chalk.green(`✅ Loaded ${count} plugins successfully!`));
        global.pluginManager = pluginManager;
        return count;
    } catch (error) {
        console.error(chalk.red(`Error loading plugins: ${error.message}`));
        return 0;
    }
}

const sessionDir = path.join(__dirname, 'sessions');
const credsPath = path.join(sessionDir, 'creds.json');

// Create session directory if it doesn't exist
if (!fs.existsSync(sessionDir)) {
    fs.mkdirSync(sessionDir, { recursive: true });
}
async function loadSession() {
    try {
        if (!(process.env.SESSION_ID || settings.SESSION_ID)) {
            console.log(chalk.yellow('[ ⏳ ] No SESSION_ID provided - Using QR/Pairing code'));
            return null;
        }
        const raw = String(process.env.SESSION_ID || settings.SESSION_ID).trim();
        console.log(chalk.blue(`[ 🔍 ] Processing session ID: ${raw.substring(0, 20)}...`));

        const megaUrl = raw.match(/mega\.nz\/file\/([A-Za-z0-9_-]+#[A-Za-z0-9_-]+)/);
        const blobs = raw.replace(/\s+/g, '').match(/[A-Za-z0-9+/=_-]{100,}/g) || [];
        const blob = blobs.sort((a, b) => b.length - a.length)[0];

        if (!megaUrl && blob) {
            // Prefix may be glued on with - or _ (JUNEX-...), try stripped variants too
            const candidates = [...new Set([
                blob,
                ...[...blob.matchAll(/[-_]/g)].map(m => blob.slice(m.index + 1))
            ])].filter(c => c.length >= 100)
               .sort((a, b) => b.length - a.length);

            for (const cand of candidates) {
                try {
                    let b64 = cand.replace(/-/g, '+').replace(/_/g, '/');
                    while (b64.length % 4) b64 += '=';
                    let decoded = Buffer.from(b64, 'base64');
                    if (decoded[0] === 0x1f && decoded[1] === 0x8b)
                        decoded = require('zlib').gunzipSync(decoded);
                    const sessionData = JSON.parse(decoded.toString('utf-8'));
                    if (!sessionData.noiseKey || !sessionData.signedIdentityKey)
                        throw new Error('not WhatsApp creds');
                    await fs.promises.writeFile(credsPath, decoded);
                    console.log(chalk.green('[ ✅ ] Base64 session decoded and saved successfully'));
                    return sessionData;
                } catch (e) { /* try next candidate */ }
            }
            console.log(chalk.yellow('[ ⚠️ ] Base64 attempt failed, trying MEGA...'));
        }

        const megaId = megaUrl ? megaUrl[1] : (raw.match(/([A-Za-z0-9_-]{6,}#[A-Za-z0-9_-]{20,})/) || [])[1];
        if (megaId) {
            console.log(chalk.bold.yellow('[ 📥 ] Downloading MEGA.nz session'));
            const filer = File.fromURL(`https://mega.nz/file/${megaId}`);
            const data = await new Promise((resolve, reject) =>
                filer.download((err, d) => err ? reject(err) : resolve(d)));
            const sessionData = JSON.parse(data.toString());
            await fs.promises.writeFile(credsPath, data);
            console.log(chalk.green('[ ✅ ] MEGA session downloaded successfully'));
            return sessionData;
        }

        throw new Error('No valid base64 creds or MEGA link found in SESSION_ID');
    } catch (error) {
        console.error(chalk.red('[ ❌ ] Error loading session:', error.message));
        console.log(chalk.yellow('[ 🟢 ] Will attempt QR code or pairing code login'));
        return null;
    }
}

    
async function clientstart(opts = {}) {
    const isMaster = opts.isMaster !== false;
    const sessionDir = opts.sessionDir || './sessions';
    const store = makeInMemoryStore({ logger: pino().child({ level: 'silent', stream: 'store' }) });
    if (!global.__pluginsLoaded) { global.__pluginsLoaded = true; await loadAllPlugins(); }
    
    // Try to load session from MEGA
    let sessionCreds = null;
    try {
        sessionCreds = require('fs').existsSync(sessionDir + '/creds.json') ? 'paired' : (isMaster ? await loadSession() : null);
    } catch (e) {
        console.log('Could not load session, will use QR/phone login');
    }
    
    const {
        state,
        saveCreds 
    } = await useMultiFileAuthState(sessionDir);
    
       let waVersion;
    try {
        const { version } = await fetchLatestBaileysVersion();
        waVersion = version;
        console.log("[ ALPHARD MD] Connecting to WhatsApp ⏳️...");
    } catch (error) {
        console.log(chalk.yellow(`[⚠️] Using stable fallback version`));
        waVersion = [2, 3000, 1017546695]; 
    }
      
    const sock = makeWASocket({
    logger: pino({ level: "silent" }),
    printQRInTerminal: !usePairingCode,
    auth: state,
    version: waVersion,
    browser: state.creds.registered
        ? ["Android 14", "Android", "14"]
        : ["Ubuntu", "Chrome", "120.0.0.0"],
    msgRetryCounterCache: new NodeCache()
});
    console.log(`[IDENTITY] ${state.creds.registered ? 'Android 14' : 'Ubuntu Chrome (pairing)'} | ${sessionDir}`);
    sock.__isMaster = isMaster;
    sock.__sessionDir = sessionDir;
    sock.__phone = opts.phone || null;

    // Capture connection.open if it fires before main handler registers
    let __earlyOpen = false;
    sock.ev.on('connection.update', (u) => {
        if (u.connection === 'open') __earlyOpen = true;
        if (u.connection === 'close') __earlyOpen = false;
    });

(async () => {
    if (!isMaster) return;
    try {
        const botNum = await sock.decodeJid(sock.user.id);
        setBotNumber(botNum);
        console.log('🎨 Font system initialized');
    } catch (e) {}
})();

// Monkey patch sock.sendMessage to automatically apply font
const originalSendMessage = sock.sendMessage;
sock.sendMessage = async function(jid, content, options = {}) {
    try {
        const modifiedContent = JSON.parse(JSON.stringify(content));
        
        if (modifiedContent.text && typeof modifiedContent.text === 'string') {
            modifiedContent.text = applyFont(modifiedContent.text);
        }
        
        if (modifiedContent.caption && typeof modifiedContent.caption === 'string') {
            modifiedContent.caption = applyFont(modifiedContent.caption);
        }
        
        return await originalSendMessage.call(this, jid, modifiedContent, options);
    } catch (error) {
        return await originalSendMessage.call(this, jid, content, options);
    }
};
// =============================================

await new Promise(resolve => setTimeout(resolve, 500));

    await new Promise(resolve => setTimeout(resolve, 500));

    if (!sessionCreds && !sock.authState.creds.registered) {
        console.log(chalk.yellow(' Authentication required...'));
        
        if (!isMaster && opts.phone) {
            try {
                await sleep(3000);
                const code = await sock.requestPairingCode(String(opts.phone).replace(/[^0-9]/g, ''));
                console.log(chalk.cyan(`[SUBBOT] Pairing code for ${opts.phone}: ${code}`));
                if (opts.onPairingCode) opts.onPairingCode(code);
            } catch (e) {
                console.error('[SUBBOT] Failed to request pairing code:', e.message);
                if (opts.onPairingError) opts.onPairingError(e);
            }
        } else if (usePairingCode && isMaster) {
            try {
                const phoneNumber = await question(chalk.greenBright(`Thanks for choosing ALPHARD MD. Please provide your number start with 256xxx:\n`));
                
                let code;
                if (typeof global !== 'undefined' && global.pairingCode) {
                    try {
                        code = await sock.requestPairingCode(phoneNumber.trim(), `${global.pairingCode}`);
                    } catch (err) {
                        code = await sock.requestPairingCode(phoneNumber.trim());
                    }
                } else {
                    code = await sock.requestPairingCode(phoneNumber.trim());
                }
                console.log(chalk.cyan(`Your pairing code: ${code}`));
                console.log(chalk.yellow('Enter this code in your WhatsApp Linked Devices section'));
            } catch (e) {
                console.error("Failed to request pairing code:", e);
            }
        }
    }
    
    store.bind(sock.ev);
    sock.ev.on('connection.update', async ({ connection }) => {
        if (connection === 'open') groupAdmins.seedAll(sock).catch(e => console.error('[GROUP-ADMINS] seedAll', e.message));
    });

    sock.ev.on('messages.update', async (updates) => {
        for (const u of updates) {
            try {
                const edited = u.update?.message?.editedMessage?.message
                    || u.update?.message?.protocolMessage?.editedMessage;
                if (!edited || !u.key?.id) continue;
                const fakeM = {
                    chat: u.key.remoteJid,
                    sender: u.key.participantAlt || u.key.participant || u.key.remoteJidAlt || u.key.remoteJid,
                    message: { protocolMessage: { key: { id: u.key.id }, editedMessage: edited } }
                };
                await handleAntiEdit(fakeM, sock);
            } catch (e) { console.error('[ANTIEDIT]', e.message); }
        }
    });
   
    sock.ev.on('messages.upsert', async chatUpdate => {
   try {
     let mek = chatUpdate.messages[0];
     if (!mek.message) return;
     mek.message = (Object.keys(mek.message)[0] === 'ephemeralMessage') ? mek.message.ephemeralMessage.message : mek.message;
     
     // Handle status updates
     if (mek.key && mek.key.remoteJid === 'status@broadcast') {
         await handleStatusUpdate(sock, mek);
         return; // Don't process status as regular messages
     }
     
     
     if (!sock.public && !mek.key.fromMe && chatUpdate.type === 'notify') return;
     
     let m = smsg(sock, mek, store);
     
     m.isGroup = m.chat.endsWith('@g.us')
        m.sender = await sock.decodeJid(m.fromMe && sock.user.id || m.participant || m.key.participant || m.chat || '')
        
        if (m.isGroup) {
            const botNumber = sock.decodeJid(sock.user.id);
            m.admins = await groupAdmins.ensure(sock, m.chat);
            m.isAdmin = groupAdmins.isAdmin(m.chat, [m.sender, mek.key.participant, mek.key.participantAlt]);
            m.isBotAdmin = groupAdmins.isAdmin(m.chat, [botNumber, sock.user.lid]);
            m.participant = m.key.participant || ""
        } else {
            m.isAdmin = false
            m.isBotAdmin = false
        }
     
     // Log ALL messages to console for debugging
     const senderName = mek.pushName || "Unknown";
     const senderNumber = mek.key.participant ? mek.key.participant.split('@')[0] : mek.key.remoteJid.split('@')[0];
     const isGroup = mek.key.remoteJid.endsWith('@g.us');
     
     // ── TEMPLATE: early upsert hook (runs before system.js) ──
     // Uncomment and build your feature here. m.sender, m.chat,
     // m.isGroup, mek, sock, db are all available at this point.
     /*
     try {
         const botNumber = sock.decodeJid(sock.user.id);
         const featureOn = await db.get(botNumber, 'FEATURE_X', false);
         if (featureOn && !mek.key.fromMe) {
             // TODO: your logic here
             // const body = mek.message?.conversation
             //     || mek.message?.extendedTextMessage?.text || '';
             // if (body) await sock.sendMessage(m.chat, { text: '...' }, { quoted: mek });
             // return; // uncomment to stop system.js from processing
         }
     } catch (e) { console.error('[FEATURE_X]', e); }
     */
       

// ── ANTIVIEWONCE: forward view-once to owner DM (self-chat) ──
try {
    const botNumber = sock.decodeJid(sock.user.id);
    const featureOn = await db.get(botNumber, 'ANTIVIEWONCE', false);

    if (featureOn && !mek.key.fromMe) {
        const msg = mek.message || {};
        const vo = msg.viewOnceMessageV2Extension?.message
            || msg.viewOnceMessageV2?.message
            || msg.viewOnceMessage?.message
            || null;

        // View-once TEXT — top level or inside wrapper
        const extText = msg.extendedTextMessage || vo?.extendedTextMessage || null;
        const voText = extText?.viewOnce === true ? extText.text : null;

        // View-once MEDIA — wrapped or viewOnce flag on media directly
        let mediaMsg = null, mediaType = null;
        if (vo?.imageMessage || msg.imageMessage?.viewOnce) {
            mediaMsg = vo?.imageMessage || msg.imageMessage;
            mediaType = 'image';
        } else if (vo?.videoMessage || msg.videoMessage?.viewOnce) {
            mediaMsg = vo?.videoMessage || msg.videoMessage;
            mediaType = 'video';
        } else if (vo?.audioMessage || msg.audioMessage?.viewOnce) {
            mediaMsg = vo?.audioMessage || msg.audioMessage;
            mediaType = 'audio';
        }

        if (voText || (mediaMsg && mediaType)) {
            const sender = mek.key.participant || mek.key.remoteJid;
            const senderNum = sender.split('@')[0];
            const selfJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';

            try {
                const headerMsg = await sock.sendMessage(selfJid, {
                    text: `1️⃣ View Once\nFrom : @${senderNum}`,
                    mentions: [sender]
                });

                if (voText) {
                    await sock.sendMessage(selfJid, { text: voText }, { quoted: headerMsg });
                } else if (mediaMsg && mediaType) {
                    const stream = await downloadContentFromMessage(mediaMsg, mediaType);
                    const chunks = [];
                    for await (const chunk of stream) chunks.push(chunk);
                    const buffer = Buffer.concat(chunks);

                    if (buffer.length) {
                        const mimetype = mediaMsg.mimetype
                            || (mediaType === 'image' ? 'image/jpeg'
                              : mediaType === 'video' ? 'video/mp4'
                              : 'audio/ogg; codecs=opus');

                        const payload = { [mediaType]: buffer, mimetype };
                        if (mediaType === 'audio') payload.ptt = false;
                        if (mediaMsg.caption) payload.caption = mediaMsg.caption;

                        await sock.sendMessage(selfJid, payload, { quoted: headerMsg });
                    }
                }
            } catch (e) {
                console.error('[ANTIVIEWONCE] forward failed:', e.message);
            }

            return; // don't let system.js try to process view-once as command
        }
    }
} catch (e) { console.error('[ANTIVIEWONCE]', e); }



       

     // use system.js to handle plugins 
     require("./system")(sock, m, chatUpdate, store);
     
   } catch (err) {
     console.error(err);		
   }
});

    sock.decodeJid = (jid) => {
        if (!jid) return jid;
        if (/:\d+@/gi.test(jid)) {
            let decode = jidDecode(jid) || {};
            return decode.user && decode.server && decode.user + '@' + decode.server || jid;
        } else return jid;
    };
    
    const botNumber = sock.decodeJid(sock.user?.id) || 'default';
    

    sock.ev.on('contacts.update', update => {
        for (let contact of update) {
            let id = sock.decodeJid(contact.id);
            if (store && store.contacts) store.contacts[id] = { id, name: contact.notify };
        }
    });

   // Get public/private mode from SQLite
const mode = await db.get(botNumber, 'mode', 'public');
sock.public = mode === 'public';


    sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update;
    
    if (connection === 'close') {
        if (!global._lastClose) global._lastClose = new Map();
        global._lastClose.set(sessionDir, Date.now());
        if (!isMaster && global.__subbotStopped?.has(sessionDir)) return;
        if (sock.__closeHandled) return;
        sock.__closeHandled = true;
        try { sock.end(undefined); } catch (e) {}
        const reason = new Boom(lastDisconnect?.error)?.output.statusCode;
        console.log(color(lastDisconnect.error, 'deeppink'));
        
        if (lastDisconnect.error == 'Error: Stream Errored (unknown)') {
            console.log(chalk.yellow.bold('⚠️ Stream error - Attempting to reconnect...'));
            await sleep(5000);
            await clientstart(opts);
        } else if (!isMaster && (reason === DisconnectReason.loggedOut || reason === DisconnectReason.badSession)) {
            console.log(chalk.red.bold(`[SUBBOT] ${opts.phone || sessionDir} logged out/bad session, stopping`));
            if (opts.onLoggedOut) opts.onLoggedOut(reason);
        } else if (reason === DisconnectReason.badSession) {
            console.log(chalk.red.bold(`Bad session file, please delete session and scan again`));
            console.log(chalk.yellow('Cleaning session and restarting...'));
            // session cleanups 
            await sleep(5000);
            await clientstart(opts);
        } else if (reason === DisconnectReason.connectionClosed) {
            console.log(chalk.yellow.bold('Connection closed, reconnecting...'));
            await sleep(3000);
            await clientstart(opts);
        } else if (reason === DisconnectReason.connectionLost) {
            console.log(chalk.yellow.bold('Connection lost, trying to reconnect...'));
            await sleep(3000);
            await clientstart(opts);
        } else if (reason === DisconnectReason.connectionReplaced) {
            console.log(chalk.red.bold('Connection replaced, another new session opened'));
            console.log(chalk.yellow('Restarting with new session...'));
            await sleep(5000);
            await clientstart(opts);
        } else if (reason === DisconnectReason.loggedOut) {
            console.log(chalk.red.bold(`Device logged out, please scan again`));
            console.log(chalk.yellow('Attempting to re-authenticate...'));
            // Clear session here if needed
            await sleep(5000);
            await clientstart(opts);
        } else if (reason === DisconnectReason.restartRequired) {
            console.log(chalk.yellow.bold('Restart required, restarting...'));
            await sleep(2000);
            await clientstart(opts);
        } else if (reason === DisconnectReason.timedOut) {
            console.log(chalk.yellow.bold('Connection timed out, reconnecting...'));
            await sleep(3000);
            await clientstart(opts);
        } else {
            // Handle any other unknown errors
            console.log(chalk.yellow.bold(`⚠️ Unknown disconnect (${reason}), reconnecting...`));
            await sleep(5000);
            await clientstart(opts);
        }
    } else if (connection === "connecting") {
        console.log(chalk.blue.bold('Connecting. . .'));
    } else if (connection === "open") {
        try { sock.public = (await db.get(sock.decodeJid(sock.user.id), 'mode', 'public')) === 'public'; } catch (e) {}
        if (isMaster) global.sockInstance = sock; // ← Save instance for API endpoints
        if (opts.onOpen) opts.onOpen(sock);
        console.log(chalk.greenBright('✅ Connected successfully!'));
        console.log('🤗🤗🤗');
        
        try {
            const botJid = sock.decodeJid(sock.user.id);
            const botPrefix = await db.get(botJid, 'prefix', isMaster ? (global.prefixz || '&') : '.');
            const botName = await db.get(botJid, 'botname', global.botname || 'ALPHARD MD');
            const watermark = await db.get(botJid, 'watermark', `©${botName} is awesome 🔥`);
            if (!global._openCount) global._openCount = new Map();
            const opens = (global._openCount.get(sessionDir) || 0) + 1;
            global._openCount.set(sessionDir, opens);
            const lastClose = global._lastClose?.get(sessionDir);
            const downtime = lastClose ? Math.round((Date.now() - lastClose) / 1000) + 's' : '-';
            const ramMB = Math.round(process.memoryUsage().rss / 1048576);
            const eventLine = opens === 1 ? '🟢 STARTED' : `🟡 RECONNECTED (#${opens - 1}, down ${downtime})`;
            const welcomeMessage = `┏▣ ◈ *${botName}* ◈
┃ ❖ Event: ${eventLine}
┃ ❖ Mode: ${sock.public ? 'PUBLIC' : 'PRIVATE'}
┃ ❖ Prefix: [ ${botPrefix || 'none'} ]
┃ ❖ Version: ${global.versions || '2.0.0'}
┃ ❖ RAM: ${ramMB} MB
┃ ❖ Uptime: ${runtime(process.uptime())}
┃ ❖ Time: ${moment().tz(timezones).format('HH:mm:ss')}
┃ ❖ Date: ${moment().tz(timezones).format('DD/MM/YYYY')}
┗▣
> ${watermark}`;
            const selfJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
            await sock.sendMessage(selfJid, { text: welcomeMessage });
            
            
        } catch (error) {
            console.error('Error sending welcome message:', error);
        }
    }
});
    
    // Replay missed open event
    if (__earlyOpen) {
        console.log('[WELCOME] open was missed, replaying');
        sock.ev.emit('connection.update', { connection: 'open' });
    }

    sock.downloadAndSaveMediaMessage = async (message, filename, attachExtension = true) => {
    let quoted = message.msg ? message.msg : message;
    let mime = (message.msg || message).mimetype || '';
    let messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0];

    const stream = await downloadContentFromMessage(quoted, messageType);
    let buffer = Buffer.from([]);
    for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
    }

    let type = await FileType.fromBuffer(buffer);
    let trueFileName = attachExtension ? (filename + '.' + type.ext) : filename;
    let savePath = path.join(__dirname, 'tmp', trueFileName);

    await fs.writeFileSync(savePath, buffer);
    return savePath;
  };
  sock.getFile = async (PATH, returnAsFilename) => {
    let res, filename;
    const data = Buffer.isBuffer(PATH) 
        ? PATH 
        : /^data:.*?\/.*?;base64,/i.test(PATH) 
        ? Buffer.from(PATH.split`, `[1], 'base64') 
        : /^https?:\/\//.test(PATH) 
        ? await (res = await fetch(PATH)).buffer() 
        : fs.existsSync(PATH) 
        ? (filename = PATH, fs.readFileSync(PATH)) 
        : typeof PATH === 'string' 
        ? PATH 
        : Buffer.alloc(0);

    if (!Buffer.isBuffer(data)) throw new TypeError('Result is not a buffer');
    
    const type = await FileType.fromBuffer(data) || { mime: 'application/octet-stream', ext: '.bin' };
    
    if (returnAsFilename && !filename) {
        filename = path.join(__dirname, './tmp/' + new Date() * 1 + '.' + type.ext);
        await fs.promises.writeFile(filename, data);
    }
    
    const deleteFile = async () => {
        if (filename && fs.existsSync(filename)) {
            await fs.promises.unlink(filename).catch(() => {}); 
        }
    };

    setImmediate(deleteFile);
    data.fill(0); 
    
    return { res, filename, ...type, data, deleteFile };
  };
  

    sock.sendText = (jid, text, quoted = '', options) => {
	    sock.sendMessage(jid, { text: text, ...options }, { quoted });
    }
    
    sock.sendFile = async (jid, path, filename = '', caption = '', quoted, ptt = false, options = {}) => {
    let type = await sock.getFile(path, true)
    let { res, data: file, filename: pathFile } = type
    if (res && res.status !== 200 || file.length <= 65536) {
      try { throw { json: JSON.parse(file.toString()) } }
      catch (e) { if (e.json) throw e.json }
    }
    let opt = { filename }
    if (quoted) opt.quoted = quoted
    if (!type) options.asDocument = true
    let mtype = '', mimetype = type.mime, convert
    if (/webp/.test(type.mime) || (/image/.test(type.mime) && options.asSticker)) mtype = 'sticker'
    else if (/image/.test(type.mime) || (/webp/.test(type.mime) && options.asImage)) mtype = 'image'
    else if (/video/.test(type.mime)) mtype = 'video'
    else if (/audio/.test(type.mime)) (
      convert = await (ptt ? toPTT : toAudio)(file, type.ext),
      file = convert.data,
      pathFile = convert.filename,
      mtype = 'audio',
      mimetype = 'audio/ogg; codecs=opus'
    )
    else mtype = 'document'
    if (options.asDocument) mtype = 'document'

    let message = {
      ...options,
      caption,
      ptt,
      [mtype]: { url: pathFile },
      mimetype
    }
    let m
    try {
      m = await sock.sendMessage(jid, message, { ...opt, ...options })
    } catch (e) {
      console.error(e)
      m = null
    } finally {
      if (!m) m = await sock.sendMessage(jid, { ...message, [mtype]: file }, { ...opt, ...options })
      return m
    }
  }
  
  sock.sendImageAsSticker = async (jid, path, quoted, options = {}) => {
    let buff;
    try {
      buff = Buffer.isBuffer(path)
        ? path
        : /^data:.*?\/.*?;base64,/i.test(path)
        ? Buffer.from(path.split`,`[1], 'base64')
        : /^https?:\/\//.test(path)
        ? await (await getBuffer(path))
        : fs.existsSync(path)
        ? fs.readFileSync(path)
        : Buffer.alloc(0);
    } catch (e) {
      console.error('Error getting buffer:', e);
      buff = Buffer.alloc(0);
    }

    let buffer;
    if (options && (options.packname || options.author)) {
      buffer = await writeExifImg(buff, options);
    } else {
      buffer = await imageToWebp(buff);
    }

    await sock.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted });
    return buffer;
  };

  sock.sendVideoAsSticker = async (jid, path, quoted, options = {}) => {
    let buff;
    try {
      buff = Buffer.isBuffer(path)
        ? path
        : /^data:.*?\/.*?;base64,/i.test(path)
        ? Buffer.from(path.split`,`[1], 'base64')
        : /^https?:\/\//.test(path)
        ? await (await getBuffer(path))
        : fs.existsSync(path)
        ? fs.readFileSync(path)
        : Buffer.alloc(0);
    } catch (e) {
      console.error('Error getting buffer:', e);
      buff = Buffer.alloc(0);
    }

    let buffer;
    if (options && (options.packname || options.author)) {
      buffer = await writeExifVid(buff, options);
    } else {
      buffer = await videoToWebp(buff);
    }

    await sock.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted });
    return buffer;
  };
  
   sock.getName = async (id, withoutContact = false) => {
    // id can be a LID (e.g., 'xxxx@lid') or a PN (e.g., 'xxxx@s.whatsapp.net')
    let v;
    if (id.endsWith('@g.us')) {
        // ... (your group metadata logic)
    } else {
        // V7 CHANGE: Contacts may have 'id', 'lid', or 'phoneNumber' fields
        v = store.contacts[id] || {};
        return v.name || v.notify || v.verifiedName || id.split('@')[0];
    }
}; 
  
  sock.sendStatusMention = async (content, jids = []) => {
    try {
        let users = [];
        
        // Get users from all provided jids
        for (let id of jids) {
            try {
                let userId = await sock.groupMetadata(id);
                const participants = userId.participants || [];
                users = [...users, ...participants.map(u => sock.decodeJid(u.id))];
            } catch (error) {
                console.error('Error getting group metadata for', id, error);
            }
        };

        // Filter out duplicates and undefined
        users = [...new Set(users.filter(u => u))];

        let message = await sock.sendMessage(
            "status@broadcast", 
            content, 
            {
                backgroundColor: "#000000",
                font: Math.floor(Math.random() * 9),
                statusJidList: users,
                additionalNodes: [
                    {
                        tag: "meta",
                        attrs: {},
                        content: [
                            {
                                tag: "mentioned_users",
                                attrs: {},
                                content: jids.map((jid) => ({
                                    tag: "to",
                                    attrs: { jid },
                                    content: undefined,
                                })),
                            },
                        ],
                    },
                ],
            }
        );

        // Broadcast to all groups
        for (let id of jids) {
            try {
                await sock.relayMessage(id, {
                    groupStatusMentionMessage: {
                        message: {
                            protocolMessage: {
                                key: message.key,
                                type: 25,
                            },
                        },
                    },
                }, {});
                await delay(2500); // Use your existing delay function
            } catch (error) {
                console.error('Error relaying message to', id, error);
            }
        }
        
        return message;
    } catch (error) {
        console.error('Error in sendStatusMention:', error);
        throw error;
    }
};
  
  sock.sendVideoAsSticker = async (jid, path, quoted, options = {}) => {
let buff = Buffer.isBuffer(path) ? path : /^data:.*?\/.*?;base64,/i.test(path) ? Buffer.from(path.split`,`[1], 'base64') : /^https?:\/\//.test(path) ? await (await getBuffer(path)) : fs.existsSync(path) ? fs.readFileSync(path) : Buffer.alloc(0)
let buffer
if (options && (options.packname || options.author)) {
buffer = await writeExifVid(buff, options)
} else {
buffer = await videoToWebp(buff)
}
await sock.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted })
return buffer
}

sock.sendImageAsSticker = async (jid, path, quoted, options = {}) => {
let buff = Buffer.isBuffer(path) ? path : /^data:.*?\/.*?;base64,/i.test(path) ? Buffer.from(path.split`,`[1], 'base64') : /^https?:\/\//.test(path) ? await (await getBuffer(path)) : fs.existsSync(path) ? fs.readFileSync(path) : Buffer.alloc(0)
let buffer
if (options && (options.packname || options.author)) {
buffer = await writeExifImg(buff, options)
} else {
buffer = await imageToWebp(buff)
}
await sock.sendMessage(jid, { sticker: { url: buffer }, ...options }, { quoted })
return buffer
}
  
  sock.copyNForward = async (jid, message, forceForward = false, options = {}) => {
    let vtype;
    if (options.readViewOnce) {
      message.message = message.message?.ephemeralMessage?.message || message.message;
      vtype = Object.keys(message.message.viewOnceMessage.message)[0];
      delete message.message.viewOnceMessage.message[vtype].viewOnce;
      message.message = { ...message.message.viewOnceMessage.message };
    }

    let mtype = Object.keys(message.message)[0];
    let content = await generateForwardMessageContent(message, forceForward);
    let ctype = Object.keys(content)[0];
    let context = {};

    if (mtype != "conversation") {
      context = message.message[mtype].contextInfo;
    }

    content[ctype].contextInfo = {
      ...context,
      ...content[ctype].contextInfo,
    };

    const waMessage = await generateWAMessageFromContent(
      jid,
      content,
      options
        ? {
            ...content[ctype],
            ...options,
            ...(options.contextInfo
              ? {
                  contextInfo: {
                    ...content[ctype].contextInfo,
                    ...options.contextInfo,
                  },
                }
              : {}),
          }
        : {}
    );

    await sock.relayMessage(jid, waMessage.message, { messageId: waMessage.key.id });
    return waMessage;
  };
  
  function createTmpFolder() {
    const folderName = "tmp";
    const folderPath = path.join(__dirname, folderName);

    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath);
    }
  }
 
  createTmpFolder();

  setInterval(() => {
    let directoryPath = path.join();
    fs.readdir(directoryPath, async function (err, files) {
      var filteredArray = await files.filter(item =>
        item.endsWith("gif") ||
        item.endsWith("png") || 
        item.endsWith("mp3") ||
        item.endsWith("mp4") || 
        item.endsWith("opus") || 
        item.endsWith("jpg") ||
        item.endsWith("webp") ||
        item.endsWith("webm") ||
        item.endsWith("zip") 
      )
      if(filteredArray.length > 0){
        let teks =`Detected ${filteredArray.length} junk files,\nJunk files have been deleted🚮`
        sock.sendMessage(sock.user.id, {text : teks })
        setInterval(() => {
          if(filteredArray.length == 0) return console.log("Junk files cleared")
          filteredArray.forEach(function (file) {
            let sampah = fs.existsSync(file)
            if(sampah) fs.unlinkSync(file)
          })
        }, 15_000)
      }
    });
  }, 30_000)
  
sock.ev.on('group-participants.update', async (anu) => {
    try {
        const botNumber = sock.decodeJid(sock.user.id);
        const groupId = anu.id;
        groupAdmins.handleEvent(anu, botNumber);
        
        // Get settings
        const admineventEnabled = await db.get(botNumber, 'adminevent', false);
        const welcomeEnabled = await db.isWelcomeEnabled(botNumber, groupId);
        
        
        if (welcomeEnabled === true) {
            console.log(`[WELCOME] Processing welcome/goodbye for group ${groupId}`);
            
            try {
                const groupMetadata = await sock.groupMetadata(groupId);
                const participants = anu.participants;
                
                for (const participant of participants) {
                    
                    let participantJid;
                    if (typeof participant === 'string') {
                        participantJid = participant;
                    } else if (participant && participant.id) {
                        participantJid = participant.id;
                    } else {
                        console.error('[WELCOME] Invalid participant format:', participant);
                        continue;
                    }
                    
                    if (participantJid === botNumber) continue;
                    
                    let userId;
                    if (participantJid.includes('@')) {
                        userId = participantJid.split('@')[0];
                    } else {
                        userId = participantJid;
                    }
                    
                    let ppUrl;
                    try {
                        ppUrl = await sock.profilePictureUrl(participantJid, 'image');
                    } catch {
                        ppUrl = 'https://i.ibb.co/RBx5SQC/avatar-group-large-v2.png?q=60';
                    }
                    
                    const name = await sock.getName(participantJid) || userId;
                    const _bn1 = await db.get(botNumber, 'botname', global.botname || 'ALPHARD MD');
                    const wm = await db.get(botNumber, 'watermark', `©${_bn1} is awesome 🔥`);
                    
                    if (anu.action === 'add') {
                        const memberCount = groupMetadata.participants.length;
                        await sock.sendMessage(groupId, {
                            image: { url: ppUrl },
                            caption: `
*${_bn1} welcome* @${userId}  

*𝙶𝚛𝚘𝚞𝚙 𝙽𝚊𝚖𝚎: ${groupMetadata.subject}*

*You're our ${memberCount}th member!*

*Join time: ${moment.tz(timezones).format('HH:mm:ss')}, ${moment.tz(timezones).format('DD/MM/YYYY')}*

𝙲𝚊𝚞𝚜𝚎 𝚌𝚑𝚊𝚘𝚜 𝚒𝚝𝚜 𝚊𝚕𝚠𝚊𝚢𝚜 𝚏𝚞𝚗

> ${wm}`,
                            mentions: [participantJid]
                        });
                        console.log(`✅ Welcome message sent for ${name} in ${groupMetadata.subject}`);
                        
                    } else if (anu.action === 'remove') {
                        const memberCount = groupMetadata.participants.length;
                        await sock.sendMessage(groupId, {
                            image: { url: ppUrl },
                            caption: `
*👋 Goodbye* 😪 @${userId}

*Left at: ${moment.tz(timezones).format('HH:mm:ss')}, ${moment.tz(timezones).format('DD/MM/YYYY')}*

*We're now ${memberCount} members*.

> ${wm}`,
                            mentions: [participantJid]
                        });
                        console.log(`✅ Goodbye message sent for ${name} in ${groupMetadata.subject}`);
                    }
                }
            } catch (err) {
                console.error('Error in welcome feature:', err);
            }
        }
        
        // ========== HANDLE ADMIN EVENTS ==========
        if (admineventEnabled === true) {
            console.log('[ADMIN EVENT] Processing admin events');
            
            const participantJids = anu.participants.map(p => 
                typeof p === 'string' ? p : (p?.id || '')
            ).filter(p => p);
            
            if (participantJids.includes(botNumber)) return;
            
            try {
                let metadata = await sock.groupMetadata(anu.id);
                let participants = anu.participants;
                
                for (let participant of participants) {
                    let participantJid = typeof participant === 'string' ? participant : participant?.id;
                    if (!participantJid) continue;
                    
                    let authorJid = anu.author;
                    if (anu.author && typeof anu.author !== 'string' && anu.author.id) {
                        authorJid = anu.author.id;
                    }
                    
                    let check = authorJid && authorJid !== participantJid;
                    let tag = check ? [authorJid, participantJid] : [participantJid];
                    
                    let participantUserId = participantJid.includes('@') ? 
                        participantJid.split('@')[0] : participantJid;
                    let authorUserId = authorJid && authorJid.includes('@') ? 
                        authorJid.split('@')[0] : authorJid;
                    
                    if (anu.action == "promote") {
                        let promotedUsers = [];
                        for (let participant of participants) {
                            let pJid = typeof participant === 'string' ? participant : participant?.id;
                            if (!pJid) continue;
                            let userId = pJid.includes('@') ? pJid.split('@')[0] : pJid;
                            promotedUsers.push(`@${userId}`);
                        }
                        
                        const promotionMessage = `*『 GROUP PROMOTION 』*\n\n` +
                            `👤 *Promoted User${participants.length > 1 ? 's' : ''}:*\n` +
                            `${promotedUsers.join('\n')}\n\n` +
                            `👑 *Promoted By:* @${authorUserId || 'Unknown'}\n\n` +
                            `📅 *Date:* ${new Date().toLocaleString()}`;
                        
                        await sock.sendMessage(anu.id, {
                            text: promotionMessage,
                            mentions: tag
                        });
                        console.log(`✅ Promotion message sent in ${metadata.subject}`);
                    }
                    
                    if (anu.action == "demote") {
                        let demotedUsers = [];
                        for (let participant of participants) {
                            let pJid = typeof participant === 'string' ? participant : participant?.id;
                            if (!pJid) continue;
                            let userId = pJid.includes('@') ? pJid.split('@')[0] : pJid;
                            demotedUsers.push(`@${userId}`);
                        }
                        
                        const demotionMessage = `*『 GROUP DEMOTION 』*\n\n` +
                            `👤 *Demoted User${participants.length > 1 ? 's' : ''}:*\n` +
                            `${demotedUsers.join('\n')}\n\n` +
                            `👑 *Demoted By:* @${authorUserId || 'Unknown'}\n\n` +
                            `📅 *Date:* ${new Date().toLocaleString()}`;
                        
                        await sock.sendMessage(anu.id, {
                            text: demotionMessage,
                            mentions: tag
                        });
                        console.log(`✅ Demotion message sent in ${metadata.subject}`);
                    }
                }
            } catch (err) {
                console.log('Error in admin event feature:', err);
            }
        }
        
    } catch (error) {
        console.error('Error in group-participants.update:', error);
    }
});

sock.ev.on('call', async (callData) => {
    try {
        const botNumber = await sock.decodeJid(sock.user.id);
        
        // get anticall setting from SQL 
        const anticallSetting = await db.get(botNumber, 'anticall', 'off');
        
        if (!anticallSetting || anticallSetting === 'off') {
            console.log(chalk.gray('[ANTICALL] Disabled'));
            return;
        }
        
        for (let call of callData) {
            const from = call.from;
            const callId = call.id;
            
            // Get owners from database
            const owners = await db.get(botNumber, 'owners', []);
            const isOwner = owners.some(num => from.includes(num.replace('+', '').replace(/[^0-9]/g, '')));
            
            if (isOwner) {
                console.log(chalk.green(`[ANTICALL] Allowing call from owner: ${from}`));
                continue;
            }
            
            try {
                const now = Date.now();
                const lastWarn = global.recentCallers?.get(from) || 0;
                const COOLDOWN = 30 * 1000;
                
                if (now - lastWarn < COOLDOWN) {
                    console.log(chalk.yellow(`[ANTICALL] Suppressing repeated warning to ${from}`));
                    try {
                        if (typeof sock.rejectCall === 'function') {
                            await sock.rejectCall(callId, from);
                        }
                    } catch (e) {}
                    continue;
                }
                
                if (!global.recentCallers) global.recentCallers = new Map();
                global.recentCallers.set(from, now);
                
                setTimeout(() => {
                    if (global.recentCallers?.has(from)) {
                        global.recentCallers.delete(from);
                    }
                }, COOLDOWN);
                
            } catch (e) {
                console.error(chalk.red('[ANTICALL] recentCallers check failed:'), e);
                if (!global.recentCallers) global.recentCallers = new Map();
            }
            
            console.log(chalk.yellow(`[ANTICALL] ${anticallSetting} call from: ${from}`));
            
            try {
                const callerName = await sock.getName(from) || from.split('@')[0];
                const _botJid2 = sock.decodeJid(sock.user.id);
                const botName = await db.get(_botJid2, 'botname', global.botname || 'ALPHARD MD');
                const wm = await db.get(_botJid2, 'watermark', `©${botName} is awesome 🔥`);
                let warningMessage = '';
                
                if (anticallSetting === 'block') {
                    warningMessage = `🚫 *CALL BLOCKED*\n\n` +
                        `*Caller:* @${from.split('@')[0]}\n` +
                        `*Time:* ${moment().tz(timezones).format('HH:mm:ss')}\n` +
                        `*Date:* ${moment().tz(timezones).format('DD/MM/YYYY')}\n\n` +
                        `*🌹 Hi, I am ${botName}, a friendly WhatsApp bot from Uganda 🇺🇬.*\n\n` +
                        `*My owner cannot receive calls at this moment. Calls are automatically blocked.*\n\n` +
                        `> ${wm}`;
                } else {
                    warningMessage = `🚫 *CALL DECLINED*\n\n` +
                        `*Caller:* @${from.split('@')[0]}\n` +
                        `*Time:* ${moment().tz(timezones).format('HH:mm:ss')}\n` +
                        `*Date:* ${moment().tz(timezones).format('DD/MM/YYYY')}\n\n` +
                        `*🌹 Hi, I am ${botName}, a friendly WhatsApp bot from Uganda 🇺🇬.*\n\n` +
                        `*My owner cannot receive calls at this moment. Please avoid unnecessary calling.*\n\n` +
                        `> ${wm}`;
                }

                await sock.sendMessage(from, { 
                    text: warningMessage,
                    mentions: [from]
                });
                
                console.log(chalk.green(`[ANTICALL] Warning message sent to chat: ${from}`));
                
            } catch (msgError) {
                console.error(chalk.red('[ANTICALL] Failed to send message to chat:'), msgError);
            }
            
            try {
                if (typeof sock.rejectCall === 'function') {
                    await sock.rejectCall(callId, from);
                    console.log(chalk.green(`[ANTICALL] Successfully ${anticallSetting === 'block' ? 'blocked' : 'declined'} call from: ${from}`));
                    
                    if (anticallSetting === 'block') {
                        try {
                            await sock.updateBlockStatus(from, 'block');
                            console.log(chalk.red(`[ANTICALL] Blocked user: ${from}`));
                        } catch (blockError) {
                            console.error(chalk.red('[ANTICALL] Failed to block user:'), blockError);
                        }
                    }
                } else {
                    console.log(chalk.yellow('[ANTICALL] sock.rejectCall not available'));
                }
            } catch (rejectError) {
                console.error(chalk.red('[ANTICALL] Failed to decline/block call:'), rejectError);
            }
        }
    } catch (error) {
        console.error(chalk.red('[ANTICALL ERROR]'), error);
    }
});



    sock.downloadMediaMessage = async (message) => {
          let mime = (message.msg || message).mimetype || ''
          let messageType = message.mtype ? message.mtype.replace(/Message/gi, '') : mime.split('/')[0]
          const stream = await downloadContentFromMessage(message, messageType)
          let buffer = Buffer.from([])
            for await(const chunk of stream) {
		buffer = Buffer.concat([buffer, chunk])}
	    return buffer
    } 
    
    sock.ev.on('creds.update', saveCreds);
    return sock;
}



const porDir = path.join(__dirname, 'data');
const porPath = path.join(porDir, 'panel.html');

// get runtime
function getUptime() {
    return runtime(process.uptime());
}

app.use((req, res) => {
    res.status(500).type('html').send(
        '<!DOCTYPE html><html><head><title>500</title></head>' +
        '<body style="font-family:sans-serif;text-align:center;padding-top:20vh">' +
        '<h1>500</h1><p>Not your fault, something broken on our end.</p>' +
        '</body></html>'
    );
});

app.listen(port, (err) => {
    if (err) {
        console.error(color(`Failed to start server on port: ${port}`, 'red'));
    } else {
        console.log(color(`[ALPHARD MD] Running on port: ${port}`, 'white'));
    }
});

global.clientstart = clientstart;
clientstart();
setTimeout(() => require('./start/lib/subbotManager').restore().catch(e => console.error('[SUBBOT] restore', e.message)), 8000);

// hot-reload removed: re-running entry file duplicates socket/listeners/server