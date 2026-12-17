import type { AgentTeamCommand } from '../../../shared/agent-team/agent-team-commands'
import type { AgentTeamState } from '../../../shared/agent-team/agent-team-types'
import type {
  AgentTeamAgentDefinition,
  AgentTeamIssueLiveStatus
} from '../../../shared/agent-team/agent-team-ipc'
import type { AgentTeamManagerScope } from '../../../shared/agent-team/agent-team-manager-bots'
import type { Bot } from '../../../shared/bot-types'
import type { AgentTeamManagerConfig } from '../../../shared/agent-team/agent-team-manager-config'

export type AgentTeamProjectSpecRead = {
  storage: 'repository' | 'local'
  text: string
  path: string | null
}

export type AgentTeamApi = {
  getState: () => Promise<AgentTeamState | null>
  execute: (command: AgentTeamCommand) => Promise<AgentTeamState>
  readProjectSpec: (repoId: string) => Promise<AgentTeamProjectSpecRead>
  writeProjectSpec: (repoId: string, text: string) => Promise<void>
  /** Creates the Manager bot of the current scope; `teamId` with one Manager per team. */
  createManagerBot: (args: {
    agent: Bot['agent']
    teamId?: string
    repoId?: string
  }) => Promise<Bot>
  setManagerScope: (scope: AgentTeamManagerScope) => Promise<AgentTeamState>
  /** Saves the user's Manager setup (null goes back to Orca's) and applies it to every Manager bot. */
  setManagerConfig: (config: AgentTeamManagerConfig | null) => Promise<AgentTeamState>
  /** Saves `config` to a file the user picks; false when they cancel. */
  exportManagerConfig: (config: AgentTeamManagerConfig) => Promise<boolean>
  /** Reads an exported setup the user picks, without saving it; null when they cancel. */
  importManagerConfig: () => Promise<AgentTeamManagerConfig | null>
  /** Labels and state from the tracker, and the branch's pull request, read on demand. */
  issueLiveStatus: (issueId: string) => Promise<AgentTeamIssueLiveStatus>
  /** Claude Code agent definitions installed on this computer, for a role's Agent field. */
  listAgentDefinitions: () => Promise<AgentTeamAgentDefinition[]>
  onChanged: (callback: (state: AgentTeamState) => void) => () => void
}
