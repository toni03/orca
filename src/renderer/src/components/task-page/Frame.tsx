import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import { TaskPageListChrome } from './ListChrome'
import { TaskPageContent } from './Content'
import { TaskPageNoConnectedSource } from './NoConnectedSource'
import { useTaskProviderConnections } from '@/components/feature-wall/setup/integrations/use-integration-connection-status'
import { areAllTaskProvidersDisconnected } from '../../../../shared/work-items/task-providers'
import { RailPage, RailPageBody, RAIL_PAGE_GUTTER_X } from '@/components/rail-page/RailPage'
export function TaskPageFrame({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element | null {
  const taskProviderConnections = useTaskProviderConnections(model.selectedRepos)
  // Why: a connected saved default can be restored outside the preferred list; pending sources keep the page.
  const noTaskProviderConnected = areAllTaskProvidersDisconnected(
    [...model.preferredVisibleTaskProviders, ...model.visibleTaskProviders],
    taskProviderConnections
  )
  return (
    <RailPage>
      {noTaskProviderConnected ? (
        <RailPageBody className={RAIL_PAGE_GUTTER_X}>
          <TaskPageNoConnectedSource />
        </RailPageBody>
      ) : (
        <>
          <TaskPageListChrome model={model} />
          <RailPageBody>
            <TaskPageContent model={model} />
          </RailPageBody>
        </>
      )}
    </RailPage>
  )
}
