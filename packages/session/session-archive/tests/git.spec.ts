/**
 * Behavior tests for the session-archive git driver: staging, commit, and
 * push against real temporary git worktrees and a bare remote, plus the
 * serialized-queue and attachment-copy units.
 */

import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { copyAttachments } from '../src/archive.ts'
import { commit, enqueue, git, originPushUrls, pushAll, stage, worktreeRoot } from '../src/git.ts'

let base: string
let worktree: string
let bare: string

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'session-archive-'))
  bare = join(base, 'bare.git')
  worktree = join(base, 'worktree')
  await mkdir(worktree, { recursive: true })
  await git(base, ['init', '--bare', bare])
  await git(worktree, ['init', '-b', 'main'])
  await git(worktree, ['config', 'user.email', 'test@example.com'])
  await git(worktree, ['config', 'user.name', 'Test'])
  await git(worktree, ['remote', 'add', 'origin', bare])
})

afterAll(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('git driver', () => {
  it('reports no worktree outside a repository', async () => {
    expect(await worktreeRoot(tmpdir())).toBeUndefined()
  })

  it('stages only the archive pathspec and reports change presence', async () => {
    await writeFile(join(worktree, 'unrelated.txt'), 'local code\n')
    await mkdir(join(worktree, 'dsh-sessions/projects/app/sessions'), { recursive: true })
    await writeFile(join(worktree, 'dsh-sessions/projects/app/sessions/session-1.jsonl.zstd'), 'log-bytes')
    expect(await stage(worktree, 'dsh-sessions/')).toBe(true)
    expect(await stage(worktree, 'dsh-sessions/')).toBe(true) // still staged, still present
    expect(await commit(worktree, 'chore(session-archive): test')).toBeDefined()
    // The unrelated file was never staged.
    const status = await git(worktree, ['status', '--porcelain'])
    expect(status).toContain('unrelated.txt')
  })

  it('skips committing when nothing changed', async () => {
    expect(await stage(worktree, 'dsh-sessions/')).toBe(false)
  })

  it('pushes to the configured origin and reports it', async () => {
    const urls = await originPushUrls(worktree)
    expect(urls).toEqual([bare])
    const pushed = await pushAll(worktree, urls, 'main')
    expect(pushed).toEqual([bare])
    const remoteHead = await git(worktree, ['ls-remote', bare, 'refs/heads/main'])
    expect(remoteHead).not.toBe('')
  })

  it('collects only successful remotes on partial failure', async () => {
    const pushed = await pushAll(worktree, [join(base, 'missing.git'), bare], 'main')
    expect(pushed).toEqual([bare])
  })

  it('serializes concurrent operations per worktree', async () => {
    let inside = 0
    let maxInside = 0
    const op = async (id: number): Promise<number> => {
      inside += 1
      maxInside = Math.max(maxInside, inside)
      await new Promise(resolve => setTimeout(resolve, 5))
      inside -= 1
      return id
    }
    const results = await Promise.all([1, 2, 3, 4].map(id => enqueue(worktree, () => op(id))))
    expect(results).toEqual([1, 2, 3, 4])
    expect(maxInside).toBe(1)
    // A rejected operation does not poison the queue.
    const poisoned = enqueue(worktree, async () => { throw new Error('boom') })
    await expect(poisoned).rejects.toThrow('boom')
    await expect(enqueue(worktree, () => Promise.resolve('after'))).resolves.toBe('after')
  })
})

describe('copyAttachments', () => {
  it('mirrors each referenced object once, skipping missing objects', async () => {
    const dshHome = join(base, 'home')
    const archiveRoot = join(base, 'archive')
    const objectDir = join(dshHome, 'attachments/v1/objects/ab')
    await mkdir(objectDir, { recursive: true })
    const objectPath = join(objectDir, 'b'.repeat(64))
    await writeFile(objectPath, 'png-bytes')
    const raw = JSON.stringify({
      a: 'attachments/v1/objects/ab/' + 'b'.repeat(64),
      b: 'attachments/v1/objects/ab/' + 'b'.repeat(64), // duplicate reference
      c: 'attachments/v1/objects/cd/' + 'd'.repeat(64), // absent on disk
    })
    await copyAttachments(dshHome, archiveRoot, raw)
    const copied = await readFile(join(archiveRoot, 'attachments/v1/objects/ab', 'b'.repeat(64)))
    expect(copied.toString('utf8')).toBe('png-bytes')
    // The absent object (cd/…) was skipped without failing the archive.
    await expect(readFile(join(archiveRoot, 'attachments/v1/objects/cd', 'd'.repeat(64))))
      .rejects.toThrow()
  })
})
