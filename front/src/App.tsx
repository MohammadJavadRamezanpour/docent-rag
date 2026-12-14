import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import './App.css'
import {
  ACCEPTED_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  askQuestion,
  checkHealth,
  deleteSource,
  fetchSources,
  uploadSource,
} from './api'
import type { Source } from './api'
import { ChatPanel } from './components/ChatPanel'
import type { ApiStatus, ChatMessage } from './components/ChatPanel'
import { SourcesPanel } from './components/SourcesPanel'
import { CloseIcon } from './components/icons'

type Notice = { kind: 'success' | 'error'; text: string }

const STORAGE_KEY = 'source-chat:messages'
const SESSION_KEY = 'source-chat:session'

// crypto.randomUUID only exists on HTTPS or localhost; fall back elsewhere.
function makeId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function loadMessages(): ChatMessage[] {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    const parsed: unknown = saved ? JSON.parse(saved) : []
    return Array.isArray(parsed) ? (parsed as ChatMessage[]) : []
  } catch {
    return []
  }
}

// Kept with the saved messages: after a reload the old chat is still on
// screen, so the assistant should still remember it.
function loadSessionId(): string {
  try {
    return sessionStorage.getItem(SESSION_KEY) ?? makeId()
  } catch {
    return makeId()
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

function validateFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  const extension = dot === -1 ? '' : file.name.slice(dot + 1).toLowerCase()

  if (!ACCEPTED_EXTENSIONS.includes(extension)) {
    return `${file.name} isn’t supported. Upload a TXT, MD or PDF file.`
  }
  if (file.size === 0) return `${file.name} is empty.`
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name} is larger than 50 MB.`
  return null
}

function App() {
  const [sources, setSources] = useState<Source[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [uploadingName, setUploadingName] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>(loadMessages)
  const [sessionId, setSessionId] = useState(loadSessionId)
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking')
  const fileInput = useRef<HTMLInputElement>(null)

  // Deleting rebuilds the whole knowledge base, so uploads and deletes wait
  // for each other.
  const busy = uploadingName !== null || deletingId !== null

  const refreshSources = useCallback(async () => {
    try {
      setSources(await fetchSources())
      setLoadError(null)
    } catch (error: unknown) {
      setLoadError(getErrorMessage(error))
    }
  }, [])

  useEffect(() => {
    void refreshSources()
  }, [refreshSources])

  useEffect(() => {
    let active = true
    async function ping() {
      const online = await checkHealth()
      if (active) setApiStatus(online ? 'online' : 'offline')
    }
    void ping()
    const timer = window.setInterval(ping, 30_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
      sessionStorage.setItem(SESSION_KEY, sessionId)
    } catch {
      // Storage can be full or blocked; the chat still works without it.
    }
  }, [messages, sessionId])

  useEffect(() => {
    if (notice?.kind !== 'success') return
    const timer = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  // Leaving mid-upload or mid-delete would hide whether it finished.
  useEffect(() => {
    if (!busy) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  function openFilePicker() {
    if (!busy) fileInput.current?.click()
  }

  async function addSource(file: File) {
    if (busy) return

    const problem = validateFile(file)
    if (problem) {
      setNotice({ kind: 'error', text: problem })
      return
    }

    setUploadingName(file.name)
    setNotice(null)

    try {
      await uploadSource(file)
      setNotice({ kind: 'success', text: `${file.name} is ready to ask about.` })
    } catch (error: unknown) {
      setNotice({ kind: 'error', text: getErrorMessage(error) })
    } finally {
      await refreshSources()
      setUploadingName(null)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (file) void addSource(file)
  }

  async function removeSource(source: Source) {
    if (!source.id || busy) return

    setDeletingId(source.id)
    setNotice(null)

    try {
      await deleteSource(source.id)
      setNotice({
        kind: 'success',
        text: `${source.name} was deleted. The assistant no longer uses it.`,
      })
    } catch (error: unknown) {
      setNotice({ kind: 'error', text: getErrorMessage(error) })
    } finally {
      // Refresh even after a failure: the file may be gone even if the
      // knowledge base rebuild failed.
      await refreshSources()
      setDeletingId(null)
    }
  }

  async function ask(question: string) {
    setSending(true)

    try {
      const answer = await askQuestion(question, sessionId)
      setMessages((current) => [
        ...current,
        { id: makeId(), role: 'assistant', text: answer },
      ])
    } catch (error: unknown) {
      setMessages((current) => [
        ...current,
        {
          id: makeId(),
          role: 'assistant',
          text: `I couldn’t get an answer: ${getErrorMessage(error)}`,
          failedQuestion: question,
        },
      ])
    } finally {
      setSending(false)
    }
  }

  function send(text: string) {
    if (sending) return
    setMessages((current) => [...current, { id: makeId(), role: 'user', text }])
    void ask(text)
  }

  function retry(message: ChatMessage) {
    if (sending || !message.failedQuestion) return
    setMessages((current) => current.filter((item) => item.id !== message.id))
    void ask(message.failedQuestion)
  }

  // A new chat also starts a new conversation memory.
  function newChat() {
    if (sending) return
    setMessages([])
    setSessionId(makeId())
  }

  return (
    <div className="app-shell">
      <SourcesPanel
        sources={sources}
        loadError={loadError}
        uploadingName={uploadingName}
        deletingId={deletingId}
        busy={busy}
        onPickFile={openFilePicker}
        onDropFile={(file) => void addSource(file)}
        onDelete={(source) => void removeSource(source)}
        onRetryLoad={() => void refreshSources()}
      />

      <ChatPanel
        messages={messages}
        sending={sending}
        apiStatus={apiStatus}
        sourceCount={sources?.length ?? null}
        onSend={send}
        onRetry={retry}
        onNewChat={newChat}
        onAddSource={openFilePicker}
      />

      <input
        ref={fileInput}
        className="hidden-input"
        type="file"
        accept={ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
        onChange={handleFileChange}
        tabIndex={-1}
        aria-hidden="true"
      />

      {notice && (
        <div
          className={`toast is-${notice.kind}`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="icon-button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
          >
            <CloseIcon />
          </button>
        </div>
      )}
    </div>
  )
}

export default App
