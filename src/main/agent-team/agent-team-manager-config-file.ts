// A Manager setup as a file the user saves and hands to colleagues, read back through the same parser.
import { readFile, writeFile } from 'node:fs/promises'
import { BrowserWindow, dialog, type WebContents } from 'electron'
import {
  AGENT_TEAM_MANAGER_CONFIG_FILE_NAME,
  managerConfigFileText,
  parseManagerConfigFile,
  type AgentTeamManagerConfig
} from '../../shared/agent-team/agent-team-manager-config'

const FILTERS = [{ name: 'JSON', extensions: ['json'] }]

/** Asks where to save `config`; false when the user cancels. */
export async function exportManagerConfigFile(
  sender: WebContents,
  config: AgentTeamManagerConfig
): Promise<boolean> {
  const options = { defaultPath: AGENT_TEAM_MANAGER_CONFIG_FILE_NAME, filters: FILTERS }
  const parent = BrowserWindow.fromWebContents(sender)
  const picked = parent
    ? await dialog.showSaveDialog(parent, options)
    : await dialog.showSaveDialog(options)
  if (picked.canceled || !picked.filePath) {
    return false
  }
  await writeFile(picked.filePath, managerConfigFileText(config), 'utf8')
  return true
}

/** Asks for an exported setup and parses it; null when the user cancels. Saving it is the caller's. */
export async function importManagerConfigFile(
  sender: WebContents
): Promise<AgentTeamManagerConfig | null> {
  const options = { properties: ['openFile' as const], filters: FILTERS }
  const parent = BrowserWindow.fromWebContents(sender)
  const picked = parent
    ? await dialog.showOpenDialog(parent, options)
    : await dialog.showOpenDialog(options)
  const path = picked.canceled ? undefined : picked.filePaths[0]
  if (!path) {
    return null
  }
  return parseManagerConfigFile(await readFile(path, 'utf8'))
}
