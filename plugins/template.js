/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/template.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

/*ALPHARD MD*/
// TEMPLATE: copy this file, rename command + db key, build your feature.

module.exports = [
    {
        command: ['feature'],
        operate: async ({ sock, m, reply, prefix, args, db, Access, botNumber }) => {
            if (!Access) return reply(global.mess.owner);

            const mode = args[0]?.toLowerCase();
            if (!mode || !['on', 'off'].includes(mode)) {
                const current = await db.get(botNumber, 'FEATURE_X', false);
                return reply(`❌ Usage: ${prefix}feature <on/off>\n\nCurrent: ${current ? 'ON ✅' : 'OFF ❌'}`);
            }

            const boolValue = mode === 'on';
            await db.set(botNumber, 'FEATURE_X', boolValue);
            reply(`✅ Feature ${boolValue ? 'enabled' : 'disabled'}`);
        }
    }
];
