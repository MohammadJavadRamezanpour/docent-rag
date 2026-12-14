import { Fragment } from 'react'
import type { ReactNode } from 'react'

// A tiny Markdown renderer for assistant answers: paragraphs, bullet and
// numbered lists, headings, **bold** and `code`. It builds React elements
// instead of HTML, so model output can never inject markup.

const BULLET = /^\s*[-*•]\s+/
const NUMBERED = /^\s*(\d+)[.)]\s+/
const HEADING = /^\s*#{1,6}\s+/

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return <code key={index}>{part.slice(1, -1)}</code>
    }
    return part
  })
}

function isPlainLine(line: string): boolean {
  return (
    line.trim() !== '' &&
    !BULLET.test(line) &&
    !NUMBERED.test(line) &&
    !HEADING.test(line)
  )
}

export function MessageText({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (!line.trim()) {
      i += 1
      continue
    }

    if (HEADING.test(line)) {
      blocks.push(
        <p className="md-heading" key={blocks.length}>
          {renderInline(line.replace(HEADING, ''))}
        </p>,
      )
      i += 1
      continue
    }

    if (BULLET.test(line)) {
      const items: string[] = []
      while (i < lines.length && BULLET.test(lines[i])) {
        items.push(lines[i].replace(BULLET, ''))
        i += 1
      }
      blocks.push(
        <ul key={blocks.length}>
          {items.map((item, index) => (
            <li key={index}>{renderInline(item)}</li>
          ))}
        </ul>,
      )
      continue
    }

    const numbered = NUMBERED.exec(line)
    if (numbered) {
      const items: string[] = []
      while (i < lines.length && NUMBERED.test(lines[i])) {
        items.push(lines[i].replace(NUMBERED, ''))
        i += 1
      }
      blocks.push(
        <ol key={blocks.length} start={Number(numbered[1])}>
          {items.map((item, index) => (
            <li key={index}>{renderInline(item)}</li>
          ))}
        </ol>,
      )
      continue
    }

    const paragraph: string[] = []
    while (i < lines.length && isPlainLine(lines[i])) {
      paragraph.push(lines[i])
      i += 1
    }
    blocks.push(
      <p key={blocks.length}>
        {paragraph.map((part, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {renderInline(part)}
          </Fragment>
        ))}
      </p>,
    )
  }

  return <>{blocks}</>
}
