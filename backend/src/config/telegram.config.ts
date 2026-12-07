export interface TelegramConfig {
    botToken: string;
    chatId: string;
}

/**
 * Telegram bot used for the notifications, from env vars. Null (channel disabled) unless both
 * TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set: a half configuration sends nothing.
 */
export function readTelegramConfig(env: NodeJS.ProcessEnv): TelegramConfig | null {
    const botToken = env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = env.TELEGRAM_CHAT_ID?.trim();
    if (!botToken || !chatId) return null;
    return { botToken, chatId };
}
