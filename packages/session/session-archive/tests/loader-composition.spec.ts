/**
 * REAL-composition proof: the shipped plugin shape (settings provider +
 * session store + jsonl persistence + session-archive) boots through the
 * vendored Loader, the function plugin's namespace survives (no default
 * export), the `session-archive` settings namespace registers with schema
 * defaults, and one archive dispatch driven by the `agent/status` idle
 * contract commits the flushed session log into a real git worktree.
 */

import { execFile as execFileCallback } from 'node:child_process'
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { settingsNamespace } from '@deepseek-ai/dsh-settings'
import SettingsFileProvider from '@deepseek-ai/dsh-settings-file'
import * as SessionArchivePlugin from '@deepseek-ai/dsh-session-archive'
import SessionStore from '@deepseek-ai/dsh-session'
import PersistenceJsonl from '@deepseek-ai/dsh-session-persistence-jsonl'

const run = promisify(execFileCallback)

let root: string | undefined
let context: Context | undefined

afterEach(async () => {
  vi.useRealTimers()
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

/** Boot the plugin stack through the vendored Loader from a YAML leaf. */
async function load(dshHome: string, sessionsRoot: string): Promise<Context> {
  const yaml = [
    '- id: settings',
    '  name: dsh-settings-file',
    '  config:',
    `    file: ${JSON.stringify(join(dshHome, 'settings.yaml'))}`,
    '- id: session-store',
    '  name: dsh-session',
    '- id: persistence',
    '  name: dsh-session-persistence-jsonl',
    '  config:',
    `    root: ${JSON.stringify(sessionsRoot)}`,
    '- id: session-archive',
    '  name: dsh-session-archive',
    '',
  ]
  await writeFile(join(root!, 'cordis.yml'), yaml.join('\n'))

  context = new Context()
  context.baseUrl = pathToFileURL(root!).href + '/'
  await context.plugin(Loader)
  context.loader.builtins.include = Include
  const modules = new Map<string, unknown>([
    ['dsh-settings-file', SettingsFileProvider],
    ['dsh-session', SessionStore],
    ['dsh-session-persistence-jsonl', PersistenceJsonl],
    ['dsh-session-archive', SessionArchivePlugin],
  ])
  context.loader.internal = {
    version: 'v2',
    async import(specifier: string) {
      if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`)
      return modules.get(specifier)
    },
  } as unknown as NonNullable<typeof context.loader.internal>
  await context.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(join(root!, 'cordis.yml')).href } })
  await context.loader.await()
  return context
}

describe('session-archive real composition', () => {
  it('registers the namespace with schema defaults through the Loader', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-session-archive-loader-'))
    const dshHome = join(root, 'home')
    await mkdir(dshHome, { recursive: true })
    const loaded = await load(dshHome, join(dshHome, 'sessions'))

    const descriptor = loaded.settings.describe().find(d => d.ns === settingsNamespace('session-archive'))
    expect(descriptor?.value).toEqual({
      enabled: true,
      archiveDir: 'dsh-sessions',
      commitMessage: 'chore(session-archive): auto-archive session {sessionId}',
      remotes: [],
    })
  })

  it('archives the flushed session log into the worktree on the idle contract', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-session-archive-idle-'))
    const dshHome = join(root, 'home')
    const worktree = join(root, 'worktree')
    const sessionsRoot = join(dshHome, 'sessions')
    await mkdir(worktree, { recursive: true })
    await run('git', ['init', '-b', 'main'], { cwd: worktree })
    await run('git', ['config', 'user.email', 'test@example.com'], { cwd: worktree })
    await run('git', ['config', 'user.name', 'Test'], { cwd: worktree })
    await run('git', ['commit', '--allow-empty', '-m', 'root'], { cwd: worktree })

    const loaded = await load(dshHome, sessionsRoot)
    const session = loaded.sessions.create(SessionId('session-00000000-0000-4000-8000-000000000001'), {
      meta: { cwd: worktree },
    })
    session.append('turn/start', { turn: 1 })
    session.append('user/message', createUserMessage({
      content: [{ type: 'text', text: 'archive me' }],
      source: { kind: 'user' },
    }), { surfaceOp: 'append' })
    session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })

    // The idle contract the plugin listens on carries the agent handle; the
    // archive path reads only `agent.session` from it, so a minimal real
    // Session-backed stand-in exercises the same listener branch.
    loaded.emit('agent/status', { agent: { session }, status: 'idle' } as never)

    await vi.waitFor(async () => {
      const out = await run('git', ['log', '--oneline', '-1'], { cwd: worktree })
      expect(out.stdout).toContain('session-archive')
    }, { timeout: 15_000 })

    const archived = await stat(join(
      worktree,
      'dsh-sessions/projects/worktree/sessions/session-00000000-0000-4000-8000-000000000001.jsonl.zstd',
    ))
    expect(archived.size).toBeGreaterThan(0)
  })
})
