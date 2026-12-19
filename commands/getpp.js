'use strict';
async function getppCommand(sock, chatId, senderId, message, args) {
    const target = args.user || args.target;
    if (!target) return { type:'ERR', code:'MENTION_WARN', quoted:true };
    try {
        const url = await sock.profilePictureUrl(target, 'image');
        if (!url) throw new Error('none');
        return { type:'IMG', url, quoted:true, code:'GETPP_CAPTION',
            data: { user:String(target).split('@')[0] }, mentions:[target] };
    } catch (e) {
        return { type:'ERR', code:'NOT_FOUND', data: { query:target }, quoted:true };
    }
}
getppCommand.manifest = { name:'getpp', category:'owner', aliases:[], inputs:'@|PN', description:'Get profile photo', captions:{ USAGE:'{usage}' } };
module.exports = getppCommand;
module.exports.getppCommand = getppCommand;
module.exports.getpp = getppCommand;
module.exports.default = getppCommand;
