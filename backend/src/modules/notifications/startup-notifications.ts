/**
 * Whether the backend tells the super-admin it started or failed to start. Only in production: in
 * development the backend restarts on every change (watch mode) and fails on purpose or by
 * mistake, which would flood the chat with messages that mean nothing.
 */
export function startupNotificationsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
    return env.NODE_ENV === 'production';
}
