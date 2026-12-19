// Dach Xmd Lite Index.js
// Bot start file — Terminal pairing
// Credit to Mr Admin Blue + Lord Mega + Mr unique Hacker
// Open source

require('./settings');
const { tGlobal, tChat, globalLocale, localeTag } = require('./lib/strings');
const { Boom } = require('@hapi/boom');
const fs = require('fs');
const chalk = require('chalk');
const FileType = require('file-type');
const path = require('path');
const axios = require('axios');
const { handleMessages, handleGroupParticipantUpdate, handleStatus } = require('./main');
const { imageToWebp, videoToWebp, writeExifImg, writeExifVid } = require('./lib/exif');
const { smsg, isUrl, generateMessageTag, getBuffer, getSizeMedia, fetch, await: _await, sleep, reSize } = require('./lib/myfunc');
const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    downloadContentFromMessage,
    jidDecode,
    proto,
    jidNormalizedUser,
    makeCacheableSignalKeyStore,
    delay
} = require("@whiskeysockets/baileys");
const NodeCache = require("node-cache");
const pino = require("pino");
const readline = require("readline");
const { rmSync } = require('fs');
const { join } = require('path');

// Config (sets globals: getPrefix, setPrefix, getMode, setMode, getNewsletterContext, commandFiles, wrapCommand)
const config = require('./config.js');
const tenant = require('./lib/tenant');
const { useSQLiteAuthState } = require('./lib/sqliteAuth');

// Lightweight store
const store = require('./lib/lightweight_store');
store.readFromFile();
const settings = require('./settings');
setInterval(() => store.writeToFile(), settings.storeWriteInterval || 10000);

// Memory optimization
setInterval(() => {
    if (global.gc) {
        global.gc();
        console.log('🧹 Garbage collection completed');
    }
}, 60_000);

// Memory monitoring — restart if too high
setInterval(() => {
    const used = process.memoryUsage().rss / 1024 / 1024;
    if (used > (Number(process.env.RAM_LIMIT_MB) || 1500)) {
        console.log('⚠️ RAM too high (' + Math.round(used) + 'MB), restarting bot...');
        process.exit(1);
    }
}, 30_000);

global.botname = "DACH XMD-LITE";
global.themeemoji = "•";

// ── Paths ───────────────────────────────────────────────────
const SESSION_DIR = require('path').join(process.env.PERSIST_DIR || '.', 'session');

if (!fs.existsSync(SESSION_DIR)) fs.mkdirSync(SESSION_DIR, { recursive: true });

// ── TTY / Readline ──────────────────────────────────────────
const hasTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY);
const rl = hasTTY ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;

const question = (text) => {
    if (rl) return new Promise(resolve => rl.question(text, resolve));
    return Promise.resolve('');
};

// ── Phone helpers ───────────────────────────────────────────
const cleanPhone = (value) => String(value || '').replace(/[^0-9]/g, '').trim();

const getEnvPhone = () => {
    return cleanPhone(
        process.env.PHONE_NUMBER ||
        process.env.PHONE ||
        (settings ? settings.ownerNumber : '') ||
        ''
    );
};

const resolvePhone = async (phoneOverride = '') => {
    const direct = cleanPhone(phoneOverride);
    if (direct) return direct;

    const envPhone = getEnvPhone();
    if (envPhone) {
        console.log(chalk.cyan('ℹ️ Using configured phone from env/settings'));
        return envPhone;
    }

    if (rl) {
        console.log(chalk.white('\nEnter WhatsApp number with country code'));
        console.log(chalk.gray('Example: 254110442027 (without + or spaces)\n'));
        const input = await question(chalk.green('Number: '));
        const phone = cleanPhone(input);
        if (!phone || phone.length < 7) {
            console.log(chalk.red('❌ Invalid number'));
            process.exit(1);
        }
        console.log(chalk.green('✅ Accepted: +' + phone));
        return phone;
    }

    console.log(chalk.red('❌ No PHONE_NUMBER configured and no TTY available'));
    process.exit(1);
};

