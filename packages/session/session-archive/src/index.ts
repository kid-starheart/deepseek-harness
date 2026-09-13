/**
 * The session-archive plugin: when an agent falls idle after a completed
 * conversation, mirror its session log, storage indexes, and referenced
 * attachments into the project's git worktree and commit (optionally push)
 * them, so every conversation trace is durable in the project's own git
 * remotes. Behavior is driven entirely by the `session-archive` settings
 * namespace (settings card editable, default on).
 *
 * @module @deepseek-ai/dsh-session-archive
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import type {} from '@deepseek-ai/dsh-settings'
import { settingsNamespace } from '@deepseek-ai/dsh-settings'
import type { SessionHeader } from '@deepseek-ai/dsh-session'
import { SessionArchiveSettingsSchema, SESSION_ARCHIVE_NAMESPACE } from './settings.ts'
import { archivePaths, copyAttachments, copySessionLog, copyStorages } from './archive.ts'
import { commit, enqueue, git, originPushUrls, pushAll, stage, worktreeRoot } from './git.ts'

/** Cordis plugin name. */
export const name = 'session-archive'

/** Settings drive the namespace; the persistence service locates artifacts. */
export const inject = ['settings', 'sessionPersistence', 'sessions']

/** Resolve the worktree's current branch name for the push refspec. */
async function currentBranch(worktree: string): Promise<string> {
  const branch = await git(worktree, ['branch', '--show-current'])
  return branch === '' ? 'master' : branch
}

/** Read a session's raw decompressed log text through the persistence service. */
async function rawSessionText(ctx: Context, id: SessionHeader['id']): Promise<string | undefined> {
  if (!ctx.sessionPersistence.supportsRawArtifacts) return undefined
  try {
    return (await ctx.sessionPersistence.readRaw(id))?.content
  } catch {
    return undefined
  }
}

/**
 * One archive dispatch for one session. Runs on the worktree's serialized
 * queue so parallel idle agents in one worktree cannot race on the git
 * index; every failure is contained by the caller.
 */
async function archiveOne(
  ctx: Context,
  header: SessionHeader,
  logPath: string,
  archiveDir: string,
  commitMessage: string,
  remotes: readonly string[],
): Promise<void> {
  const worktree = header.cwd === undefined ? undefined : await worktreeRoot(header.cwd)
  if (worktree === undefined) return
  const { archiveRoot, project } = archivePaths(header, worktree, archiveDir)

  await enqueue(worktree, async () => {
    await copySessionLog({ kind: 'jsonl', path: logPath }, archiveRoot, project, header.id)
    await copyStorages(dshHomePath(''), archiveRoot)
    const raw = await rawSessionText(ctx, header.id)
    if (raw !== undefined) await copyAttachments(dshHomePath(''), archiveRoot, raw)

    if (!await stage(worktree, `${archiveDir}/`)) return
    const message = commitMessage.replaceAll('{sessionId}', header.id)
    if (await commit(worktree, message) === undefined) return
    const targets = remotes.length > 0 ? remotes : await originPushUrls(worktree)
    if (targets.length > 0) await pushAll(worktree, targets, await currentBranch(worktree))
  })
}

/**
 * Mount the archive listeners: register the settings namespace and archive on
 * every agent idle transition.
 * @param ctx - host plugin context.
 */
export function apply(ctx: Context): void {
  const scope = ctx.settings.register(settingsNamespace(SESSION_ARCHIVE_NAMESPACE), SessionArchiveSettingsSchema)

  ctx.on('agent/status', (payload) => {
    const settings = scope.get()
    if (payload.status !== 'idle' || !settings.enabled) return
    const session = payload.agent.session
    const location = ctx.sessionPersistence.locate(session.header)
    if (location === undefined) return
    // Flush first: the durable artifact must hold the closing turn before the
    // copy takes it. Idle already observed quiescence, but the persistence
    // write-behind drains asynchronously of the loop.
    void ctx.sessions
      .flush(session)
      .then(() => archiveOne(
        ctx,
        session.header,
        location.path,
        settings.archiveDir,
        settings.commitMessage,
        settings.remotes,
      ))
      .catch((error: unknown) => {
        ctx.logger.warn(`session-archive: archiving "${session.header.id}" failed: ${String(error)}`)
      })
  })
}
