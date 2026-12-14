import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import './App.css'

type Source = {
  id?: string
  name: string
  path?: string
  size?: number
}

type ChatMessage = {
  id: string
  role: 'assistant' | 'user'
  text: string
}

type ApiResponse = {
  status?: string
  response?: string
  message?: string
  detail?: string
}

async function fetchSources(): Promise<Source[]> {
  const response = await fetch('/api/sources')

  if (!response.ok) {
    throw new Error(`Could not load sources (${response.status})`)
  }

  const data: unknown = await response.json()

  if (!Array.isArray(data)) {
    throw new Error('The sources API returned an unexpected response.')
  }

  return data as Source[]
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

function formatFileSize(size?: number): string {
  if (!size) return 'File'

  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024))} KB`
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function App() {
  const [sources, setSources] = useState<Source[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask a question about the information in your sources.',
    },
  ])
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  // Deleting rebuilds the whole knowledge base, so block uploads and other
  // deletes until it finishes.
  const busy = uploading || deletingId !== null
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetchSources()
      .then(setSources)
      .catch((error: unknown) => setNotice(getErrorMessage(error)))
  }, [])

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]

    if (!file) return

    setUploading(true)
    setNotice('')

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/upload_source', {
        method: 'POST',
        body: formData,
      })

      const result = (await response.json()) as ApiResponse

      if (!response.ok || result.status !== 'success') {
        throw new Error(result.detail ?? result.message ?? 'Upload failed.')
      }

      const updatedSources = await fetchSources()
      setSources(updatedSources)
      setNotice(`${file.name} was uploaded and ingested.`)
    } catch (error: unknown) {
      setNotice(getErrorMessage(error))
    } finally {
      setUploading(false)
      input.value = ''
    }
  }

  async function handleDelete(source: Source) {
    if (!source.id || busy) return

    const confirmed = window.confirm(
      `Delete "${source.name}"? The assistant will stop using it.`,
    )
    if (!confirmed) return

    setDeletingId(source.id)
    setNotice('')

    try {
      const response = await fetch(`/api/sources/${source.id}`, {
        method: 'DELETE',
      })

      const result = (await response.json()) as ApiResponse

      if (!response.ok || result.status !== 'success') {
        throw new Error(result.detail ?? result.message ?? 'Delete failed.')
      }

      setNotice(`${source.name} was deleted.`)
    } catch (error: unknown) {
      setNotice(getErrorMessage(error))
    } finally {
      // Refresh even after a failure: the file may be gone even if the
      // knowledge base rebuild failed.
      try {
        setSources(await fetchSources())
      } catch {
        // Keep the current list; the notice already explains the error.
      }
      setDeletingId(null)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const text = question.trim()
    if (!text || sending) return

    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: 'user', text },
    ])
    setQuestion('')
    setSending(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: text }),
      })

      const result = (await response.json()) as ApiResponse

      if (!response.ok || result.status !== 'success') {
        throw new Error(result.detail ?? result.message ?? 'The chat request failed.')
      }

      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: result.response ?? 'The API returned an empty answer.',
        },
      ])
    } catch (error: unknown) {
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: `I couldn't get an answer: ${getErrorMessage(error)}`,
        },
      ])
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">S</div>
          <div>
            <strong>Source Chat</strong>
            <span>Ask your documents</span>
          </div>
        </div>

        <section className="source-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">KNOWLEDGE BASE</p>
              <h2>Your sources</h2>
            </div>
            <span className="source-count">{sources.length}</span>
          </div>

          <button
            className="upload-button"
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={busy}
          >
            {uploading ? 'Uploading…' : '+ Add a source'}
          </button>

          <input
            ref={fileInput}
            className="hidden-input"
            type="file"
            accept=".txt,.md,.pdf"
            onChange={handleUpload}
          />

          {notice && <p className="notice" role="status">{notice}</p>}

          <div className="source-list">
            {sources.length === 0 ? (
              <p className="empty-sources">No uploaded files found yet.</p>
            ) : (
              sources.map((source) => (
                <div
                  className="source-item"
                  key={source.id ?? source.path ?? source.name}
                >
                  <div className="file-icon">TXT</div>
                  <div className="source-info">
                    <strong>{source.name}</strong>
                    <span>{formatFileSize(source.size)}</span>
                  </div>
                  {deletingId === source.id ? (
                    <span className="deleting-label">Deleting…</span>
                  ) : (
                    <>
                      <span className="ready-dot" title="Uploaded to Langflow" />
                      {source.id && (
                        <button
                          className="delete-button"
                          type="button"
                          onClick={() => handleDelete(source)}
                          disabled={busy}
                          aria-label={`Delete ${source.name}`}
                          title="Delete source"
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                          </svg>
                        </button>
                      )}
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        <div className="sidebar-footer">
          Files are added to your Langflow knowledge base.
        </div>
      </aside>

      <main className="chat-panel">
        <header className="topbar">
          <div>
            <p className="eyebrow">SOURCE-GROUNDED ASSISTANT</p>
            <h1>Ask your sources</h1>
          </div>
          <span className="connection-status">
            <span className="ready-dot" />
            Local API
          </span>
        </header>

        <section className="conversation" aria-live="polite">
          <div className="conversation-intro">
            <span className="assistant-avatar">S</span>
            <div>
              <strong>Source Chat</strong>
              <p>Answers are generated by your connected knowledge base.</p>
            </div>
          </div>

          {messages.map((message) => (
            <div className={`message-row ${message.role}`} key={message.id}>
              {message.role === 'assistant' && (
                <span className="message-avatar">S</span>
              )}
              <div className="message-bubble">{message.text}</div>
            </div>
          ))}

          {sending && (
            <div className="message-row assistant">
              <span className="message-avatar">S</span>
              <div className="message-bubble typing">Searching your sources…</div>
            </div>
          )}
        </section>

        <div className="composer-area">
          <form className="composer" onSubmit={handleSubmit}>
            <input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Ask a question about your sources…"
              aria-label="Your question"
              disabled={sending}
            />
            <button type="submit" disabled={sending || !question.trim()}>
              Send
            </button>
          </form>
          <p className="composer-hint">
            Check important details against the original source.
          </p>
        </div>
      </main>
    </div>
  )
}

export default App