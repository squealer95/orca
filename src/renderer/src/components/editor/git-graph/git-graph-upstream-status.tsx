import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, CloudDownload, GitBranch, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAppStore } from '@/store'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useNowSnapshot } from '@/lib/window-activity/use-now'
import { fetchRuntimeGit } from '@/runtime/source-control/git/runtime-git-sync-client'
import { GIT_GRAPH_REFRESH_EVENT } from '@/lib/source-control/graph/git-graph-refresh-event'
import {
  formatGitHistoryAge,
  formatGitHistoryTimestamp
} from '@/components/right-sidebar/source-control/sync/git-history-format'
import { shouldForcePushWithLeaseForUpstream } from '../../../../../shared/git/remotes/git-upstream-status'
import type { gitGraphScope } from '@/lib/source-control/graph/git-graph-tab'

type GitGraphScope = ReturnType<typeof gitGraphScope>

// Background fetch keeps "incoming" counts honest while the Git window stays open.
const AUTO_FETCH_INTERVAL_MS = 5 * 60_000
// Reopening the window soon after a fetch does not hit the remote again.
const AUTO_FETCH_MIN_GAP_MS = 2 * 60_000
const lastFetchAtByWorktree = new Map<string, number>()

type Props = {
  worktreeId: string
  scope: GitGraphScope | null
  branchName: string | undefined
}

