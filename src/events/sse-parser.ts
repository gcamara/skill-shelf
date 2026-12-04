export interface SseMessage {
  /** The `event:` field; "message" when the block had none, as the SSE spec says. */
  event: string;
  /** `data:` lines joined with a newline. */
  data: string;
  /** The `id:` field, or null. */
  id: string | null;
}

export interface SseParser {
  /** Feeds decoded text; returns every message completed by it. */
  push(chunk: string): SseMessage[];
}

/**
 * Incremental Server-Sent Events parser: chunks in, messages out. Handles events split
 * across chunks, CRLF, LF and CR line ends (even a CRLF split between chunks), comment
 * lines and multi-line data. A block without data is dropped, per the spec.
 *
 * @example createSseParser().push('event: a\ndata: 1\n\n') // [{ event: 'a', data: '1', id: null }]
 */
export function createSseParser(): SseParser {
  let buffer = '';
  let fields = emptyFields();

  function push(chunk: string): SseMessage[] {
    buffer += chunk;
    const out: SseMessage[] = [];
    for (let line = takeLine(); line !== null; line = takeLine()) {
      const message = applyLine(line);
      if (message) out.push(message);
    }
    return out;
  }

  function takeLine(): string | null {
    const match = /\r\n|\r|\n/.exec(buffer);
    if (!match) return null;
    // A lone CR at the very end may be the first half of a CRLF: wait for the next chunk.
    if (match[0] === '\r' && match.index === buffer.length - 1) return null;
    const line = buffer.slice(0, match.index);
    buffer = buffer.slice(match.index + match[0].length);
    return line;
  }

  function applyLine(line: string): SseMessage | null {
    if (line === '') return dispatch();
    if (line.startsWith(':')) return null;
    const colon = line.indexOf(':');
    const name = colon === -1 ? line : line.slice(0, colon);
    const raw = colon === -1 ? '' : line.slice(colon + 1);
    recordField(name, raw.startsWith(' ') ? raw.slice(1) : raw);
    return null;
  }

  function recordField(name: string, value: string): void {
    if (name === 'event') fields.event = value;
    else if (name === 'data') fields.data.push(value);
    else if (name === 'id') fields.id = value;
  }

  function dispatch(): SseMessage | null {
    const done = fields;
    fields = emptyFields();
    if (done.data.length === 0) return null;
    return { event: done.event || 'message', data: done.data.join('\n'), id: done.id };
  }

  return { push };
}

function emptyFields(): { event: string; data: string[]; id: string | null } {
  return { event: '', data: [], id: null };
}
