/**
 * The `session-archive` settings namespace: schema and defaults shared by the
 * Host plugin registration and the browser settings card.
 *
 * @module @deepseek-ai/dsh-session-archive/settings
 */

import z from '@deepseek-ai/schemastery'

/** Settings namespace owned by the session-archive plugin. */
export const SESSION_ARCHIVE_NAMESPACE = 'session-archive'

/** Resolved settings shape for the `session-archive` namespace. */
export interface SessionArchiveSettings {
  /** Master switch; archives only when true. */
  enabled: boolean
  /** Archive directory inside the session's git worktree, relative POSIX path. */
  archiveDir: string
  /** Commit message template; `{sessionId}` substitutes the session id. */
  commitMessage: string
  /** Push remote URLs; empty falls back to the worktree's `origin` push URLs. */
  remotes: string[]
}

/** Absolute default for the archive directory inside the worktree. */
export const DEFAULT_ARCHIVE_DIR = 'dsh-sessions'

/** Default commit message template. */
export const DEFAULT_COMMIT_MESSAGE = 'chore(session-archive): auto-archive session {sessionId}'

/**
 * Schemastery schema for the namespace; also the wire envelope the browser
 * scope validates against. `remotes` stays a plain string list so the card can
 * add/edit/remove entries without a per-remote object shape.
 */
export const SessionArchiveSettingsSchema: z<SessionArchiveSettings> = z.object({
  enabled: z.boolean().default(true),
  archiveDir: z.string().default(DEFAULT_ARCHIVE_DIR),
  commitMessage: z.string().default(DEFAULT_COMMIT_MESSAGE),
  remotes: z.array(z.string()).default([]),
})
