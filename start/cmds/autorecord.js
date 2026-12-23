/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/cmds/autorecord.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

const db = require('../../start/Core/databaseManager');

async function handleAutoRecording(m, sock) {
    try {
        const botNumber = await sock.decodeJid(sock.user.id);
        
        // ✅ GET AUTO-RECORDING SETTING FROM SQLITE
        const autorecording = await db.get(botNumber, 'autorecording', false);
        
        // Check if auto-recording is enabled
        if (!autorecording) {
            return;
        }

        // Don't respond to own messages
        if (m.key.fromMe) return;

        if (m.isGroup && (m.participantsCount || 0) > 50) return;

        // Send recording indicator (voice message recording)
        await sock.sendPresenceUpdate('recording', m.chat);
        
        // Stop recording after 5 seconds
        setTimeout(async () => {
            await sock.sendPresenceUpdate('paused', m.chat);
        }, 5000);
        
    } catch (error) {
        console.error("❌ Error in auto-recording:", error);
    }
}

module.exports = { handleAutoRecording };