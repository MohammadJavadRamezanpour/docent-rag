import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { MessageText } from './MessageText'
import { CheckIcon, CopyIcon, NewChatIcon, RetryIcon, SendIcon, UploadIcon } from './icons'

export type ChatMessage = {
  id: string
  role: 'assistant' | 'user'
  text: string
  // Set on a failed answer: the question to ask again with "Try again".
  failedQuestion?: string
}

export type ApiStatus = 'checking' | 'online' | 'offline'

const STATUS_LABEL: Record<ApiStatus, string> = {
  checking: 'Connecting…',
  online: 'Connected',
  offline: 'API offline',
}

const SUGGESTIONS = [
  'Summarize my sources',
  'What are the key points?',
  'List any important dates or deadlines',
]

type ChatPanelProps = {
  messages: ChatMessage[]
  sending: boolean
  apiStatus: ApiStatus
  sourceCount: number | null
  onSend: (text: string) => void
  onRetry: (message: ChatMessage) => void
  onNewChat: () => void
  onAddSource: () => void
}

export function ChatPanel({
  messages,
  sending,
  apiStatus,
  sourceCount,
  onSend,
  onRetry,
  onNewChat,
  onAddSource,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const conversationEnd = useRef<HTMLDivElement>(null)
  const hasScrolled = useRef(false)

  // Keep the newest message in view; jump on first render, glide after.
  useEffect(() => {
    conversationEnd.current?.scrollIntoView({
      block: 'end',
      behavior: hasScrolled.current ? 'smooth' : 'auto',
    })
    hasScrolled.current = true
  }, [messages.length, sending])

  // Grow the composer with its content, up to a limit.
  useLayoutEffect(() => {
    const element = textarea.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 168)}px`
  }, [draft])

  function submit() {
    const text = draft.trim()
    if (!text || sending) return
    onSend(text)
    setDraft('')
    textarea.current?.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  async function copyAnswer(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.text)
      setCopiedId(message.id)
      window.setTimeout(() => setCopiedId((id) => (id === message.id ? null : id)), 1600)
    } catch {
      // Clipboard access can be blocked; copying is optional.
    }
  }

  const empty = messages.length === 0
  const noSources = sourceCount === 0

  return (
    <main className="chat-panel">
      <header className="topbar">
        <div className="topbar-title">
          <h1>Ask your sources</h1>
          <p>Answers come only from the files you add.</p>
        </div>
        <div className="topbar-actions">
          <span className={`status-pill is-${apiStatus}`} role="status">
            <span className="status-dot" />
            {STATUS_LABEL[apiStatus]}
          </span>
          <button
            type="button"
            className="ghost-button new-chat-button"
            aria-label="Start a new chat"
            onClick={onNewChat}
            disabled={empty || sending}
          >
            <NewChatIcon />
            <span>New chat</span>
          </button>
        </div>
      </header>

      <section className="conversation" aria-live="polite" aria-busy={sending}>
        <div className="conversation-inner">
          {empty ? (
            <div className="empty-chat">
              <div className="empty-mark" aria-hidden="true">S</div>
              <h2>What would you like to know?</h2>
              {noSources ? (
                <>
                  <p>Add a document first. The assistant answers only from your sources.</p>
                  <button type="button" className="primary-button" onClick={onAddSource}>
                    <UploadIcon />
                    Add a source
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Ask anything about your
                    {sourceCount ? ` ${sourceCount} source${sourceCount === 1 ? '' : 's'}` : ' sources'}.
                    If the answer isn’t in them, the assistant will say so.
                  </p>
                  <div className="suggestions">
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="suggestion"
                        onClick={() => onSend(suggestion)}
                        disabled={sending}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : (
            messages.map((message) => (
              <div className={`message-row ${message.role}`} key={message.id}>
                {message.role === 'assistant' && (
                  <span className="message-avatar" aria-hidden="true">S</span>
                )}
                <div className="message-body">
                  <div
                    className={`message-bubble${message.failedQuestion ? ' is-error' : ''}`}
                  >
                    {message.role === 'assistant' ? (
                      <MessageText text={message.text} />
                    ) : (
                      message.text
                    )}
                  </div>
                  {message.role === 'assistant' && (
                    <div className="message-actions">
                      {message.failedQuestion ? (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => onRetry(message)}
                          disabled={sending}
                        >
                          <RetryIcon />
                          Try again
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => copyAnswer(message)}
                        >
                          {copiedId === message.id ? <CheckIcon /> : <CopyIcon />}
                          {copiedId === message.id ? 'Copied' : 'Copy'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="message-row assistant">
              <span className="message-avatar" aria-hidden="true">S</span>
              <div className="message-bubble typing">
                <span className="typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                Searching your sources…
              </div>
            </div>
          )}

          <div ref={conversationEnd} />
        </div>
      </section>

      <div className="composer-area">
        <form className="composer" onSubmit={handleSubmit}>
          <textarea
            ref={textarea}
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={noSources ? 'Add a source, then ask a question…' : 'Ask a question about your sources…'}
            aria-label="Your question"
          />
          <button
            type="submit"
            className="send-button"
            disabled={sending || !draft.trim()}
            aria-label="Send question"
            title="Send"
          >
            <SendIcon />
          </button>
        </form>
        <p className="composer-hint">
          <span className="hint-keys">Enter to send · Shift + Enter for a new line · </span>
          Check important details against the original source.
        </p>
      </div>
    </main>
  )
}
