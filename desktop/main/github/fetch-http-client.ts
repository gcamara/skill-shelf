import type { HttpClient, HttpRequest, HttpResponse } from '../ports.ts';

export type FetchFunction = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; text(): Promise<string> }>;

/**
 * The HTTP port over `fetch`, injected so tests and the smoke run never touch
 * the network. Bodies go out as JSON; an empty or non-JSON body reads as null.
 *
 * @example new FetchHttpClient(globalThis.fetch).send({ method: 'GET', url, headers: {} })
 */
export class FetchHttpClient implements HttpClient {
  private readonly fetchFunction: FetchFunction;

  constructor(fetchFunction: FetchFunction) {
    this.fetchFunction = fetchFunction;
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    const headers = request.body === undefined ? request.headers : { ...request.headers, 'Content-Type': 'application/json' };
    const body = request.body === undefined ? undefined : JSON.stringify(request.body);
    const response = await this.fetchFunction(request.url, { method: request.method, headers, body });
    return { status: response.status, json: parseJson(await response.text()) };
  }
}

function parseJson(text: string): unknown {
  if (text.trim() === '') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
