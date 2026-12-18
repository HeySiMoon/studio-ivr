const API_KEY_COOKIE_NAME = 'studio_ivr_gemini_api_key';
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 anno

function readCookieOnly(): string {
  if (typeof document === 'undefined') return '';
  const cookies = document.cookie ? document.cookie.split('; ') : [];
  const prefix = `${API_KEY_COOKIE_NAME}=`;
  for (const cookie of cookies) {
    if (cookie.startsWith(prefix)) {
      try {
        return decodeURIComponent(cookie.slice(prefix.length)).trim();
      } catch {
        return cookie.slice(prefix.length).trim();
      }
    }
  }
  return '';
}

export function getGeminiApiKeyFromCookie(): string {
  const fromCookie = readCookieOnly();
  if (fromCookie) return fromCookie;

  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    try {
      return (window.localStorage.getItem(API_KEY_COOKIE_NAME) ?? '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

export function saveGeminiApiKeyToCookie(apiKey: string): void {
  if (typeof document === 'undefined') return;
  const cleanKey = apiKey.trim();
  const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${API_KEY_COOKIE_NAME}=${encodeURIComponent(cleanKey)}; max-age=${COOKIE_MAX_AGE_SECONDS}; path=/; SameSite=Strict${secureFlag}`;

  if (window.location.protocol === 'file:' || !readCookieOnly()) {
    try {
      window.localStorage.setItem(API_KEY_COOKIE_NAME, cleanKey);
    } catch {
      // ignore storage quota errors
    }
  }
}

export function deleteGeminiApiKeyCookie(): void {
  if (typeof document === 'undefined') return;
  const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${API_KEY_COOKIE_NAME}=; max-age=0; path=/; SameSite=Strict${secureFlag}`;

  try {
    window.localStorage.removeItem(API_KEY_COOKIE_NAME);
  } catch {
    // ignore storage errors
  }
}
