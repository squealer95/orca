import { canMoveBetweenWindows, isTabWindow } from './window-ownership-identity'

const key = 'orca.git.diffWindow'

export function preferGitDiffWindow(): boolean {
  return canMoveBetweenWindows() && localStorage.getItem(key) !== 'off'
}

export function setGitDiffWindow(enabled: boolean): void {
  localStorage.setItem(key, enabled ? 'on' : 'off')
}

export function shouldDetachGitDiff(targetGroupId?: string, selection = 'focus'): boolean {
  return !targetGroupId && selection === 'focus' && !isTabWindow() && preferGitDiffWindow()
}
