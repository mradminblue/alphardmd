/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/antiviewonce.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */


// Antiviewonce — forwards view-once messages directly to self DM (owner).
// Toggle: .antiviewonce on / off / status (owner/sudo only via Access)
// Uses early upsert hook in index.js — no storage, fire-and-forget.
// Android 14 browser spoof in index.js is what makes view-once download work.

module.exports = [
    {
        command: ['antiviewonce', 'autoviewonce'],
        operate: async ({ sock, m, reply, prefix, args, db, Access, botNumber }) => {
            if (!Access) return reply(global.mess.owner);

            const mode = args[0]?.toLowerCase();
            if (!mode || !['on', 'off', 'status'].includes(mode)) {
                const current = await db.get(botNumber, 'ANTIVIEWONCE', false);
                return reply(
                    `👁️ *Antiviewonce*\n\n` +
                    `Status: ${current ? 'ON ✅' : 'OFF ❌'}\n\n` +
                    `Usage: ${prefix}antiviewonce <on|off|status>\n\n` +
                    `When ON, every view-once (image, video, audio, text) is forwarded to your own DM.`
                );
            }

            if (mode === 'status') {
                const current = await db.get(botNumber, 'ANTIVIEWONCE', false);
                return reply(`👁️ Antiviewonce: ${current ? 'ON ✅' : 'OFF ❌'}`);
            }

            const boolValue = mode === 'on';
            const current = await db.get(botNumber, 'ANTIVIEWONCE', false);
            if (current === boolValue) {
                return reply(`ℹ️ Antiviewonce is already ${boolValue ? 'ON' : 'OFF'}`);
            }

            await db.set(botNumber, 'ANTIVIEWONCE', boolValue);
            reply(`✅ Antiviewonce ${boolValue ? 'enabled' : 'disabled'}`);
        }
    }
];
