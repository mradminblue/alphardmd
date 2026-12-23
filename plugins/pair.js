/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/pair.js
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

module.exports = [
    {
        command: ['pair', 'pairsite', 'session', 'getsession'],
        operate: async ({ sock, m }) => {
            const text = `*Pair Site Unconfigured Yet*
Will be implemented Soon

Get your session ID from
https://vanguardmdpair.onrender.com/

⚠️ Don't Share it to untrusted persons ⚠️`;

            await sock.sendMessage(m.chat, { text }, { quoted: m });
        }
    }
];
