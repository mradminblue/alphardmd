/**
 * DACH XMD LITE - Owner Shell
 * Runs shell commands, REAL owner only (fromMe or exact ownerNumber match)
 * NOT sudo. NOT isOwnerOrSudo.
 */

const { exec } = require('child_process');
const settings = require('../settings');
const { tChat } = require('./strings');
const tenant = require('./tenant');

async function handleShell(sock, chatId, senderId, message, body) {
    // Must start with "> " to be a shell command
    if (!body || typeof body !== 'string' || !body.startsWith('> ')) return false;
    if (!tenant.isMaster()) return true; // tenants are fromMe in their own session, that is not master

    // REAL OWNER ONLY - fromMe or exact match on ownerNumber
    const senderNumber = String(senderId || '').split('@')[0].split(':')[0];
    const ownerNumber = String(settings.ownerNumber || '').trim();
    const isRealOwner = message.key.fromMe === true ||
                        (ownerNumber && senderNumber === ownerNumber);

    if (!isRealOwner) {
        // Handled but silently skipped - no reply, no error
        return true;
    }

    const command = body.slice(2).trim();
    if (!command) return true;

    console.log(`[SHELL] ${senderId}: ${command}`);

    return await new Promise((resolve) => {
        exec(command, { timeout: 10000, maxBuffer: 1024 * 1024 }, async (error, stdout, stderr) => {
            try {
                let output = String(stdout || '');
                if (stderr) output += String(stderr);

                if (error) {
                    const combined = (tChat(chatId, 'SHELL_ERROR') + '\n' + (error.message || '') + '\n' + output).slice(0, 4000);
                    await sock.sendMessage(chatId, { text: combined });
                } else if (!output.trim()) {
                    await sock.sendMessage(chatId, { text: tChat(chatId, 'SHELL_DONE_NO_OUTPUT') });
                } else if (output.length > 4000) {
                    await sock.sendMessage(chatId, {
                        document: Buffer.from(output, 'utf8'),
                        fileName: 'output.txt',
                        mimetype: 'text/plain',
                        caption: tChat(chatId, 'SHELL_OUTPUT_CAPTION')
                    });
                } else {
                    await sock.sendMessage(chatId, { text: '```\n' + output + '\n```' });
                }
            } catch (e) {
                console.error('[SHELL] send error:', e);
            }
            resolve(true);
        });
    });
}

module.exports = { handleShell };