const PLAYER_ID_KEY = "priceguess_player_id";
const DISPLAY_NAME_KEY = "priceguess_display_name";

// Auth user data injected by Astro pages via window.__PRICEGUESS_USER__
type AuthUser = {
  id: string;
  displayName: string;
};

export function getOrCreatePlayerId(): string {
  // If logged in, use the authenticated user's ID
  const authUser = getAuthUser();
  if (authUser) return authUser.id;

  // Otherwise, use anonymous UUID
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export function getDisplayName(): string {
  const authUser = getAuthUser();
  if (authUser) return authUser.displayName;
  return localStorage.getItem(DISPLAY_NAME_KEY) || "שחקן אנונימי";
}

export function setDisplayName(name: string): void {
  localStorage.setItem(DISPLAY_NAME_KEY, name);
}

export function isAuthenticated(): boolean {
  return !!getAuthUser();
}

export function syncPlayerIdToCookie(): void {
  const id = localStorage.getItem(PLAYER_ID_KEY);
  if (id) {
    document.cookie = `priceguess_anon_id=${id}; path=/; max-age=300; SameSite=Lax`;
  }
}

function getAuthUser(): AuthUser | null {
  try {
    const user = (window as any).__PRICEGUESS_USER__;
    if (user && user.id) return user as AuthUser;
  } catch {}
  return null;
}
