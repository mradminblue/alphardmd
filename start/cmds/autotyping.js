/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/cmds/autotyping.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

const db = require('../../start/Core/databaseManager'); // Import your database manager

async function handleAutoTyping(m, sock) {
    try {
        const botNumber = await sock.decodeJid(sock.user.id);
        
        // ✅ GET AUTO-TYPING SETTING FROM SQLITE
        const autoTyping = await db.get(botNumber, 'autoTyping', false);
        
        // Check if auto-typing is enabled
        if (!autoTyping) {
            return;
        }
        const autoRecording = await db.get(botNumber, 'autorecording', false);
        if (autoRecording) return; // recording owns the presence slot

        // Don't respond to own messages
        if (m.key.fromMe) return;

        if (m.isGroup && (m.participantsCount || 0) > 50) return;

        // Send typing indicator
        await sock.sendPresenceUpdate('composing', m.chat);
        
        // Stop typing after 5 seconds
        setTimeout(async () => {
            await sock.sendPresenceUpdate('paused', m.chat);
        }, 5000);
        
    } catch (error) {
        console.error("❌ Error in auto-typing:", error);
    }
}

module.exports = { handleAutoTyping };