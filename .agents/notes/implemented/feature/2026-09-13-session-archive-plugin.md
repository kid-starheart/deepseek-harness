# Agent Note: Session archive plugin

Status: implemented

English | [中文](2026-09-13-session-archive-plugin.zh.md)

## Problem

The user wants every completed conversation's full record — session log, storage indexes, and attachment objects — automatically committed to the current project's git repository and pushed to the configured remotes, with no manual step. The previous flow was a hand-run script: after each conversation, copy the zstd log from `~/.dsh/sessions` into the `dsh-sessions/` directory, then commit and push — easy to forget and not reusable. The archive must be a verbatim byte-for-byte copy of the raw log (private-repository use, no redaction), and concurrent idle agents sharing one worktree must have their git operations serialized.

## Decision

**One Host function plugin listening on the `agent/status` idle transition as the sole trigger.** `dsh-session-archive` named-exports `name`/`inject`/`apply` with `inject` declaring `settings`, `sessionPersistence`, `sessions`. The idle event's `agent.session` is the archive subject; `ctx.sessions.flush(session)` runs first so the on-disk log is complete, then the archive pipeline runs. No default export, so the Loader keeps the function plugin's namespace.

**Settings-driven, with schema defaults on and the remote list defaulting empty.** The `session-archive` namespace registers with `dsh-settings`: `enabled` (default `true`), `archiveDir` (default `dsh-sessions`), `commitMessage` (with a `{sessionId}` placeholder), and `remotes` (default `[]`). An empty `remotes` falls back to the worktree's `origin` push URL list — the user's repository already expresses dual remotes through its `pushurl` multi-push config, and the plugin must not restate it; explicit configuration pushes each URL in turn and accepts any git hosting service. No concrete URL is hardcoded into the schema defaults.

**The archive is verbatim copies of four things.** The session log lands at `projects/<worktree directory name>/sessions/<sessionId>.jsonl.zstd`; the three storage index JSONs (session_projcache, message_feedback, workspace) mirror under `storages/`; attachments copy by parsing `attachments/v1/objects/<xx>/<sha>` references out of the raw log text, deduplicated. `readRaw` runs only when the persistence backend declares `supportsRawArtifacts` (the jsonl backend does); a failure degrades to skipping attachments without affecting the log archive.

**Git operations go through a promise queue serialized per worktree.** Multiple agents idling concurrently may share one worktree; the queue keys on the worktree path to mutually exclude stage/commit/push, preventing `.git/index.lock` races. The commit uses `--no-verify` and tolerates the "nothing to commit" race (caught and treated as no change); pushes try each remote independently and collect the successes, so one remote failing does not block the others. Detached HEAD or a session outside a worktree skips the push.

**The settings card reuses ui-settings-plugins' CardForm machinery.** `SessionArchiveCard` registers in the `settings.plugin.item` slot (order 30) and reads/writes through `ctx.settingsScope.bind({namespace})`. The `remotes` field renders as a multi-line text control (one URL per line) with a card-layer spec converting between text lines and the string array; the `enabled` switch renders as a true/false text field. Chinese product copy, English comments, following the existing card structure.

## Alternatives considered

**A turn-end hook inside agent-loop.** Rejected: AGENTS.md forbids loop changes for new behavior; `agent/status` is a documented extension point and goal-round-driver already proves the consumer pattern.

**Serializing the session log into readable JSON before committing.** Rejected: the user explicitly requires verbatim complete records (private repository, sensitive content unredacted); a direct zstd copy is both faithful and consistent with the storage format.

**Hardcoding the remote URL list into the plugin Config.** Rejected: URLs are deployment-varying; the schema defaults empty with origin push-URL fallback, keeping the repository's own pushurl config the single source of truth, while the settings card provides edit and delete.

**A per-worktree lock file.** Rejected: an in-process promise queue suffices (a single-process Cordis app); a file lock adds cleanup for zero benefit.

## Consequences

- Every completed conversation in a git worktree leaves an archive commit on the worktree's branch and a copy on each configured remote; the session log, the three storage indexes, and every referenced attachment object are recoverable from the repository alone.
- Archive failures never disturb the conversation: each dispatch logs a warning and exits, and the next idle transition retries naturally.
- Repositories that never opted in via the settings card gain archive commits once the plugin is in the bundle; disabling is a one-field settings change.

## Follow-ups

- The plugin ships only in the web-app bundle; other bundles wire it the same two places — `cordis.patch.yml` and the resolver manifest dependency.
- An in-progress session archives a snapshot on every idle (only the last is complete); the README records that limitation.
