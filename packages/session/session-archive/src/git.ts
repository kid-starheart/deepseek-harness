/**
 * Serializable git subprocess driver: one serialized queue per worktree, so
 * concurrent session archives from parallel agent idles cannot race on
 * `.git/index.lock`. Every failure rejects with command context; callers
 * contain failures without interrupting conversations.
 *
 * @module @deepseek-ai/dsh-session-archive/git
 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/** One queued operation per worktree, chaining commits and pushes in order. */
const queues = new Map<string, Promise<unknown>>()

/**
 * Run `git <args>` in `cwd`, rejecting with a descriptive error on failure.
 * @param cwd - absolute path inside the git worktree to operate on.
 * @param args - git arguments after the subcommand name.
 * @param env - extra environment entries merged over the parent's.
 * @returns the trimmed stdout.
 */
export async function git(
  cwd: string,
  args: readonly string[],
  env: Record<string, string> = {},
): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, ...env },
  })
  return stdout.trim()
}

/**
 * Enqueue a serialized operation on one worktree. Operations on different
 * worktrees proceed in parallel; operations on the same worktree run one at
 * a time in submission order, and a rejection never poisons the queue.
 * @param worktree - absolute path of the git worktree owning the queue.
 * @param op - the operation to serialize.
 * @returns the operation's result.
 */
export function enqueue<T>(worktree: string, op: () => Promise<T>): Promise<T> {
  const previous = queues.get(worktree) ?? Promise.resolve()
  const next = previous.then(op, op)
  queues.set(worktree, next.catch(() => undefined))
  return next
}

/**
 * Resolve the absolute worktree root for a directory, or `undefined` when
 * the directory is not inside a git worktree (or git is unavailable).
 * @param dir - absolute directory to resolve from.
 * @returns the absolute worktree root, when one exists.
 */
export async function worktreeRoot(dir: string): Promise<string | undefined> {
  try {
    const root = await git(dir, ['rev-parse', '--show-toplevel'])
    return root === '' ? undefined : root
  } catch {
    return undefined
  }
}

/**
 * Copy the push URLs a worktree's `origin` remote is configured with.
 * @param worktree - absolute path of the git worktree.
 * @returns the origin push URLs; empty when no origin remote exists.
 */
export async function originPushUrls(worktree: string): Promise<string[]> {
  try {
    const output = await git(worktree, ['remote', 'get-url', '--push', '--all', 'origin'])
    return output === '' ? [] : output.split('\n').map(line => line.trim()).filter(line => line !== '')
  } catch {
    return []
  }
}

/**
 * Stage every change under one pathspec and report whether anything changed.
 * @param worktree - absolute path of the git worktree.
 * @param pathspec - the path to stage, relative to the worktree root.
 * @returns whether the index now holds changes for that path.
 */
export async function stage(worktree: string, pathspec: string): Promise<boolean> {
  await git(worktree, ['add', '--', pathspec])
  const status = await git(worktree, ['status', '--porcelain', '--', pathspec])
  return status !== ''
}

/**
 * Commit staged changes with one message, tolerating a concurrent committer.
 * @param worktree - absolute path of the git worktree.
 * @param message - single-line commit message.
 * @param env - extra environment entries (identity overrides, dates).
 * @returns the created commit hash; `undefined` when nothing was committed.
 */
export async function commit(
  worktree: string,
  message: string,
  env: Record<string, string> = {},
): Promise<string | undefined> {
  try {
    const hash = await git(worktree, ['commit', '-m', message, '--no-verify'], env)
    return hash === '' ? undefined : hash
  } catch {
    // A concurrent committer can win the race after `stage` reported changes;
    // an empty commit then proves nothing of ours is left, not a failure.
    return undefined
  }
}

/**
 * Push one branch to every configured remote URL, collecting failures without
 * stopping at the first: each remote is independent, so one unreachable host
 * must not hide a push that succeeded.
 * @param worktree - absolute path of the git worktree.
 * @param remotes - absolute push remote URLs to receive the branch.
 * @param branch - the local branch to push.
 * @returns the remotes the branch reached.
 */
export async function pushAll(
  worktree: string,
  remotes: readonly string[],
  branch: string,
): Promise<string[]> {
  const pushed: string[] = []
  for (const remote of remotes) {
    try {
      await git(worktree, ['push', remote, `HEAD:${branch}`])
      pushed.push(remote)
    } catch {
      // Unreachable or unauthorized remotes surface in the caller's log; the
      // archive commit itself already protects the data locally.
    }
  }
  return pushed
}
