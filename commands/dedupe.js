'use strict';

async function dedupeCommand(sock, chatId, senderId, message, args) {
    try {
        const json = JSON.stringify(args.quoted, null, 2);
        if (Buffer.byteLength(json, 'utf8') > 3000) {
            return { type: 'DOC', buffer: Buffer.from(json, 'utf8'), fileName: 'content.json',
                     mimetype: 'application/json', quoted: true };
        }
        return { type: 'TXT', text: json, quoted: true };
    } catch (e) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: e.message || String(e) },
            quoted: true
        };
    }
}
dedupeCommand.manifest = { name: 'dedupe', category:'owner', aliases: [], inputs: 'Q', description: 'Dump quoted message JSON' };
module.exports = dedupeCommand;
module.exports.dedupeCommand = dedupeCommand;
module.exports.default = dedupeCommand;
