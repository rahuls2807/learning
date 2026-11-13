import * as SecureStore from 'expo-secure-store';
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { Account, apiRequest } from '@/lib/api';

type AuthResponse = {
  account: Account;
  accessToken: string;
  expiresAtUtc: string;
};

type AppContextValue = {
  account: Account | null;
  token: string | null;
  favorites: number[];
  ready: boolean;
  notice: string;
  setNotice: (message: string) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role: Account['role']) => Promise<void>;
  logout: () => Promise<void>;
  toggleFavorite: (listingId: number) => Promise<void>;
  refreshFavorites: () => Promise<void>;
};

const TOKEN_KEY = 'celebratemyday.access-token';
const AppContext = createContext<AppContextValue | null>(null);

async function readToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window === 'undefined' ? null : window.sessionStorage.getItem(TOKEN_KEY);
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

async function writeToken(token: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    }
    return;
  }
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export function AppProvider({ children }: PropsWithChildren) {
  const [account, setAccount] = useState<Account | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');

  const refreshFavorites = useCallback(async () => {
    if (!token) {
      setFavorites([]);
      return;
    }
    setFavorites(await apiRequest<number[]>('/api/favorites', token));
  }, [token]);

  const clearSession = useCallback(async () => {
    await writeToken(null);
    setToken(null);
    setAccount(null);
    setFavorites([]);
  }, []);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const savedToken = await readToken();
        if (!savedToken) return;
        const restored = await apiRequest<Account | { authenticated: false }>('/api/account', savedToken);
        if (!active) return;
        if ('authenticated' in restored) {
          await writeToken(null);
          return;
        }
        setToken(savedToken);
        setAccount(restored);
        setFavorites(await apiRequest<number[]>('/api/favorites', savedToken));
      } catch (error) {
        if (active) setNotice(error instanceof Error ? error.message : 'Could not restore your account.');
      } finally {
        if (active) setReady(true);
      }
    }
    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const authenticate = useCallback(async (
    endpoint: string,
    payload: Record<string, string>,
  ) => {
    const result = await apiRequest<AuthResponse>(endpoint, null, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await writeToken(result.accessToken);
    setToken(result.accessToken);
    setAccount(result.account);
    setFavorites(await apiRequest<number[]>('/api/favorites', result.accessToken));
    setNotice('');
  }, []);

  const login = useCallback((email: string, password: string) =>
    authenticate('/api/auth/login', { email, password }), [authenticate]);

  const register = useCallback((name: string, email: string, password: string, role: Account['role']) =>
    authenticate('/api/auth/register', {
      displayName: name,
      email,
      password,
      accountType: role,
    }), [authenticate]);

  const logout = useCallback(async () => {
    await clearSession();
    setNotice('You have signed out.');
  }, [clearSession]);

  const toggleFavorite = useCallback(async (listingId: number) => {
    if (!token) throw new Error('Sign in to save favourites across your devices.');
    const saved = favorites.includes(listingId);
    await apiRequest(`/api/favorites/${listingId}`, token, { method: saved ? 'DELETE' : 'POST' });
    setFavorites(current => saved
      ? current.filter(id => id !== listingId)
      : [...current, listingId]);
  }, [favorites, token]);

  const value = useMemo(() => ({
    account,
    token,
    favorites,
    ready,
    notice,
    setNotice,
    login,
    register,
    logout,
    toggleFavorite,
    refreshFavorites,
  }), [account, token, favorites, ready, notice, login, register, logout, toggleFavorite, refreshFavorites]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider.');
  return value;
}
