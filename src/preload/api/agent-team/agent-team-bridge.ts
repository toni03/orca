import { ipcRenderer } from 'electron'
import { AGENT_TEAM_CHANNELS } from '../../../shared/agent-team/agent-team-ipc'
import type { AgentTeamState } from '../../../shared/agent-team/agent-team-types'
import type { PreloadApi } from '../../api-types'

export const agentTeamApi = {
  getState: () => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.getState),
  execute: (command) => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.execute, command),
  readProjectSpec: (repoId) => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.readProjectSpec, repoId),
  writeProjectSpec: (repoId, text) =>
    ipcRenderer.invoke(AGENT_TEAM_CHANNELS.writeProjectSpec, repoId, text),
  createManagerBot: (args) => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.createManagerBot, args),
  setManagerScope: (scope) => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.setManagerScope, scope),
  setManagerConfig: (config) => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.setManagerConfig, config),
  exportManagerConfig: (config) =>
    ipcRenderer.invoke(AGENT_TEAM_CHANNELS.exportManagerConfig, config),
  importManagerConfig: () => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.importManagerConfig),
  issueLiveStatus: (issueId) => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.issueLiveStatus, issueId),
  listAgentDefinitions: () => ipcRenderer.invoke(AGENT_TEAM_CHANNELS.listAgentDefinitions),
  onChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: AgentTeamState): void =>
      callback(state)
    ipcRenderer.on(AGENT_TEAM_CHANNELS.changed, listener)
    return () => {
      ipcRenderer.removeListener(AGENT_TEAM_CHANNELS.changed, listener)
    }
  }
} satisfies PreloadApi['agentTeam']
