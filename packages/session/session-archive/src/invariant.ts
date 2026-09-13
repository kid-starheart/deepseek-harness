/**
 * Package-owned invariant companion for `@deepseek-ai/dsh-session-archive`.
 * @module @deepseek-ai/dsh-session-archive/invariant
 */

/* jscpd:ignore-start */
import type { Context } from '@deepseek-ai/cordis'
import type { InvariantInstaller } from '@deepseek-ai/dsh-invariants'

const PACKAGE_NAME = '@deepseek-ai/dsh-session-archive'

/** Cordis companion plugin name. */
export const name = 'session-archive-invariant'
/** Service required before the companion can reserve package ownership. */
export const inject = ['invariants']

/**
 * No runtime invariant: the plugin's durable effect is a git commit whose
 * authority is the worktree's own object database and remote refs, and every
 * session fact it copies is owned and runtime-checked by dsh-session (header
 * validation) and dsh-session-persistence (artifact location, raw read). The
 * serialized per-worktree queue is observable only through process-local
 * interleavings, so no cross-service event relation needs enforcement here.
 */
const install: InvariantInstaller = () => {}

/**
 * Register this package's invariant companion.
 * @param ctx - Cordis context carrying the invariant service.
 * @returns the installed registration's disposer after setup succeeds.
 */
export const apply = (ctx: Context): Promise<() => void> =>
  Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install))
/* jscpd:ignore-end */