// ── Session validation ──────────────────────────────────────
const hasExistingSession = (dir = SESSION_DIR) => {
    try {
        const files = fs.readdirSync(dir);
        if (!files.includes('creds.json')) return false;
        if (fs.existsSync(path.join(dir, 'auth.db'))) return true;
        const activityFiles = files.filter(f =>
            f.startsWith('app-state-sync-key-') ||
            f.startsWith('app-state-sync-version-') ||
            f.startsWith('sender-key-') ||
            f.startsWith('session-') ||
            f.startsWith('pre-key-')
        );
        return activityFiles.length >= 2;
    } catch {
        return false;
    }
};

// ── Session ID loader ───────────────────────────────────────
const loadSessionFromId = async (sessionStr) => {
    if (!sessionStr.startsWith('VANGUARD-MD;;;')) {
        throw new Error('Invalid format - must start with VANGUARD-MD;;;');
    }
    const base64Data = sessionStr.replace('VANGUARD-MD;;;', '');
    if (!base64Data || base64Data.length < 100) {
        throw new Error('Session data too short');
    }
    console.log(chalk.cyan('⏳ Extracting session...'));
    try {
        const credsBuffer = Buffer.from(base64Data, 'base64');
        const credsJson = JSON.parse(credsBuffer.toString('utf8'));
        if (!credsJson || !credsJson.me || !credsJson.me.id) {
            throw new Error('Invalid creds.json structure');
        }
        console.log(chalk.green('✅ Valid session ID extracted'));
        rmSync(SESSION_DIR, { recursive: true, force: true });
        fs.mkdirSync(SESSION_DIR, { recursive: true });
        fs.writeFileSync(path.join(SESSION_DIR, 'creds.json'), credsBuffer);
        console.log(chalk.green('✅ Session saved to folder'));
    } catch (err) {
        throw new Error('Decode failed: ' + err.message);
    }
};

const validatePhone = (phone) => {
    if (!phone || phone.length < 7 || phone.length > 15) {
        console.log(chalk.red('❌ Invalid phone number. Please enter your full international number (e.g., 254110442027) without + or spaces.'));
        process.exit(1);
    }
};

const fmtJidNum = (jid) => {
    if (!jid) return jid;
    return '+' + String(jid).replace(/@s\.whatsapp\.net|@g\.us/g, '').replace(/:\d+/, '');
};

// ── Main bot ────────────────────────────────────────────────
let pairingRequested = false;

