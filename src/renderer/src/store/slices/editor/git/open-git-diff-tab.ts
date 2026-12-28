import { afterPendingTab } from '@/runtime/workspace-layout/intents/layout-owner-pending-tabs'
import { moveNamedTabToNewWindow } from '@/lib/workspace/ownership/move-active-tab-to-new-window'
import { openWorkspaceEditorItem } from '../tabs/workspace-editor-item'

export function openGitDiffTab(
  detach: boolean,
  ...args: Parameters<typeof openWorkspaceEditorItem>
): string {
  const tabId = openWorkspaceEditorItem(...args)
  if (detach) {
    const worktreeId = args[2]
    afterPendingTab(tabId, (drawnId) => {
      if (drawnId) {
        moveNamedTabToNewWindow(worktreeId, drawnId)
      }
    })
  }
  return tabId
}
