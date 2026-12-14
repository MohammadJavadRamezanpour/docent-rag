export type Source = {
  id?: string
  name: string
  path?: string
  size?: number
  created_at?: string
}

type ApiResponse = {
  status?: string
  response?: string
  message?: string
  detail?: unknown
}

// nginx answers 502/504 with an HTML page, so a body that is not JSON is
// treated as empty and the status code becomes the error message.
async function readJson(response: Response): Promise<ApiResponse> {
  try {
    return (await response.json()) as ApiResponse
  } catch {
    return {}
  }
}

function toError(result: ApiResponse, response: Response, fallback: string): Error {
  if (typeof result.detail === 'string') return new Error(result.detail)
  if (result.message) return new Error(result.message)
  return new Error(`${fallback} (${response.status})`)
}

export async function fetchSources(): Promise<Source[]> {
  const response = await fetch('/api/sources')

  if (!response.ok) {
    throw new Error(`Could not load your sources (${response.status})`)
  }

  const data: unknown = await response.json()

  if (!Array.isArray(data)) {
    throw new Error('The sources API returned an unexpected response.')
  }

  return data as Source[]
}

export async function uploadSource(file: File): Promise<void> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch('/api/upload_source', {
    method: 'POST',
    body: formData,
  })
  const result = await readJson(response)

  if (!response.ok || result.status !== 'success') {
    throw toError(result, response, 'Upload failed')
  }
}

export async function deleteSource(id: string): Promise<void> {
  const response = await fetch(`/api/sources/${id}`, { method: 'DELETE' })
  const result = await readJson(response)

  if (!response.ok || result.status !== 'success') {
    throw toError(result, response, 'Delete failed')
  }
}

// sessionId ties questions into one conversation, so the assistant
// remembers earlier turns of the same chat.
export async function askQuestion(query: string, sessionId: string): Promise<string> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, session_id: sessionId }),
  })
  const result = await readJson(response)

  if (!response.ok || result.status !== 'success') {
    throw toError(result, response, 'The chat request failed')
  }

  return result.response?.trim() || 'The assistant returned an empty answer.'
}

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await fetch('/api/health')
    return response.ok
  } catch {
    return false
  }
}

export const ACCEPTED_EXTENSIONS = ['txt', 'md', 'pdf']
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024 // nginx client_max_body_size
