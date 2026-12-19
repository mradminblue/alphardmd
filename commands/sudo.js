'use strict';
const { addSudo, removeSudo, getSudoList } = require('../lib/index');
const { getJson } = require('../lib/configManager');
const err = (code, data) => ({ type:'ERR', code, data, quoted:true });

async function sudoCommand(sock, chatId, senderId, message, args) {
    const sub = args.choice;
    try {
        if (sub === 'list') {
            const list = await getSudoList();
            if (!list.length) return err('LIST_EMPTY', {});
            return { type:'TXT', code:'LIST', quoted:true, data:{
                count:list.length,
                list: list.map((j, i) => `${i + 1}. @${String(j).split('@')[0]}`).join(String.fromCharCode(10))
            }, mentions:list };
        }
        const target = args.user || args.target;
        if (!target) return err('MENTION_WARN');
        const current = await getSudoList();
        if (sub === 'add') {
            if (current.includes(target)) return err('ALREADY_ADDED', { target });
            await addSudo(target);
            return { type:'TXT', code:'ADDED', quoted:true, data: { target } };
        }
        const owners = getJson('data/owner.json', []);
        const digits = String(target).split('@')[0].replace(/\D/g, '');
        if (Array.isArray(owners) && owners.map(String).includes(digits)) {
            return err('ERROR_IN_COMMAND', { error:'OWNER_CANNOT_BE_REMOVED' });
        }
        if (!current.includes(target)) return err('NOT_IN_LIST', { target });
        await removeSudo(target);
        return { type:'TXT', code:'REMOVED', quoted:true, data: { target } };
    } catch (e) {
        console.error('[sudo] failed:', e?.message || e);
        return err('ERROR_IN_COMMAND', { error:e.message });
    }
}
sudoCommand.manifest = { name:'sudo', category:'owner', aliases:[], inputs:'C(add,del,remove,list) @?|PN?', description:'Manage sudo users', captions:{ USAGE:'{usage}' } };
module.exports = sudoCommand;
module.exports.sudoCommand = sudoCommand;
module.exports.default = sudoCommand;
