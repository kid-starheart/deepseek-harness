/** The session-archive plugin's card: conversation-trace archiving into project git. */

import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { ValueField } from './fields.tsx'
import { PluginCard } from './PluginCard.tsx'
import type { SessionArchiveCardFace } from './session-archive-card-controller.ts'
import type {} from './slot-contract.ts'

/** Props the renderer binds for the session-archive card. */
export type SessionArchiveCardProps =
  PropsRuntime<'settings.plugin.item'>
  & PropsLocale<'settings.plugins'>
  & InjectFace<SessionArchiveCardFace>

/**
 * Render the session-archive card.
 * @param props - locale copy, the card snapshot, and its form actions.
 * @returns the card.
 */
export function SessionArchiveCard(props: SessionArchiveCardProps) {
  const { t } = props
  const state = props.useSessionArchiveCard(snapshot => snapshot)
  const disabled = !state.writable
  return (
    <PluginCard
      t={t}
      titleKey="sessionArchiveTitle"
      descriptionKey="sessionArchiveDescription"
      state={state}
      onSave={props.save}
      onDiscard={props.discard}
    >
      <ValueField
        id="plugin-config-session-archive-enabled"
        label={t('sessionArchiveEnabled')}
        hint={t('sessionArchiveEnabledHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('sessionArchiveInvalidBoolean')}
        disabled={disabled}
        {...state.enabled}
        onEdit={(text) => { props.edit('enabled', text) }}
        onReset={() => { props.resetField('enabled') }}
      />
      <ValueField
        id="plugin-config-session-archive-dir"
        label={t('sessionArchiveDir')}
        hint={t('sessionArchiveDirHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidText')}
        disabled={disabled}
        {...state.archiveDir}
        onEdit={(text) => { props.edit('archiveDir', text) }}
        onReset={() => { props.resetField('archiveDir') }}
      />
      <ValueField
        id="plugin-config-session-archive-commit-message"
        label={t('sessionArchiveCommitMessage')}
        hint={t('sessionArchiveCommitMessageHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidText')}
        disabled={disabled}
        {...state.commitMessage}
        onEdit={(text) => { props.edit('commitMessage', text) }}
        onReset={() => { props.resetField('commitMessage') }}
      />
      <ValueField
        id="plugin-config-session-archive-remotes"
        label={t('sessionArchiveRemotes')}
        hint={t('sessionArchiveRemotesHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        invalidLabel={t('invalidText')}
        disabled={disabled}
        {...state.remotes}
        onEdit={(text) => { props.edit('remotes', text) }}
        onReset={() => { props.resetField('remotes') }}
      />
    </PluginCard>
  )
}
