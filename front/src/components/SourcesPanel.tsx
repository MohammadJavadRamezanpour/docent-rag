import { useEffect, useRef, useState } from 'react'
import type { DragEvent, KeyboardEvent } from 'react'
import type { Source } from '../api'
import { ChevronIcon, TrashIcon, UploadIcon } from './icons'

function fileExtension(source: Source): string {
  const fileName = source.path ?? source.name
  const dot = fileName.lastIndexOf('.')
  return dot === -1 ? 'file' : fileName.slice(dot + 1).toLowerCase()
}

function formatFileSize(size?: number): string | null {
  if (!size) return null
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value?: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

type SourceRowProps = {
  source: Source
  deleting: boolean
  busy: boolean
  onDelete: (source: Source) => void
}

function SourceRow({ source, deleting, busy, onDelete }: SourceRowProps) {
  const [confirming, setConfirming] = useState(false)
  const trashButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  const extension = fileExtension(source)
  const details = [formatFileSize(source.size), formatDate(source.created_at)]
    .filter(Boolean)
    .join(' · ')

  // After cancelling, put keyboard focus back on the trash button.
  useEffect(() => {
    if (!confirming && returnFocus.current) {
      returnFocus.current = false
      trashButton.current?.focus()
    }
  }, [confirming])

  function cancel() {
    returnFocus.current = true
    setConfirming(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLLIElement>) {
    if (event.key === 'Escape') cancel()
  }

  if (confirming && !deleting) {
    return (
      <li className="source-item is-confirming" onKeyDown={handleKeyDown}>
        <div className="confirm-text">
          <strong>Delete “{source.name}”?</strong>
          <span>The assistant will stop using it.</span>
        </div>
        <div className="confirm-actions">
          <button
            type="button"
            className="ghost-button"
            onClick={cancel}
            autoFocus
          >
            Cancel
          </button>
          <button
            type="button"
            className="danger-button"
            onClick={() => {
              setConfirming(false)
              onDelete(source)
            }}
            disabled={busy}
          >
            Delete
          </button>
        </div>
      </li>
    )
  }

  return (
    <li className={`source-item${deleting ? ' is-deleting' : ''}`}>
      <span className={`file-badge file-${extension}`}>{extension}</span>
      <div className="source-info">
        <strong title={source.name}>{source.name}</strong>
        <span>{deleting ? 'Removing and rebuilding…' : details || 'Ready'}</span>
      </div>
      {deleting ? (
        <span className="spinner" aria-label="Deleting" />
      ) : (
        source.id && (
          <button
            ref={trashButton}
            className="icon-button delete-button"
            type="button"
            onClick={() => setConfirming(true)}
            disabled={busy}
            aria-label={`Delete ${source.name}`}
            title="Delete source"
          >
            <TrashIcon />
          </button>
        )
      )}
    </li>
  )
}

type SourcesPanelProps = {
  sources: Source[] | null
  loadError: string | null
  uploadingName: string | null
  deletingId: string | null
  busy: boolean
  onPickFile: () => void
  onDropFile: (file: File) => void
  onDelete: (source: Source) => void
  onRetryLoad: () => void
}

export function SourcesPanel({
  sources,
  loadError,
  uploadingName,
  deletingId,
  busy,
  onPickFile,
  onDropFile,
  onDelete,
  onRetryLoad,
}: SourcesPanelProps) {
  const [open, setOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const count = sources?.length ?? 0

  function handleDragOver(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    if (!busy) setDragging(true)
  }

  function handleDragLeave(event: DragEvent<HTMLButtonElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false)
    }
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file && !busy) onDropFile(file)
  }

  return (
    <aside className={`sidebar${open ? ' is-open' : ''}`}>
      <div className="sidebar-top">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">S</div>
          <div>
            <strong>Source Chat</strong>
            <span>Answers from your documents</span>
          </div>
        </div>

        <button
          type="button"
          className="sources-toggle"
          aria-expanded={open}
          aria-controls="sources-body"
          onClick={() => setOpen((value) => !value)}
        >
          Sources <span className="source-count">{count}</span>
          <ChevronIcon />
        </button>
      </div>

      <div className="sidebar-body" id="sources-body">
        <div className="section-heading">
          <h2>Sources</h2>
          <span className="source-count">{count}</span>
        </div>

        <button
          type="button"
          className={`dropzone${dragging ? ' is-dragging' : ''}${uploadingName ? ' is-uploading' : ''}`}
          onClick={onPickFile}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          disabled={busy}
        >
          {uploadingName ? (
            <>
              <span className="spinner" aria-hidden="true" />
              <strong>Adding {uploadingName}…</strong>
              <span className="dropzone-hint">Reading and indexing the file</span>
            </>
          ) : (
            <>
              <span className="dropzone-icon">
                <UploadIcon />
              </span>
              <strong>{dragging ? 'Drop to upload' : 'Add a source'}</strong>
              <span className="dropzone-hint">Drop a file here or browse</span>
              <span className="dropzone-hint">TXT, MD or PDF · up to 50 MB</span>
            </>
          )}
        </button>

        {loadError ? (
          <div className="sources-error">
            <p>{loadError}</p>
            <button type="button" className="ghost-button" onClick={onRetryLoad}>
              Try again
            </button>
          </div>
        ) : sources === null ? (
          <ul className="source-list" aria-busy="true" aria-label="Loading sources">
            <li className="source-skeleton" />
            <li className="source-skeleton" />
          </ul>
        ) : sources.length === 0 ? (
          <p className="empty-sources">
            No sources yet. Add a document and the assistant will answer from it.
          </p>
        ) : (
          <ul className="source-list">
            {sources.map((source) => (
              <SourceRow
                key={source.id ?? source.path ?? source.name}
                source={source}
                deleting={deletingId !== null && deletingId === source.id}
                busy={busy}
                onDelete={onDelete}
              />
            ))}
          </ul>
        )}

        <p className="sidebar-footer">
          The assistant answers only from these files. Deleting one rebuilds the
          knowledge base, which can take a moment.
        </p>
      </div>
    </aside>
  )
}
