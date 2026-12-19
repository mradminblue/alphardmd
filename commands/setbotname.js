'use strict';
const cm = require('../lib/configManager');
const err = (error) => ({ type:'ERR', code:'ERROR_IN_COMMAND', data: { error }, quoted:true });

async function setbotnameCommand(sock, chatId, senderId, message, args) {
    const name = (args.free || '').trim();
    try {
        if (!name) return { type:'TXT', code:'BOTNAME_CURRENT', quoted:true,
            data: { name: cm.get('botName') || 'DACH XMD LITE' } };
        if (name.toLowerCase() === 'reset') cm.reset('botName');
        else if (name.length < 3 || name.length > 30) return err('Bot name must be 3-30 chars');
        else cm.set('botName', name);
        return { type:'TXT', code:'MISSION_COMPLETE', quoted:true };
    } catch (e) {
        console.error('[setbotname] failed:', e?.message || e);
        return err(e.message);
    }
}
setbotnameCommand.manifest = { name:'setbotname', category:'owner', aliases:[], inputs:'F?', description:'Show or set bot name (reset for default)', captions:{ USAGE:'{usage}' } };
module.exports = setbotnameCommand;
module.exports.setbotnameCommand = setbotnameCommand;
module.exports.setbotname = setbotnameCommand;
module.exports.default = setbotnameCommand;
