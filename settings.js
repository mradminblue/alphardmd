/*
 * ALPHARD MD Bot - A WhatsApp Bot
 * Copyright (c) 2026 mradminblue
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the MIT License.
 *
 * This project is public and open source. You are free to edit,
 * modify, and improve the code as you wish.
 *
 * Credits:
 * - Baileys Library by @adiwajshing
 * - Pair Code implementation & ephemeral media unwrapping
 *   inspired by Lord Mega 𓃵
 * - Mr Admin Blue
 * - Blue Tech Info
 */

// settings.js
// credit by ALPHARD MD 

const settings = {
  SESSION_ID: "", // enter here your session id
  ownername: "ᴍʀᴀᴅᴍɪɴʙʟᴜᴇ",
  botname: "ᴜʟᴛʀᴀ-ᴍᴅ",
  prefa: ['.', '!'],
  owner: [""]
};

// Export settings for use in other modules
module.exports = { settings };

// Watch for changes to this file and reload if updated
const fs = require('fs');
let file = require.resolve(__filename);
fs.watchFile(file, () => {
  fs.unwatchFile(file);
  console.log('\x1b[0;32m' + __filename + ' \x1b[1;32mupdated!\x1b[0m');
  delete require.cache[file];
  require(file);
});