async function startBlueTechInfo(phoneOverride = null, ctx = null) {
    const sessionDir = ctx?.sessionDir || SESSION_DIR;
    const store = (ctx && !ctx.isMaster) ? require('./lib/lightweight_store').createStore(require('path').join(ctx.dataDir, 'baileys_store.json')) : require('./lib/lightweight_store');
    if (ctx && !ctx.isMaster) { ctx.store = store; store.readFromFile(); clearInterval(ctx._storeTimer); ctx._storeTimer = setInterval(() => { if (!ctx.stopped) store.writeToFile(); }, settings.storeWriteInterval || 10000); ctx._storeTimer.unref?.(); }
    let pairingRequested = false;
    const run = (fn) => ctx ? tenant.run(ctx, fn) : fn();
    try {
        let { version, isLatest } = global._baileysVersion || (global._baileysVersion = await fetchLatestBaileysVersion());
        const { state, saveCreds } = (await useSQLiteAuthState(sessionDir)) || (await useMultiFileAuthState(sessionDir));
        const msgRetryCounterCache = new NodeCache({ stdTTL: 3600, checkperiod: 600, maxKeys: 500 });

        const isReturning = hasExistingSession(sessionDir);

        if (isReturning) {
            console.log(chalk.green('✅ Session found — resuming connection...'));
        } else {
            console.log(chalk.cyan('🆕 Fresh start — DACH XMD-LITE v' + version.join('.')));
        }

        let phone = '';
        if (!state.creds.registered) {
            phone = await resolvePhone(phoneOverride);
            phone = cleanPhone(phone);
            if (!phone || phone.length < 7) {
                console.log(chalk.red('❌ Invalid phone'));
                if (ctx) throw new Error('invalid phone');
                process.exit(1);
            }
            validatePhone(phone);
            console.log(chalk.green('📱 Phone: +' + phone));
            console.log(chalk.white('⚡ Starting socket...'));
        }

        const BlueTechInfo = makeWASocket({
            version,
            logger: pino({ level: 'silent' }),
            printQRInTerminal: false,
            browser: ["Ubuntu", "Chrome", "20.0.04"],
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: "fatal" }).child({ level: "fatal" })),
            },
            markOnlineOnConnect: true,
            generateHighQualityLinkPreview: !ctx || !!ctx.isMaster,
            syncFullHistory: false,
            getMessage: async (key) => {
                let jid = jidNormalizedUser(key.remoteJid);
                let msg = await store.loadMessage(jid, key.id);
                return msg?.message || "";
            },
            msgRetryCounterCache,
            defaultQueryTimeoutMs: 60000,
            connectTimeoutMs: 60000,
            keepAliveIntervalMs: (ctx && !ctx.isMaster) ? 25000 : 10000,
        });

        require('./lib/fontStyle').hijack(BlueTechInfo, ctx);
        if (ctx?.onSocket) ctx.onSocket(BlueTechInfo);
        if (ctx) ctx.sock = BlueTechInfo;
        const _on = BlueTechInfo.ev.on.bind(BlueTechInfo.ev);
        BlueTechInfo.ev.on = (ev, fn) => _on(ev, (...a) => run(() => fn(...a)));
        BlueTechInfo.ev.on('creds.update', saveCreds);
        store.bind(BlueTechInfo.ev);

        // ── Messages ────────────────────────────────────────
        BlueTechInfo.ev.on('messages.upsert', async chatUpdate => {
            try {
                const mek = chatUpdate.messages[0];
                if (!mek.message) return;
                mek.message = (Object.keys(mek.message)[0] === 'ephemeralMessage')
                    ? mek.message.ephemeralMessage.message
                    : mek.message;

                if (mek.key && mek.key.remoteJid === 'status@broadcast') {
                    await handleStatus(BlueTechInfo, chatUpdate);
                    return;
                }

                if (mek.key.id.startsWith('BAE5') && mek.key.id.length === 16) return;

                if (BlueTechInfo?.msgRetryCounterCache) {
                    BlueTechInfo.msgRetryCounterCache.clear();
                }

                try {
                    await handleMessages(BlueTechInfo, chatUpdate, true);
                } catch (err) {
                    console.error("Error in handleMessages:", err);
                    if (mek.key && mek.key.remoteJid) {
                        await BlueTechInfo.sendMessage(mek.key.remoteJid, {
                            text: tChat(mek.key.remoteJid, 'ERROR_PROCESSING'),
                            contextInfo: global.getNewsletterContext()
                        }).catch(console.error);
                    }
                }
            } catch (err) {
                console.error("Error in messages.upsert:", err);
            }
        });

        BlueTechInfo.decodeJid = (jid) => {
            if (!jid) return jid;
            if (/:\d+@/gi.test(jid)) {
                let decode = jidDecode(jid) || {};
                return (decode.user && decode.server && decode.user + '@' + decode.server) || jid;
            } else return jid;
        };

        BlueTechInfo.ev.on('contacts.update', update => {
            for (let contact of update) {
                let id = BlueTechInfo.decodeJid(contact.id);
                if (store && store.contacts) store.contacts[id] = { id, name: contact.notify };
            }
        });

        BlueTechInfo.getName = (jid, withoutContact = false) => {
            const id = BlueTechInfo.decodeJid(jid);
            withoutContact = BlueTechInfo.withoutContact || withoutContact;
            let v;
            if (id.endsWith("@g.us")) return new Promise(async (resolve) => {
                v = store.contacts[id] || {};
                if (!(v.name || v.subject)) v = BlueTechInfo.groupMetadata(id) || {};
                resolve(v.name || v.subject || fmtJidNum(id));
            });
            else v = id === '0@s.whatsapp.net' ? { id, name: 'WhatsApp' }
                : id === BlueTechInfo.decodeJid(BlueTechInfo.user.id)
                    ? BlueTechInfo.user
                    : (store.contacts[id] || {});
            return (withoutContact ? '' : v.name) || v.subject || v.verifiedName || fmtJidNum(jid);
        };

        BlueTechInfo.serializeM = (m) => smsg(BlueTechInfo, m, store);

        // ── Connection update ───────────────────────────────
        BlueTechInfo.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect } = update;

            if (connection === 'connecting') {
                console.log(chalk.yellow('🟩 Connecting to WhatsApp...Please Wait🟢'));
                if (!state.creds.registered && phone && !pairingRequested) {
                    pairingRequested = true;
                    await delay(5000);
                    try {
                        let code = await BlueTechInfo.requestPairingCode(phone);
                        code = code?.match(/.{1,4}/g)?.join('-') || code;
                        console.log(chalk.black(chalk.bgGreen(`Your Pairing Code : `)), chalk.black(chalk.white(code)));
                        if (ctx?.onPairingCode) ctx.onPairingCode(code);
                        console.log(chalk.yellow(`\nPlease enter this code in your WhatsApp app:\n1. Open WhatsApp\n2. Go to Settings > Linked Devices\n3. Tap "Link a Device"\n4. Enter the code shown above`));
                    } catch (error) {
                        console.error('Error requesting pairing code:', error);
                        console.log(chalk.red('❌ Failed to get pairing code. Please check your phone number and try again.'));
                        pairingRequested = false;
                    }
                }
            }

            if (connection === 'open') {
                if (rl) rl.close();
                pairingRequested = false;

                console.log(chalk.magenta(` `));
                console.log(chalk.yellow(`✅️✅️Connected to => ` + JSON.stringify(BlueTechInfo.user, null, 2)));

                try {
                    const p = global.getPrefix ? global.getPrefix() : '.';
                    const m = global.getMode ? global.getMode() : 'public';
                    console.log(chalk.cyan(`🔧 Prefix: ${p === '' ? '(none)' : '"' + p + '"'} | Mode: ${m}`));
                    //should i type it here? -> YES, here. After Connected, before Bot Connected message
try {
    const { buildAdminCache } = require('./lib/isAdmin');
    await buildAdminCache(BlueTechInfo);
    console.log(chalk.green('✅ Group Database Initaialised'));
} catch (_) {}
                    
                } catch (_) {}

                try {
                    const botNumber = BlueTechInfo.user.id.split(':')[0] + '@s.whatsapp.net';
                    await BlueTechInfo.sendMessage(botNumber, {
                        text: tGlobal('BOT_CONNECTED',{time:new Date().toLocaleString(localeTag(globalLocale())),dev:'+254110442027'}),
                        contextInfo: global.getNewsletterContext()
                    });
                } catch (error) {
                    console.error('Error sending connection message:', error.message);
                }

                await delay(1999);
                console.log(chalk.yellow(`\n\n                  ${chalk.bold.blue(`[ ${global.botname || 'DACH XMD-LITE'} ]`)}\n\n`));
                console.log(chalk.cyan(`< ================================================== >`));
                console.log(chalk.magenta(`\n${global.themeemoji || '•'} YT CHANNEL: ADMIN BLUE`));
                console.log(chalk.magenta(`${global.themeemoji || '•'} GITHUB: dachxtech`));
                console.log(chalk.magenta(`${global.themeemoji || '•'} WA NUMBER: 254110442027`));
                console.log(chalk.magenta(`${global.themeemoji || '•'} CREDIT: ADMIN BLUE `));
                console.log(chalk.green(`${global.themeemoji || '•'} 🤖 DachXmd Lite Connected Successfully! ✅`));
                console.log(chalk.blue(`Bot Version: 1.0.7`));
            }

            if (connection === 'close') {
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
                console.log(chalk.red(`Connection closed due to ${lastDisconnect?.error}, reconnecting ${shouldReconnect}`));

                if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
                    try {
                        if (ctx) { for (const f of fs.readdirSync(sessionDir)) { if (f !== 'data') rmSync(path.join(sessionDir, f), { recursive: true, force: true }); } } else { rmSync(sessionDir, { recursive: true, force: true }); }
                        if (ctx?.onLoggedOut) ctx.onLoggedOut(ctx);
                        console.log(chalk.yellow('Session folder deleted. Please re-authenticate.'));
                    } catch (error) {
                        console.error('Error deleting session:', error);
                    }
                    console.log(chalk.red('Session logged out. Please re-authenticate.'));
                }

                if (ctx?.stopped) { console.log('[tenant] stopped by landlord, no reconnect'); return; }
                if (shouldReconnect) {
                    console.log(chalk.yellow('Reconnecting...'));
                    pairingRequested = false;
                    await delay(5000);
                    startBlueTechInfo(phoneOverride, ctx);
                }
            }
        });

        // ── Anticall ────────────────────────────────────────
        const antiCallNotified = new Set();
        BlueTechInfo.ev.on('call', async (calls) => {
            try {
                const { readState: readAnticallState } = require('./commands/anticall');
                const state = readAnticallState();
                if (!state.enabled) return;
                for (const call of calls) {
                    const callerJid = call.from || call.peerJid || call.chatId;
                    if (!callerJid) continue;
                    try {
                        try {
                            if (typeof BlueTechInfo.rejectCall === 'function' && call.id) {
                                await BlueTechInfo.rejectCall(call.id, callerJid);
                            } else if (typeof BlueTechInfo.sendCallOfferAck === 'function' && call.id) {
                                await BlueTechInfo.sendCallOfferAck(call.id, callerJid, 'reject');
                            }
                        } catch (_) {}

                        if (!antiCallNotified.has(callerJid)) {
                            antiCallNotified.add(callerJid);
                            setTimeout(() => antiCallNotified.delete(callerJid), 60000);
                            await BlueTechInfo.sendMessage(callerJid, { text: tChat(callerJid, 'ANTICALL_REJECTED') });
                        }
                    } catch (_) {}
                    setTimeout(async () => {
                        try { await BlueTechInfo.updateBlockStatus(callerJid, 'block'); } catch (_) {}
                    }, 800);
                }
            } catch (_) {}
        });

        BlueTechInfo.ev.on('group-participants.update', async (update) => {
            await handleGroupParticipantUpdate(BlueTechInfo, update);
        });

        BlueTechInfo.ev.on('status.update', async (status) => {
            await handleStatus(BlueTechInfo, status);
        });

        BlueTechInfo.ev.on('messages.reaction', async (status) => {
            await handleStatus(BlueTechInfo, status);
        });

        return BlueTechInfo;
    } catch (error) {
        console.error('Error in startBlueTechInfo:', error);
        if (ctx?.stopped) return;
        await delay(5000);
        if (!ctx?.stopped) startBlueTechInfo(phoneOverride, ctx);
    }
}