/** IDEA-style branch strip: outgoing (to push) and incoming (to pull) commit counts. */
export function GitGraphUpstreamStatus({ worktreeId, scope, branchName }: Props) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const status = useAppStore((s) => s.remoteStatusesByWorktree[worktreeId])
  const busy = useAppStore((s) => s.remoteOperations.some((op) => op.worktreeId === worktreeId))
  const [lastFetchAt, setLastFetchAt] = useState(() => lastFetchAtByWorktree.get(worktreeId))
  const fetchingRef = useRef(false)
  const [fetching, setFetching] = useState(false)
  const scopeRef = useRef(scope)
  scopeRef.current = scope

  const refreshGraph = useCallback(() => {
    window.dispatchEvent(new CustomEvent(GIT_GRAPH_REFRESH_EVENT, { detail: worktreeId }))
  }, [worktreeId])

  const refreshUpstream = useCallback(async () => {
    const current = scopeRef.current
    if (!current) {
      return
    }
    await useAppStore
      .getState()
      .fetchUpstreamStatus(
        worktreeId,
        current.worktree.path,
        current.connectionId ?? undefined,
        undefined,
        {
          runtimeTarget: current.target,
          background: true
        }
      )
  }, [worktreeId])

  // Silent fetch: failures (offline, auth) never toast; the manual button reports them.
  const fetchRemote = useCallback(
    async (silent: boolean) => {
      const current = scopeRef.current
      if (!current || fetchingRef.current) {
        return
      }
      fetchingRef.current = true
      setFetching(true)
      try {
        if (silent) {
          await fetchRuntimeGit({
            target: current.target,
            worktreeId,
            worktreePath: current.worktree.path,
            connectionId: current.connectionId ?? undefined
          })
          await refreshUpstream()
        } else {
          await useAppStore
            .getState()
            .fetchBranch(
              worktreeId,
              current.worktree.path,
              current.connectionId ?? undefined,
              undefined,
              {
                runtimeTarget: current.target
              }
            )
        }
        const now = Date.now()
        lastFetchAtByWorktree.set(worktreeId, now)
        setLastFetchAt(now)
        refreshGraph()
      } catch (error) {
        if (silent) {
          console.warn('git graph background fetch failed', error)
        }
      } finally {
        fetchingRef.current = false
        setFetching(false)
      }
    },
    [worktreeId, refreshGraph, refreshUpstream]
  )

  const hasScope = scope !== null
  useEffect(() => {
    if (!hasScope) {
      return
    }
    if (!useAppStore.getState().remoteStatusesByWorktree[worktreeId]) {
      void refreshUpstream()
    }
    const tick = () => {
      const last = lastFetchAtByWorktree.get(worktreeId) ?? 0
      if (document.visibilityState === 'visible' && Date.now() - last >= AUTO_FETCH_MIN_GAP_MS) {
        void fetchRemote(true)
      }
    }
    tick()
    const timer = window.setInterval(tick, AUTO_FETCH_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [hasScope, worktreeId, fetchRemote, refreshUpstream])

  const push = useCallback(async () => {
    const current = scopeRef.current
    if (!current) {
      return
    }
    try {
      await useAppStore
        .getState()
        .pushBranch(
          worktreeId,
          current.worktree.path,
          !status?.hasUpstream,
          current.connectionId ?? undefined,
          undefined,
          { runtimeTarget: current.target }
        )
    } catch {
      // The store already toasts push failures.
    } finally {
      refreshGraph()
    }
  }, [worktreeId, status?.hasUpstream, refreshGraph])

  const pull = useCallback(async () => {
    const current = scopeRef.current
    if (!current) {
      return
    }
    try {
      await useAppStore
        .getState()
        .pullBranch(
          worktreeId,
          current.worktree.path,
          current.connectionId ?? undefined,
          undefined,
          {
            runtimeTarget: current.target
          }
        )
    } catch {
      // The store already toasts pull failures.
    } finally {
      refreshGraph()
    }
  }, [worktreeId, refreshGraph])

  const fetchedAge = useNowSnapshot(30_000, (now) =>
    lastFetchAt ? formatGitHistoryAge(lastFetchAt, intlLocale, now) : ''
  )

  if (!scope) {
    return null
  }

  const ahead = status?.ahead ?? 0
  const behind = status?.behind ?? 0
  const upstreamName = status?.upstreamName
  const rebased = shouldForcePushWithLeaseForUpstream(status)
  const disabled = busy || fetching

  return (
    <div className="flex min-w-0 items-center gap-1 text-xs">
      <span className="flex min-w-0 items-center gap-1 text-muted-foreground">
        <GitBranch className="size-3.5 shrink-0" />
        <span className="truncate font-medium text-foreground">{branchName ?? 'HEAD'}</span>
        {upstreamName && <span className="truncate">→ {upstreamName}</span>}
      </span>
      {status && !status.hasUpstream ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="xs" disabled={disabled} onClick={() => void push()}>
              <ArrowUp className="size-3.5" />
              {t('gitGraph.upstream.publish', 'Publish branch')}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t('gitGraph.upstream.noUpstream', 'This branch has no remote branch yet')}
          </TooltipContent>
        </Tooltip>
      ) : status ? (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={ahead > 0 ? 'outline' : 'ghost-muted'}
                size="xs"
                disabled={disabled || ahead === 0}
                onClick={() => void push()}
              >
                <ArrowUp className={ahead > 0 ? 'size-3.5 text-status-success' : 'size-3.5'} />
                {ahead}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {ahead > 0
                ? behind > 0
                  ? t(
                      'gitGraph.upstream.aheadDiverged',
                      '{{n}} commits to push. Pull the remote commits first.',
                      { n: ahead }
                    )
                  : t('gitGraph.upstream.ahead', '{{n}} commits to push. Click to push.', {
                      n: ahead
                    })
                : t('gitGraph.upstream.nothingToPush', 'No commits to push')}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={behind > 0 ? 'outline' : 'ghost-muted'}
                size="xs"
                disabled={disabled || behind === 0 || rebased}
                onClick={() => void pull()}
              >
                <ArrowDown className={behind > 0 ? 'size-3.5 text-git-graph-ref' : 'size-3.5'} />
                {behind}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {rebased
                ? t(
                    'gitGraph.upstream.rebased',
                    'Your branch was rebased; force push from Source Control instead of pulling.'
                  )
                : behind > 0
                  ? t(
                      'gitGraph.upstream.behind',
                      '{{n}} remote commits not pulled yet. Click to pull.',
                      { n: behind }
                    )
                  : t('gitGraph.upstream.nothingToPull', 'No remote commits to pull')}
            </TooltipContent>
          </Tooltip>
          {ahead === 0 && behind === 0 && (
            <span className="flex items-center gap-0.5 text-muted-foreground">
              <Check className="size-3.5" />
              {t('gitGraph.upstream.upToDate', 'Up to date')}
            </span>
          )}
        </>
      ) : null}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost-muted"
            size="xs"
            disabled={disabled}
            onClick={() => void fetchRemote(false)}
          >
            {fetching ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <CloudDownload className="size-3.5" />
            )}
            {fetchedAge
              ? t('gitGraph.upstream.fetchedAgo', 'Fetched {{age}}', { age: fetchedAge })
              : t('gitGraph.upstream.fetch', 'Fetch')}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {lastFetchAt
            ? t(
                'gitGraph.upstream.fetchTooltipAt',
                'Fetch from remote (last {{time}}). Auto-fetches every 5 minutes.',
                { time: formatGitHistoryTimestamp(lastFetchAt, intlLocale) }
              )
            : t(
                'gitGraph.upstream.fetchTooltip',
                'Fetch from remote. Auto-fetches every 5 minutes.'
              )}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
