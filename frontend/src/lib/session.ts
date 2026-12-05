// The access token lives only in memory (never localStorage). The refresh token is an httpOnly cookie.
let accessToken: string | null = null;
const endedListeners = new Set<() => void>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** Called when the session cannot be refreshed; the app shell sends the user to the sign-in page. */
export function endSession(): void {
  accessToken = null;
  for (const listener of endedListeners) listener();
}

export function onSessionEnded(listener: () => void): () => void {
  endedListeners.add(listener);
  return () => endedListeners.delete(listener);
}

const LAST_EMAIL_KEY = "milk.lastEmail";

/** Remembers the last email used to sign in on this device, so people only type their password. */
export function rememberEmail(email: string): void {
  try {
    localStorage.setItem(LAST_EMAIL_KEY, email);
  } catch {
    // Storage can be unavailable (private mode); remembering is only a convenience.
  }
}

export function lastEmail(): string {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}