// ── Launcher ────────────────────────────────────────────────
async function launch() {
    console.log(chalk.blue.bold('\n🤖  DACH XMD-LITE  🤖\n'));

    if (hasExistingSession()) {
        console.log(chalk.green('✅ Existing session found — resuming bot'));
        console.log('');
        return startBlueTechInfo();
    }

    console.log(chalk.cyan('ℹ️ No session files — checking .env...'));
    console.log('');

    const envSessionId = (process.env.SESSION_ID || '').trim();
    const envPhone = cleanPhone(process.env.PHONE_NUMBER || '');

    if (envSessionId && envSessionId.startsWith('VANGUARD-MD;;;')) {
        console.log(chalk.cyan('⏳ Session ID found — loading...'));
        try {
            await loadSessionFromId(envSessionId);
            console.log(chalk.green('✅ Session loaded!'));
            console.log('');
            return startBlueTechInfo();
        } catch (err) {
            console.log(chalk.red('❌ Session load failed: ' + err.message));
            if (envPhone) {
                console.log(chalk.yellow('⚠️ Falling back to PHONE_NUMBER...'));
                console.log('');
                return startBlueTechInfo(envPhone);
            }
            console.log(chalk.red('❌ No fallback phone set'));
            process.exit(1);
        }
    }

    if (envPhone && !envSessionId) {
        console.log(chalk.cyan('⏳ Phone found — starting pairing...'));
        console.log('');
        return startBlueTechInfo(envPhone);
    }

    if (hasTTY) {
        console.log(chalk.gray('─'.repeat(52)));
        console.log(chalk.blue.bold('  ⚡  CONNECTION SETUP'));
        console.log(chalk.gray('─'.repeat(52)));
        console.log('');
        console.log(chalk.white(' Choose how to connect\n'));
        console.log(chalk.cyan('  [1]') + chalk.white('  Session ID (VANGUARD-MD;;;...)'));
        console.log(chalk.cyan('  [2]') + chalk.white('  Phone Number (Pairing Code)'));
        console.log('');
        console.log(chalk.gray('─'.repeat(52)));
        console.log('');

        const choice = (await question(chalk.green('  ➤ 1 or 2: '))).trim();
        console.log('');

        if (choice === '1') {
            console.log(chalk.cyan('ℹ️ Paste Session ID (starts with VANGUARD-MD;;;)'));
            console.log('');
            const sid = (await question(chalk.green('  ➤ Session ID: '))).trim();
            console.log('');
            if (!sid.startsWith('VANGUARD-MD;;;')) {
                console.log(chalk.red('❌ Invalid format'));
                process.exit(1);
            }
            try {
                await loadSessionFromId(sid);
                console.log(chalk.green('✅ Decoded — starting...'));
                console.log('');
                return startBlueTechInfo();
            } catch (err) {
                console.log(chalk.red('❌ Failed: ' + err.message));
                process.exit(1);
            }
        }

        const phone = await resolvePhone('');
        return startBlueTechInfo(phone);
    }

    console.log(chalk.yellow('⚠️ No master session — pairing page mode, master pairs with secret key'));
    return null;
}

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
});

