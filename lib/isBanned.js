const configManager = require('./configManager');
function isBanned(userId) {
    try {
        const bannedUsers = configManager.getJson('data/banned.json', []);
        return Array.isArray(bannedUsers) && bannedUsers.includes(userId);
    } catch (error) {
        console.error('Error checking banned status:', error);
        return false;
    }
}
module.exports = { isBanned };
