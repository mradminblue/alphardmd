const settings = require('./settings');
const { tChat } = require('./lib/strings');
require('./config.js');

const fs = require('fs');
const path = require('path');

// ── Owner shell ─────────────────────────────────────────────
const { handleShell } = require('./lib/shell');

// ── Newsletter auto-inject ──────────────────────────────────
const { wrapSockWithNewsletter } = require('./lib/newsletterWrap');

// ── Utility / behaviour handlers ────────────────────────────
const { isBanned } = require('./lib/isBanned');
const { isSudo } = require('./lib/index');
const isOwnerOrSudo = require('./lib/isOwner');
const { extractMentionedJids, extractRawText } = require('./lib/dispatcher');

const { handleAutoread } = require('./commands/autoread');
const { handleAutoreact } = require('./commands/autoreact');
const { handlePresence } = require('./lib/presence');
const { storeMessage, handleMessageRevocation } = require('./commands/antidelete');

// ── Enforcers: commands declare, engine runs ──
const { runEnforcers, hasEnforcerConfig, listEnforcers, getEnforcer, enforcerWorkerFactory } = require('./lib/enforcer');
const { resolveToken, effectiveLocale } = require('./lib/language');
require('./commands/antibadword');
require('./commands/antilink');
require('./commands/antitag');

const { handleMentionDetection } = require('./commands/mention');
const { handleChatbotResponse } = require('./commands/chatbot');
const { handlePromotionEvent } = require('./commands/promote');
const { handleDemotionEvent } = require('./commands/demote');
const { handleJoinEvent, handleLeaveEvent } = require('./lib/groupEvents');
const { handleStatusUpdate } = require('./lib/statusHandler');
const { incrementMessageCount } = require('./commands/topmembers');
const { readState: readPmBlockerState } = require('./commands/pmblocker');
const { handleTicTacToeMove } = require('./commands/tictactoe');
const { updateAdminCacheOnEvent } = require('./lib/isAdmin');

// ── Globals ─────────────────────────────────────────────────
global.packname = settings.packname;
global.author = settings.author;
global.channelLink = "https://whatsapp.com/channel/0029Vb6RoNb0bIdgZPwcst2Y";
global.ytch = "Mr Admin Blue";

const getChannelInfo = () => {
    const ctx = typeof global.getNewsletterContext === 'function'
        ? global.getNewsletterContext()
        : undefined;
    return ctx ? { contextInfo: ctx } : {};
};

