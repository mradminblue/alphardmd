const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

async function stickerTelegramCommand(sock, chatId, senderId, message, args, mentionedJids) {
    try {
        const packName = new URL(args.url).pathname.split('/addstickers/')[1].replace(/\/$/, '');
        const botToken = process.env.TG_BOT_TOKEN || '';
        if (!botToken) return { type:'ERR', code:'TG_NO_TOKEN', quoted:true };

        try {
            const response = await fetch(
                `https://api.telegram.org/bot${botToken}/getStickerSet?name=${encodeURIComponent(packName)}`,
                { method: "GET", headers: { "Accept": "application/json", "User-Agent": "Mozilla/5.0" } }
            );

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const stickerSet = await response.json();

            if (!stickerSet.ok || !stickerSet.result) {
                throw new Error('Invalid sticker pack or API response');
            }

            const out=[{type:'TXT',quoted:true,code:'TG_FOUND',data:{count:stickerSet.result.stickers.length}}];

            const tmpDir = path.join(process.cwd(), 'tmp');
            if (!fs.existsSync(tmpDir)) {
                fs.mkdirSync(tmpDir, { recursive: true });
            }

            let successCount = 0;

            for (let i = 0; i < stickerSet.result.stickers.length; i++) {
                try {
                    const sticker = stickerSet.result.stickers[i];
                    const fileId = sticker.file_id;

                    const fileInfo = await fetch(`https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`);
                    if (!fileInfo.ok) continue;
                    const fileData = await fileInfo.json();
                    if (!fileData.ok || !fileData.result.file_path) continue;

                    const fileUrl = `https://api.telegram.org/file/bot${botToken}/${fileData.result.file_path}`;
                    const imageResponse = await fetch(fileUrl);
                    const imageBuffer = await imageResponse.buffer();

                    const tempInput = path.join(tmpDir, `temp_${Date.now()}_${i}`);
                    const tempOutput = path.join(tmpDir, `sticker_${Date.now()}_${i}.webp`);

                    fs.writeFileSync(tempInput, imageBuffer);

                    const isAnimated = sticker.is_animated || sticker.is_video;

                    const ffmpegCommand = isAnimated
                        ? `ffmpeg -i "${tempInput}" -vf "scale=512:512:force_original_aspect_ratio=decrease,fps=15,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000" -c:v libwebp -preset default -loop 0 -vsync 0 -pix_fmt yuva420p -quality 75 -compression_level 6 "${tempOutput}"`
                        : `ffmpeg -i "${tempInput}" -vf "scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000" -c:v libwebp -preset default -loop 0 -vsync 0 -pix_fmt yuva420p -quality 75 -compression_level 6 "${tempOutput}"`;

                    await new Promise((resolve, reject) => {
                        exec(ffmpegCommand, (error) => {
                            if (error) {
                                console.error('FFmpeg error:', error);
                                reject(error);
                            } else resolve();
                        });
                    });

                    const webpBuffer = fs.readFileSync(tempOutput);
                    out.push({type:'STK',buffer:webpBuffer,emojis:[sticker.emoji||'🤖']});
                    successCount++;

                    try {
                        fs.unlinkSync(tempInput);
                        fs.unlinkSync(tempOutput);
                    } catch (err) {
                        console.error('Error cleaning up temp files:', err);
                    }
                } catch (err) {
                    console.error(`Error processing sticker ${i}:`, err);
                    continue;
                }
            }

            out.push({type:'TXT',quoted:true,code:'TG_DONE',data:{success:successCount,total:stickerSet.result.stickers.length}});
            return out;
        } catch (error) {
            throw new Error(`Failed to process sticker pack: ${error.message}`);
        }
    } catch (error) {
        console.error('Error in stickertelegram command:', error);
        return { type:'ERR', code:'TG_FAILED', quoted:true };
    }
}

stickerTelegramCommand.manifest = { name: 'stickertelegram', category:'sticker', aliases: ['tgsticker', 'tg'], inputs: 'UTg', description: 'Download Telegram sticker pack', captions:{} };
module.exports = stickerTelegramCommand;
module.exports.stickerTelegramCommand = stickerTelegramCommand;
module.exports.default = stickerTelegramCommand;
