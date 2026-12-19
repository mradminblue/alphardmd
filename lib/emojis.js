'use strict';
const fs = require('fs');
const path = require('path');

let EMOJIS = ['😀'];
try {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'emojis.json'), 'utf8'));
  if (Array.isArray(data) && data.length) EMOJIS = data;
} catch (_) {}

function randomEmoji() {
  return EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
}

module.exports = { randomEmoji };
