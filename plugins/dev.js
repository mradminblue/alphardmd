/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/dev.js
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
        command: ['dev', 'developer'],
        operate: async ({ sock, m, reply }) => {
            try {
                const devInfo = {
                    name: "ᴍʀᴀᴅᴍɪɴʙʟᴜᴇ",
                    number: "254110442027",
                    email: "mradminblue@gmail.com",
                    organization: "BLUE TECH INFO",
                    note: "Bot Developer"
                };

                const vcard = [
                    'BEGIN:VCARD',
                    'VERSION:3.0',
                    `FN:${devInfo.name}`,
                    `N:;${devInfo.name};;;`,
                    `ORG:${devInfo.organization}`,
                    `TEL;type=CELL;type=VOICE;waid=${devInfo.number}:+${devInfo.number}`,
                    `EMAIL;type=INTERNET:${devInfo.email}`,
                    `NOTE:${devInfo.note}`,
                    'END:VCARD'
                ].join('\r\n');

                await sock.sendMessage(m.chat, {
                    contacts: {
                        displayName: devInfo.name,
                        contacts: [{ displayName: devInfo.name, vcard }]
                    }
                }, { quoted: m });

                await sock.sendMessage(m.chat, {
                    text: `👨‍💻 *Developer Information*\n\n• *Name:* ${devInfo.name}\n• *Contact:* wa.me/${devInfo.number}\n• *Role:* ${devInfo.note}\n• *Organization:* ${devInfo.organization}\n• *Email:* ${devInfo.email}`,
                    mentions: [m.sender]
                }, { quoted: m });

            } catch (error) {
                console.error('Error in dev command:', error);
                reply('Dev error: ' + (error.message || error));
            }
        }
    }
];
