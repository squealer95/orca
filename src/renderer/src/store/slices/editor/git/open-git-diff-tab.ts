import { splitWindowsElsewhere } from '@/lib/workspace/ownership/window-ownership-client'
import { getResolvedExecutionHostIdForWorktree } from '@/lib/workspace/ownership/resolved-worktree-execution-host'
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
        const state = args[0]
        const hostId = getResolvedExecutionHostIdForWorktree(state, worktreeId)
        const source = state.openFiles.find((file) => file.id === args[1])?.worktreeId ?? worktreeId
        const graphWindow = splitWindowsElsewhere(worktreeId, hostId).find((win) =>
          win.tabIds.includes(`${source}::git-graph`)
        )
        moveNamedTabToNewWindow(worktreeId, drawnId, graphWindow?.windowKey)
      }
    })
  }
  return tabId
}