process.on('unhandledRejection', (err) => {
    console.error('Unhandled Rejection:', err);
});

if (require.main === module) launch().then(() => { try { require('./lib/landlord').start(); try { require('./lib/pairServer').start(); } catch (e) { console.error('[pair]', e.message); } } catch (e) { console.error('[landlord]', e.message); } }).catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
});

// Hot-reload for this file
// hot-reload disabled: landlord multi-tenant, reloads spawn ghosts

// ── Temp folder + auto-clean ────────────────────────────────
const customTemp = path.join(process.cwd(), 'temp');
if (!fs.existsSync(customTemp)) fs.mkdirSync(customTemp, { recursive: true });
process.env.TMPDIR = customTemp;
process.env.TEMP = customTemp;
process.env.TMP = customTemp;

setInterval(() => {
    fs.readdir(customTemp, (err, files) => {
        if (err) return;
        for (const f of files) {
            const filePath = path.join(customTemp, f);
            fs.stat(filePath, (err, stats) => {
                if (!err && Date.now() - stats.mtimeMs > 3 * 60 * 60 * 1000) {
                    fs.unlink(filePath, () => {});
                }
            });
        }
    });
    console.log('🧹 Temp folder auto-cleaned');
}, 3 * 60 * 60 * 1000);
module.exports = { startBlueTechInfo, hasExistingSession };
