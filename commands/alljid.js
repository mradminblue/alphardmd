'use strict';

async function alljidCommand(sock) {
    try {
        const entries = Object.entries(await sock.groupFetchAllParticipating() || {});
        if (!entries.length) return { type: 'ERR', code: 'ALLJID_EMPTY', quoted: true };

        const items = entries.map(([jid, meta], i) =>
            ({ n: i + 1, subject: meta?.subject || '-', jid }));
        const pages = [];
        let current = [];
        let len = 0;
        for (const item of items) {
            const est = item.subject.length + item.jid.length + 16;
            if (len + est > 3400 && current.length) {
                pages.push(current);
                current = [];
                len = 0;
            }
            current.push(item);
            len += est;
        }
        if (current.length) pages.push(current);

        return pages.map((page, i) => ({
            type: 'TXT',
            code: i === pages.length - 1 ? 'ALLJID_LAST_PAGE' : 'ALLJID_PAGE',
            data: { list: page },
            quoted: true
        }));
    } catch (e) {
        console.error('[alljid] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message }, quoted: true };
    }
}
alljidCommand.manifest = { name: 'alljid', category:'owner', aliases: [], inputs: '', description: 'List all group JIDs' };
module.exports = alljidCommand;
module.exports.alljidCommand = alljidCommand;
module.exports.default = alljidCommand;