// ── Main message handler ────────────────────────────────────
async function handleMessages(sock, messageUpdate, printLog) {
    let chatId = null;
    let message = null;

    try {
        const { messages, type } = messageUpdate;
        if (type !== 'notify') return;

        message = messages[0];
        if (!message?.message) return;

        await handleAutoread(sock, message);
        try { await handleAutoreact(sock, message); } catch {}
        storeMessage(sock, message);

        if (message.message?.protocolMessage?.type === 0) {
            await handleMessageRevocation(sock, message);
            return;
        }

        chatId = message.key.remoteJid;
        if (!message.key.fromMe) { try { await handlePresence(sock, chatId); } catch {} }
        wrapSockWithNewsletter(sock);

        const senderId = message.key.participant || message.key.remoteJid;
        const isGroup = chatId.endsWith('@g.us');
        const senderIsSudo = await isSudo(senderId);
        const senderIsOwnerOrSudo = await isOwnerOrSudo(senderId, sock, chatId);
        const isOwnerOrSudoCheck = message.key.fromMe || senderIsOwnerOrSudo;

        // ── ENFORCERS (early guard) ─────────────────────────
        if (isGroup && !isOwnerOrSudoCheck && hasEnforcerConfig(chatId)) {
            try {
                const handled = await runEnforcers(sock, message);
                if (handled) return;
            } catch (e) {
                console.error('[enforcers] runEnforcers failed:', e?.message || e);
            }
        }

        // ── MODE CHECK ──────────────────────────────────────
        let mode = global.getMode ? global.getMode() : 'public';
        let allowed = false;
        if (mode === 'public') allowed = true;
        if (mode === 'private') allowed = isOwnerOrSudoCheck;
        if (mode === 'group') allowed = isGroup || isOwnerOrSudoCheck;
        if (mode === 'dm') allowed = !isGroup || isOwnerOrSudoCheck;
        if (!allowed) return;

        // ── Button responses ────────────────────────────────
        if (message.message?.buttonsResponseMessage) {
            const buttonId = message.message.buttonsResponseMessage.selectedButtonId;
            if (buttonId === 'channel') {
                await sock.sendMessage(chatId, {
                    text: tChat(chatId, 'JOIN_CHANNEL',{url:'https://whatsapp.com/channel/0029Vb6RoNb0bIdgZPwcst2Y'})
                }, { quoted: message });
                return;
            }
            if (buttonId === 'owner') {
                const ownerFn = require('./commands/owner');
                const fn = typeof ownerFn === 'function' ? ownerFn : ownerFn.ownerCommand;
                if (typeof fn === 'function') await fn(sock, chatId);
                return;
            }
            if (buttonId === 'support') {
                await sock.sendMessage(chatId, {
                    text: tChat(chatId, 'SUPPORT_LINK',{url:'https://chat.whatsapp.com/L3Ffs0kD6xj3zRb2lExrC7'})
                }, { quoted: message });
                return;
            }
        }

        // ── CAPTURE RAW MESSAGE (unwraps viewOnce / ephemeral / documentWithCaptionMessage) ──
        const rawText = extractRawText(message);
        const lowerText = rawText.toLowerCase();

        // ── Ban check (allow unban bypass) ──────────────────
        
        
        const prefix = typeof global.getPrefix === 'function' ? global.getPrefix() : '.';
        let isUnbanAttempt = false;
        if (prefix !== '') {
            isUnbanAttempt = 
                rawText.startsWith(prefix) && rawText.slice(prefix.length).toLowerCase().startsWith('unban');
        } else {
            isUnbanAttempt = lowerText.split(/\s+/)[0] === 'unban';
                
        }

        if (isBanned(senderId) && !isUnbanAttempt) {
            if (Math.random() < 0.1) {
                await sock.sendMessage(chatId, {
                    text: tChat(chatId, 'BANNED_USER'),
                    ...getChannelInfo()
                });
            }
            return;
        }

        // ── TicTacToe moves ─────────────────────────────────
        if (/^[1-9]$/.test(lowerText) || ['surrender','rendirse','give up','me rindo','abandonar'].includes(lowerText)) {
            await handleTicTacToeMove(sock, chatId, senderId, lowerText);
            return;
        }

        if (!message.key.fromMe) incrementMessageCount(chatId, senderId);

        // ── PM blocker ──────────────────────────────────────
        if (!isGroup && !message.key.fromMe && !senderIsSudo) {
            try {
                const pmState = readPmBlockerState();
                if (pmState.enabled) {
                    await sock.sendMessage(chatId, {
                        text: pmState.message || tChat(chatId, 'PM_BLOCKED_DEFAULT')
                    });
                    await new Promise(r => setTimeout(r, 1500));
                    try { await sock.updateBlockStatus(chatId, 'block'); } catch (_) {}
                    return;
                }
            } catch (_) {}
        }

        // ── OWNER SHELL ("> command") ───────────────────────
        if (await handleShell(sock, chatId, senderId, message, rawText)) return;

        // ── Determine command / non-command ─────────────────
        let body = null;

        if (prefix !== '') {
            if (rawText.startsWith(prefix)) {
            
           
                body = rawText.slice(prefix.length).trim();
            }
        } else {
            const firstWord = rawText.split(/\s+/)[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            if (resolveToken(chatId, firstWord)) {
                body = rawText;
            }
        }

        // ── Not a command → chatbot / moderation ────────────
        if (!body) {
            if (isGroup) {
                await handleMentionDetection(sock, chatId, message);
            }
            const _botMentions = extractMentionedJids(message);
            const _botCmd = await handleChatbotResponse(sock, chatId, senderId, message, _botMentions);
            if (_botCmd && _botCmd.command && global.commandFiles && global.commandFiles.has(_botCmd.command)) {
                try {
                    const _mod = require(`./commands/${_botCmd.command}.js`);
                    const _fn = global.resolveCommandFn(_mod, _botCmd.command);
                    if (typeof _fn === 'function') {
                        const _wrapped = global.wrapCommand(_botCmd.command, _fn);
                        await _wrapped(sock, chatId, senderId, message, _botCmd.args || [], _botMentions, {
                            prefixUsed: '',
                            aliasUsed: _botCmd.command,
                            skipDispatcher: true,
                            locale: effectiveLocale(chatId)
                        });
                    } else {
                        console.error(`[chatbot-dispatch] ${_botCmd.command}: no valid export function found`);
                    }
                } catch (err) {
                    console.error(`[chatbot-dispatch] ${_botCmd.command} failed:`, err);
                }
            }
            return;
        }

        // ── Parse command ───────────────────────────────────
        const parts = body.split(/\s+/);
        const aliasRaw = parts[0];
        const cmdName = resolveToken(chatId, aliasRaw);
        if (!cmdName) return;
        const args = parts.slice(1);
        const mentionedJids = extractMentionedJids(message);

        // ── Enforcer command ────────────────────────────────
        if (listEnforcers().includes(cmdName)) {
            const enforcer = getEnforcer(cmdName);
            if (enforcer?.manifest) {
                const worker = enforcerWorkerFactory(cmdName);
                worker.manifest = enforcer.manifest;
                const wrapped = global.wrapCommand(cmdName, worker);
                await wrapped(sock, chatId, senderId, message, args, mentionedJids, {
                    prefixUsed: prefix,
                    aliasUsed: aliasRaw,
                    locale: effectiveLocale(chatId)
                });
                return;
            }
        }

        // ── Command file lookup ─────────────────────────────
        if (!global.commandFiles || !global.commandFiles.has(cmdName)) {
            return;
        }

        // ── Load, wrap, run ─────────────────────────────────
        try {
            const mod = require(`./commands/${cmdName}.js`);
            const fn = global.resolveCommandFn(mod, cmdName);
            if (typeof fn !== 'function') {
                console.error(`[cmd] ${cmdName}: no valid export function found`);
                return;
            }
            const wrapped = global.wrapCommand(cmdName, fn);
            await wrapped(sock, chatId, senderId, message, args, mentionedJids, {
                prefixUsed: prefix,
                aliasUsed: aliasRaw,
                locale: effectiveLocale(chatId)
            });
        } catch (err) {
            console.error(`[cmd] ${cmdName} failed:`, err);
            try {
                await sock.sendMessage(chatId, {
                    text: tChat(chatId, 'COMMAND_FAILED'),
                    ...getChannelInfo()
                });
            } catch (_) {}
        }

    } catch (error) {
        console.error('❌ Error in message handler:', error.message);
        if (chatId) {
            try {
                await sock.sendMessage(chatId, {
                    text: tChat(chatId, 'ERROR_PROCESSING'),
                    ...getChannelInfo()
                });
            } catch (_) {}
        }
    }
}

// ── Group participant updates ───────────────────────────────
async function handleGroupParticipantUpdate(sock, update) {
    try {
        const { id, participants, action, author } = update;
        if (!id.endsWith('@g.us')) return;

        try { updateAdminCacheOnEvent(id, participants, action, sock.user?.lid || sock.user?.id); } catch (_) {}

        let mode = global.getMode ? global.getMode() : 'public';
        const shouldNotify = (mode === 'public' || mode === 'group');

        if (action === 'promote') {
            if (!shouldNotify) return;
            await handlePromotionEvent(sock, id, participants, author);
            return;
        }
        if (action === 'demote') {
            if (!shouldNotify) return;
            await handleDemotionEvent(sock, id, participants, author);
            return;
        }
        if (action === 'add') {
            await handleJoinEvent(sock, id, participants);
        }
        if (action === 'remove') {
            await handleLeaveEvent(sock, id, participants);
        }
    } catch (error) {
        console.error('Error in handleGroupParticipantUpdate:', error);
    }
}

module.exports = {
    handleMessages,
    handleGroupParticipantUpdate,
    handleStatus: async (sock, status) => {
        await handleStatusUpdate(sock, status);
    }
};
