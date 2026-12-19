'use strict';
const fs = require('fs');
const path = require('path');

function clearDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) return 0;
    let count = 0;
    for (const file of fs.readdirSync(dirPath)) {
        try {
            fs.rmSync(path.join(dirPath, file), { recursive: true, force: true });
            count++;
        } catch (err) { console.error(`Error deleting file ${file}:`, err); }
    }
    return count;
}

async function clearTmpDirectory() {
    return ['tmp', 'temp'].reduce((n, d) => n + clearDirectory(path.join(process.cwd(), d)), 0);
}

async function clearTmpCommand() {
    try {
        const count = await clearTmpDirectory();
        return { type: 'TXT', code: 'CLEARTMP_DONE', data: { count } };
    } catch (e) {
        console.error('[cleartmp] failed:', e?.message || e);
        return { type: 'ERR', code: 'ERROR_IN_COMMAND', data: { error: e.message } };
    }
}

function startAutoClear() {
    const run = () => clearTmpDirectory().catch(e => console.error('[Auto Clear]', e?.message || e));
    run();
    setInterval(run, 6 * 60 * 60 * 1000);
}
startAutoClear();

clearTmpCommand.manifest = { name: 'cleartmp', category:'owner', aliases: [], inputs: '', description: 'Clear tmp/temp directories' };
module.exports = clearTmpCommand;
module.exports.clearTmpCommand = clearTmpCommand;
module.exports.default = clearTmpCommand;
