/**
 * DACH XMD LITE - Newsletter Auto-Inject Wrapper
 * Wraps sock.sendMessage so every outbound message gets the newsletter
 * contextInfo injected automatically — unless the caller already set one.
 * Uses global.getNewsletterContext() only. No hardcoded JID/name.
 */

function wrapSockWithNewsletter(sock) {
    if (!sock || typeof sock.sendMessage !== 'function') return sock;

    // Idempotent - only wrap once per socket
    if (sock._newsletterWrapped) return sock;
    sock._newsletterWrapped = true;

    // Save original (bound so `this` is preserved)
    const originalSendMessage = sock.sendMessage.bind(sock);

    sock.sendMessage = function (jid, content, options) {
        try {
            // Only inject for plain object content, no arrays, no existing contextInfo
            if (
                content &&
                typeof content === 'object' &&
                !Array.isArray(content) &&
                !content.contextInfo
            ) {
                if (typeof global.getNewsletterContext === 'function') {
                    const ctx = global.getNewsletterContext();
                    if (ctx) {
                        content = { ...content, contextInfo: ctx };
                    }
                }
            }
        } catch (_) {
            // Never let injection break the send
        }

        return originalSendMessage(jid, content, options);
    };

    return sock;
}

module.exports = { wrapSockWithNewsletter };
