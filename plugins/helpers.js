/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * File: plugins/helpers.js
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credit: Mr Admin Blue
 * Team: Blue Tech Info
 *
 * © ALPHARD MD is awesome 🔥
 */

const fs = require('fs');

module.exports = [

{
    command: ['helpers'],
    operate: async ({ sock, m, reply, args }) => {
        const search = (args && args.length) ? args.join(" ").toLowerCase() : "";

        // Check if global.helpersList exists and is an array
        const helpersList = Array.isArray(global.mess.helpersList) ? global.mess.helpersList : [];

        const filtered = helpersList.filter(helper =>
            helper && helper.country && (helper.country.toLowerCase().includes(search))
        );

        if (!filtered.length) {
            return reply(`x No helper found for "${search}".\nTry using: *.helpers* to see all.`);
        }
        
        filtered.sort((a, b) => (a.country || "").localeCompare(b.country || ""));

        let text = `*🌍 ALPHARD MD Verified Helpers*\n\n`;
        filtered.forEach((helper, index) => {
            text += `${index + 1}. ${helper.flag || ""} *${helper.country || "N/A"}*\n   • ${helper.name || "N/A"}: ${helper.number || "N/A"}\n\n`;
        });

        text += `✅ sock Team\n`;
        text += `📢 For more information and updates? Follow our channel:\n👉 https://whatsapp.com/channel/0029Vb6RoNb0bIdgZPwcst2Y\n`;
        text += `⚠️ Charges may apply depending on the service provided.`;

        reply(text);
    }
},
{
        command: ['devold'],
        operate: async ({ sock, mentionedJid, quoted, m, reply }) => {
          try {
    const devInfo = {
      name: "ᴍʀᴀᴅᴍɪɴʙʟᴜᴇ",      
      number: "254110442027",
      email: "mradminblue@gmail.com",  
      organization: "BLUE TECH INFO",
      note: "Bot Developer"
    };

    // Create vCard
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
    ].join('
');

    // Send as contact card
    await sock.sendMessage(
      m.chat, 
      {
        contacts: {
          displayName: devInfo.name,
          contacts: [{
            displayName: devInfo.name,
            vcard: vcard
          }]
        },
        contextInfo: {
          mentionedJid: [m.sender],
          externalAdReply: {
            title: `Developer Contact`,
            body: `Contact ${devInfo.name} for support`,
            thumbnail: fs.readFileSync('./start/lib/Media/Images/alphard1.jpg'), 
            mediaType: 1,
            renderLargerThumbnail: true
          }
        }
      },
      { quoted: m }
    );

    await sock.sendMessage(
      m.chat,
      { 
        text: `👨‍💻 *Developer Information*\n\n` +
              `• *Name:* ${devInfo.name}\n` +
              `• *Contact:* wa.me/${devInfo.number}\n` +
              `• *Role:* ${devInfo.note}\n` +
              `• *Organization:* ${devInfo.organization}\n` +
              `• *Email:* ${devInfo.email}`,
              
        mentions: [m.sender]
      },
      { quoted: m }
    );

  } catch (error) {
    console.error('Error in dev command:', error);
    reply('Dev error: ' + (error.message || error));
  }
 }
}

]