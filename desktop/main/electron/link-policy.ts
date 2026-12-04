/**
 * True for the one kind of address the app opens outside itself: an https
 * link, handed to the system browser. Everything else (file:, javascript:,
 * http:, a malformed string) is blocked.
 *
 * @example isExternalHttpsLink('https://github.com/login/device') // true
 */
export function isExternalHttpsLink(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * True when navigating the window to `url` stays inside the app's own page.
 *
 * @example isOwnPage('file:///app/placeholder.html', 'file:///app/placeholder.html') // true
 */
export function isOwnPage(url: string, ownUrl: string): boolean {
  return url === ownUrl;
}
