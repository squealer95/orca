import { createElement, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Folder } from 'lucide-react'
import {
  buildSourceControlTree,
  compactSourceControlTree,
  flattenSourceControlTree
} from '#shared/source-control/listing/source-control-tree'
import type React from 'react'
import { STATUS_COLORS } from '../../../../lib/source-control/paths/git-path-decoration'
import { STATUS_LABELS } from '../../../../../../shared/git/status/git-status-labels'
import {
  toPermanentSourceControlRowOpenEvent,
  toSourceControlRowOpenEvent,
  type SourceControlRowOpenEvent
} from '../listing/split-open'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { basename, dirname } from '@/lib/path'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatGitHistoryTimestamp } from './git-history-format'
import type { GitBranchChangeEntry } from '../../../../../../shared/git/diff/git-diff-compare-types'
import type { GitFileStatus } from '../../../../../../shared/git/status/git-status-types'

export type GitHistoryCommitFilesState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; entries: GitBranchChangeEntry[] }

function CommitFileRow({
  depth,
  entry,
  onOpen
}: {
  depth?: number
  entry: GitBranchChangeEntry
  onOpen: (entry: GitBranchChangeEntry, event: SourceControlRowOpenEvent) => void
}): React.JSX.Element {
  const status = entry.status as GitFileStatus
  const fileName = basename(entry.path)
  const parentDir = dirname(entry.path)
  const dirPath = parentDir === '.' ? '' : parentDir

  return (
    <button
      type="button"
      className="group flex w-full min-w-0 cursor-pointer items-center gap-1 py-1 pl-9 pr-3 text-left text-xs transition-colors hover:bg-accent/40"
      style={depth === undefined ? undefined : { paddingLeft: 24 + depth * 12 }}
      title={entry.path}
      data-testid="git-history-commit-file"
      onClick={(event) => onOpen(entry, toSourceControlRowOpenEvent(event))}
      onDoubleClick={(event) => onOpen(entry, toPermanentSourceControlRowOpenEvent(event))}
    >
      {createElement(FileTypeIcon, {
        filePath: entry.path,
        className: 'size-3.5 shrink-0',
        style: { color: STATUS_COLORS[status] }
      })}
      <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <span className="min-w-0 truncate text-left text-foreground" dir="rtl">
          <bdi>{fileName}</bdi>
        </span>
        {depth === undefined && dirPath && (
          <span
            className="min-w-0 flex-1 truncate text-left text-2xs text-muted-foreground"
            dir="rtl"
          >
            <bdi>{dirPath}</bdi>
          </span>
        )}
      </span>
      <span className="shrink-0 font-mono text-2xs text-[color:var(--git-decoration-added)]">
        {entry.added !== undefined ? `+${entry.added}` : ''}
      </span>
      <span className="shrink-0 font-mono text-2xs text-[color:var(--git-decoration-deleted)]">
        {entry.removed !== undefined ? `−${entry.removed}` : ''}
      </span>
      <span
        className="w-4 shrink-0 text-center text-[10px] font-bold"
        style={{ color: STATUS_COLORS[status] }}
      >
        {STATUS_LABELS[status]}
      </span>
    </button>
  )
}

function CommitFilesBody({
  tree,
  state,
  onOpenFile
}: {
  tree?: boolean
  state: GitHistoryCommitFilesState
  onOpenFile: (entry: GitBranchChangeEntry, event: SourceControlRowOpenEvent) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const roots = useMemo(
    () =>
      tree && state.status === 'ready'
        ? compactSourceControlTree(buildSourceControlTree('commit', state.entries))
        : null,
    [tree, state]
  )
  if (state.status === 'loading') {
    return <div className="h-6" />
  }

  if (state.status === 'error') {
    return (
      <div className="py-1 pl-9 pr-3 text-[11px] text-destructive wrap-anywhere">{state.error}</div>
    )
  }

  if (state.entries.length === 0) {
    return (
      <div className="py-1 pl-9 pr-3 text-[11px] text-muted-foreground">
        {t(
          'auto.components.right.sidebar.GitHistoryCommitFiles.b2c3d4e5f6',
          'No file changes in this commit'
        )}
      </div>
    )
  }

  if (roots) {
    return (
      <>
        {flattenSourceControlTree(roots, collapsed).map((node) => {
          if (node.type === 'file') {
            return (
              <CommitFileRow
                key={node.key}
                depth={node.depth}
                entry={node.entry}
                onOpen={onOpenFile}
              />
            )
          }
          const expanded = !collapsed.has(node.key)
          const Arrow = expanded ? ChevronDown : ChevronRight
          return (
            <button
              type="button"
              key={node.key}
              title={node.path}
              aria-expanded={expanded}
              className="flex w-full items-center gap-1 py-1 pr-3 text-xs text-muted-foreground hover:bg-accent/40"
              style={{ paddingLeft: 6 + node.depth * 12 }}
              onClick={() =>
                setCollapsed((previous) => {
                  const next = new Set(previous)
                  if (next.has(node.key)) {
                    next.delete(node.key)
                  } else {
                    next.add(node.key)
                  }
                  return next
                })
              }
            >
              <Arrow className="size-3.5 shrink-0" />
              <Folder className="size-3.5 shrink-0" />
              <span className="truncate" dir="rtl">
                <bdi>{node.name}</bdi>
              </span>
              <span className="ml-auto text-2xs">{node.fileCount}</span>
            </button>
          )
        })}
      </>
    )
  }

  return (
    <>
      {state.entries.map((entry) => (
        <CommitFileRow key={entry.path} entry={entry} onOpen={onOpenFile} />
      ))}
    </>
  )
}

export function GitHistoryCommitFiles({
  tree,
  state,
  author,
  timestamp,
  onOpenFile
}: {
  tree?: boolean
  state: GitHistoryCommitFilesState
  author?: string
  timestamp?: number
  onOpenFile: (entry: GitBranchChangeEntry, event: SourceControlRowOpenEvent) => void
}): React.JSX.Element {
  const intlLocale = useIntlLocale()
  const meta = [author, formatGitHistoryTimestamp(timestamp, intlLocale)]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="border-l border-border/60 bg-muted/20">
      {meta && <div className="py-1 pl-9 pr-3 text-[11px] text-muted-foreground">{meta}</div>}
      <CommitFilesBody tree={tree} state={state} onOpenFile={onOpenFile} />
    </div>
  )
}
