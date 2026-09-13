/** The session-archive card's staged form over the `session-archive` namespace. */

import type { SettingsScope, SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import { CardForm, textField, type CardActions, type CardFieldSpec, type CardFieldState, type CardShell } from './card-form.ts'

/**
 * Namespace of the session-archive plugin. Spelled here rather than imported:
 * a client package must not depend on a Host package; the Host plugin
 * registers the same value through its own schema.
 */
export const SESSION_ARCHIVE_NS = 'session-archive'

/** The session-archive fields this card edits — the namespace's whole schema. */
export interface SessionArchiveSettings {
  /** Master switch. */
  enabled?: boolean
  /** Archive directory relative to the session's git worktree. */
  archiveDir?: string
  /** Commit message template; `{sessionId}` substitutes the session id. */
  commitMessage?: string
  /** Push remote URLs, one per line in the card's text control. */
  remotes?: string[]
}

/** What the session-archive card renders. */
export interface SessionArchiveCardState extends CardShell {
  /** Master switch. */
  enabled: CardFieldState
  /** Archive directory. */
  archiveDir: CardFieldState
  /** Commit message template. */
  commitMessage: CardFieldState
  /** Remote URL list. */
  remotes: CardFieldState
}

/** The registration-side face the session-archive card's slot entry injects. */
export interface SessionArchiveCardFace extends CardActions {
  hooks: {
    /** Card snapshot bound by the renderer as useSessionArchiveCard. */
    sessionArchiveCard: SnapshotStore<SessionArchiveCardState>
  }
}

/** One text line per configured remote URL; blank lines drop out. */
function remotesField(field: string): CardFieldSpec {
  return {
    field,
    format: value => Array.isArray(value) ? value.join('\n') : '',
    parse: (text) => {
      const lines = text.split('\n').map(line => line.trim()).filter(line => line !== '')
      return lines.length === 0 ? { kind: 'clear' } : { kind: 'set', value: lines }
    },
  }
}

/** `true` / `false` drafts; anything else blocks the save. */
function booleanField(field: string): CardFieldSpec {
  return {
    field,
    format: value => value === true ? 'true' : 'false',
    parse: (text) => {
      if (text === 'true') return { kind: 'set', value: true }
      if (text === 'false') return { kind: 'set', value: false }
      return undefined
    },
  }
}

/** Bridges the `session-archive` scope onto the session-archive card's staged form. */
export class SessionArchiveCardController {
  private readonly form: CardForm<SessionArchiveSettings>
  private readonly store: SnapshotStore<SessionArchiveCardState>

  /** @param scope - the bound settings scope for the `session-archive` namespace. */
  constructor(scope: SettingsScope<SessionArchiveSettings>) {
    this.form = new CardForm(scope, [
      booleanField('enabled'),
      textField('archiveDir'),
      textField('commitMessage'),
      remotesField('remotes'),
    ])
    this.store = this.form.bind(() => this.projection())
  }

  private projection(): SessionArchiveCardState {
    return {
      ...this.form.shell(),
      enabled: this.form.field('enabled'),
      archiveDir: this.form.field('archiveDir'),
      commitMessage: this.form.field('commitMessage'),
      remotes: this.form.field('remotes'),
    }
  }

  /**
   * Build the face the card's slot registration injects.
   * @returns the card's snapshot and its form actions.
   */
  inject(): SessionArchiveCardFace {
    return { hooks: { sessionArchiveCard: this.store }, ...this.form.actions() }
  }
}
