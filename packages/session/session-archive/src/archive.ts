/**
 * Archive plan: the file copy step of session archiving — session log, storage
 * indexes, and referenced attachments from `~/.dsh/` into the project
 * worktree's archive directory, mirroring the layout the manual archive
 * established (`projects/<name>/sessions/`, `storages/`, `attachments/v1/`).
 *
 * @module @deepseek-ai/dsh-session-archive/archive
 */

import { copyFile, mkdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { SessionHeader } from '@deepseek-ai/dsh-session'
import type { SessionLocation } from '@deepseek-ai/dsh-session-persistence'

/** Archive-relative names for the storage index files mirrored per archive. */
const STORAGE_FILES = ['session_projcache.json', 'message_feedback.json', 'workspace.json'] as const

/**
 * Derive the archive project name for a session cwd: the last path segment of
 * the session's project directory, so distinct projects stay distinct in the
 * archive even when several projects archive into one worktree.
 * @param cwd - the session's absolute project directory.
 * @returns the archive directory name for that project.
 */
export function projectName(cwd: string): string {
  return basename(cwd)
}

/**
 * Copy one file into the archive, creating parent directories on demand.
 * @param source - absolute source path.
 * @param destination - absolute destination path inside the archive.
 */
async function copyInto(source: string, destination: string): Promise<void> {
  await mkdir(dirname(destination), { recursive: true })
  await copyFile(source, destination)
}

/**
 * Copy the session's event-log artifact into the archive. The verbatim
 * backend bytes (still compressed) are the archival record; the copy is the
 * same file DSH reads back on restore.
 * @param location - the backend-resolved artifact location.
 * @param archiveRoot - absolute archive directory inside the worktree.
 * @param project - archive project name for this session.
 * @param sessionId - the session id, used as the file stem.
 * @returns the absolute archived copy path.
 */
export async function copySessionLog(
  location: SessionLocation,
  archiveRoot: string,
  project: string,
  sessionId: string,
): Promise<string> {
  const destination = join(archiveRoot, 'projects', project, 'sessions', `${sessionId}.jsonl.zstd`)
  await copyInto(location.path, destination)
  return destination
}

/**
 * Mirror the three storage index files into the archive. Each call copies the
 * current files; a file that does not exist on this machine is skipped, not
 * fatal — the archive keeps whatever that deployment has.
 * @param dshHome - absolute `~/.dsh` root.
 * @param archiveRoot - absolute archive directory inside the worktree.
 */
export async function copyStorages(dshHome: string, archiveRoot: string): Promise<void> {
  for (const name of STORAGE_FILES) {
    await copyInto(join(dshHome, 'storages', name), join(archiveRoot, 'storages', name)).catch(() => undefined)
  }
}

/**
 * Copy the attachment objects a session log references into the archive's
 * content-addressed mirror. References are read from the session's raw text;
 * zstd frames are detected by their magic prefix so no decompression
 * dependency is needed here. A missing object file is skipped (the log keeps
 * the reference; the archive simply lacks that one object).
 * @param dshHome - absolute `~/.dsh` root.
 * @param archiveRoot - absolute archive directory inside the worktree.
 * @param rawText - the session's raw decompressed JSONL text.
 */
export async function copyAttachments(
  dshHome: string,
  archiveRoot: string,
  rawText: string,
): Promise<void> {
  const seen = new Set<string>()
  for (const match of rawText.matchAll(/attachments\/v1\/objects\/([0-9a-f]{2})\/([0-9a-f]{64})/g)) {
    const relative = `attachments/v1/objects/${match[1]}/${match[2]}`
    if (seen.has(relative)) continue
    seen.add(relative)
    await copyInto(
      join(dshHome, relative),
      join(archiveRoot, relative),
    ).catch(() => undefined)
  }
}

/**
 * Assemble the archive destination paths for one session.
 * @param header - the session's immutable creation header.
 * @param worktree - absolute git worktree root.
 * @param archiveDir - archive directory relative to the worktree.
 * @returns the absolute archive root and the session's archive project name.
 */
export function archivePaths(
  header: SessionHeader,
  worktree: string,
  archiveDir: string,
): { archiveRoot: string; project: string } {
  // The caller skips `_no-cwd` sessions: their archive grouping would be a
  // literal `undefined` basename and they own no worktree to archive into.
  return { archiveRoot: join(worktree, archiveDir), project: projectName(header.cwd ?? '_no-cwd') }
}
