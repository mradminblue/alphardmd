'use strict';

const fs = require('fs');
const path = require('path');

const tenant = require('../lib/tenant');
const { getOwnerNumber } = require('../lib/isOwner');
const digits = (s) => String(s || '').replace(/[^0-9]/g, '');
function guard(senderId, message) {
    if (!tenant.isMaster()) return 'BOT_MASTER_ONLY';
    if (!message?.key?.fromMe && digits(senderId) !== getOwnerNumber()) return 'BOT_OWNER_ONLY';
    return null;
}

// ── Command ──────────────────────────────────────────────
//
// .getfile <filename|path>
//
// Dispatcher owns validation via F: args.free is the query.
// Engine owns permission via S label.
// Command owns search + read only.
//

const EXT_ORDER = { '.js': 0, '.json': 1, '.txt': 2 };
const MIME = {
    '.js': 'application/javascript', '.json': 'application/json',
    '.html': 'text/html', '.txt': 'text/plain',
    '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png',
    '.webp': 'image/webp', '.gif': 'image/gif',
    '.mp4': 'video/mp4', '.mp3': 'audio/mpeg',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.pdf': 'application/pdf', '.zip': 'application/zip'
};

function searchFiles(query, rootDir) {
    const lowerQuery = String(query || '').toLowerCase().replace(/\\/g, '/').trim();
    if (!lowerQuery) return [];
    const allowNodeModules = lowerQuery.includes('node_modules');
    const variants = new Set([lowerQuery]);
    if (!path.extname(lowerQuery)) {
        variants.add(lowerQuery + '.js');
        variants.add(lowerQuery + '.json');
        variants.add(lowerQuery + '.txt');
    }
    const matches = [];
    const seen = new Set();
    function walk(dir) {
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
        for (const entry of entries) {
            if (entry.name === '.git' || entry.name === 'temp' || entry.name === 'session') continue;
            if (entry.name === 'node_modules' && !allowNodeModules) continue;
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(fullPath);
            } else if (entry.isFile() && !seen.has(fullPath)) {
                const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/').toLowerCase();
                const base = entry.name.toLowerCase();
                for (const v of variants) {
                    if (rel === v || rel.endsWith('/' + v) || base === v) {
                        matches.push(fullPath);
                        seen.add(fullPath);
                        break;
                    }
                }
            }
        }
    }
    walk(rootDir);
    matches.sort((a, b) => {
        const aE = EXT_ORDER[path.extname(a).toLowerCase()] ?? 3;
        const bE = EXT_ORDER[path.extname(b).toLowerCase()] ?? 3;
        return aE !== bE ? aE - bE : a.localeCompare(b);
    });
    return matches;
}

function fileResult(filePath) {
    const stat = fs.statSync(filePath);
    if (stat.size > 60 * 1024 * 1024) {
        throw new Error(`${(stat.size / 1024 / 1024).toFixed(2)} MB > 60 MB`);
    }
    const ext = path.extname(filePath).toLowerCase();
    const fileName = path.basename(filePath);
    const buffer = fs.readFileSync(filePath);
    const mimetype = MIME[ext] || 'application/octet-stream';
    if (['.jpg', '.jpeg', '.png'].includes(ext)) {
        return { type: 'IMG', buffer, quoted: true };
    }
    if (ext === '.mp4' || ext === '.gif') {
        return { type: 'VID', buffer, gifPlayback: ext === '.gif', quoted: true };
    }
    if (ext === '.webp') {
        return {
            type: 'SEQ',
            items: [
                { type: 'STK', buffer, quoted: true },
                { type: 'DOC', buffer, fileName, mimetype, quoted: true }
            ]
        };
    }
    return { type: 'DOC', buffer, fileName, mimetype, quoted: true };
}

async function getfileCommand(sock, chatId, senderId, message, args, mentionedJids, meta) {
    const denied = guard(senderId, message);
    if (denied) return { type: 'TXT', code: denied, data: {}, quoted: true };
    try {
        const requested = args.free.trim();
        const projectRoot = path.join(__dirname, '..');
        const directPath = path.resolve(projectRoot, requested);
        let filePath = null;

        if (directPath !== projectRoot && !directPath.startsWith(projectRoot + path.sep)) {
            throw new Error(requested);
        }
        if (fs.existsSync(directPath) && fs.statSync(directPath).isFile()) {
            filePath = directPath;
        }

        if (!filePath) {
            const matches = searchFiles(requested, projectRoot);
            if (matches.length === 0) {
                return { type: 'TXT', code: 'NOT_FOUND', data: { query: requested }, quoted: true };
            }
            if (matches.length > 1) {
                const list = matches.slice(0, 30)
                    .map(f => path.relative(projectRoot, f).replace(/\\/g, '/'))
                    .join('\n');
                return { type: 'TXT', text: list, quoted: true };
            }
            filePath = matches[0];
        }

        return fileResult(filePath);
    } catch (e) {
        return {
            type: 'ERR',
            code: 'ERROR_IN_COMMAND',
            data: { error: e.message || String(e) },
            quoted: true
        };
    }
}

getfileCommand.manifest = {
    name: 'getfile', category:'owner',
    aliases: [],
    inputs: 'F',
    description: 'Send a project file by name or path'
};

module.exports = getfileCommand;
module.exports.getfileCommand = getfileCommand;
module.exports.default = getfileCommand;
