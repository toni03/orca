import { BrowserWindow, ipcMain } from 'electron'
import type { AgentTeamCommand } from '../../shared/agent-team/agent-team-commands'
import { AGENT_TEAM_CHANNELS } from '../../shared/agent-team/agent-team-ipc'
import type { AgentTeamState } from '../../shared/agent-team/agent-team-types'
import type { AgentTeamManagerScope } from '../../shared/agent-team/agent-team-manager-bots'
import type { Bot } from '../../shared/bot-types'
import type { AgentTeamManagerConfig } from '../../shared/agent-team/agent-team-manager-config'
import type { AgentTeamService } from '../agent-team/agent-team-service'
import { listAgentDefinitions } from '../agent-team/agent-team-agent-definitions'
import {
  exportManagerConfigFile,
  importManagerConfigFile
} from '../agent-team/agent-team-manager-config-file'

function broadcastAgentTeamState(state: AgentTeamState): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed()) {
      continue
    }
    try {
      window.webContents.send(AGENT_TEAM_CHANNELS.changed, state)
    } catch {
      // A renderer can disappear between isDestroyed() and send().
    }
  }
}

export function registerAgentTeamHandlers(service: AgentTeamService): () => void {
  ipcMain.handle(AGENT_TEAM_CHANNELS.getState, () => service.getState())
  ipcMain.handle(AGENT_TEAM_CHANNELS.execute, (_event, command: AgentTeamCommand) =>
    service.execute(command)
  )
  ipcMain.handle(AGENT_TEAM_CHANNELS.readProjectSpec, (_event, repoId: string) =>
    service.readProjectSpec(repoId)
  )
  ipcMain.handle(AGENT_TEAM_CHANNELS.writeProjectSpec, (_event, repoId: string, text: string) =>
    service.writeProjectSpec(repoId, text)
  )
  ipcMain.handle(
    AGENT_TEAM_CHANNELS.createManagerBot,
    (_event, args: { agent: Bot['agent']; teamId?: string; repoId?: string }) =>
      service.createManagerBot(args)
  )
  ipcMain.handle(AGENT_TEAM_CHANNELS.setManagerScope, (_event, scope: AgentTeamManagerScope) =>
    service.setManagerScope(scope)
  )
  ipcMain.handle(
    AGENT_TEAM_CHANNELS.setManagerConfig,
    (_event, config: AgentTeamManagerConfig | null) => service.setManagerConfig(config)
  )
  ipcMain.handle(AGENT_TEAM_CHANNELS.exportManagerConfig, (event, config: AgentTeamManagerConfig) =>
    exportManagerConfigFile(event.sender, config)
  )
  ipcMain.handle(AGENT_TEAM_CHANNELS.importManagerConfig, (event) =>
    importManagerConfigFile(event.sender)
  )
  ipcMain.handle(AGENT_TEAM_CHANNELS.issueLiveStatus, (_event, issueId: string) =>
    service.issueLiveStatus(issueId)
  )
  ipcMain.handle(AGENT_TEAM_CHANNELS.listAgentDefinitions, () => listAgentDefinitions())
  const unsubscribe = service.subscribe(broadcastAgentTeamState)
  return () => {
    unsubscribe()
    for (const channel of [
      AGENT_TEAM_CHANNELS.getState,
      AGENT_TEAM_CHANNELS.execute,
      AGENT_TEAM_CHANNELS.readProjectSpec,
      AGENT_TEAM_CHANNELS.writeProjectSpec,
      AGENT_TEAM_CHANNELS.createManagerBot,
      AGENT_TEAM_CHANNELS.setManagerScope,
      AGENT_TEAM_CHANNELS.setManagerConfig,
      AGENT_TEAM_CHANNELS.exportManagerConfig,
      AGENT_TEAM_CHANNELS.importManagerConfig,
      AGENT_TEAM_CHANNELS.issueLiveStatus,
      AGENT_TEAM_CHANNELS.listAgentDefinitions
    ]) {
      ipcMain.removeHandler(channel)
    }
  }
}
