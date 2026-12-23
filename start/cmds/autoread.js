/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: start/cmds/autoread.js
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

async function handleAutoRead(m, sock) {
    try {
        const botNumber = await sock.decodeJid(sock.user.id);
        
        // ✅ GET AUTO-READ SETTING FROM SQLITE
        const autoread = await db.get(botNumber, 'autoread', false);
        
        // Check if auto-read is enabled
        if (!autoread) {
            return;
        }

        // Don't mark bot's own messages as read
        if (m.key.fromMe) return;

        // Mark message as read - CORRECT BAILEYS METHOD
        await sock.readMessages([m.key]);
        
    } catch (error) {
        console.error("❌ Error in auto-read:", error);
    }
}

module.exports = { handleAutoRead };