'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authService } from '@/services/auth/mock-auth-adapter';
import type {
  LoginCredentials,
  ProfileUpdatePayload,
  RegisterPayload,
  UserRole,
  UserSession,
} from '@/types/auth';

export interface AuthContextValue {
  user: UserSession | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  demoAccounts: UserSession[];
  login: (credentials: LoginCredentials) => Promise<UserSession>;
  register: (payload: RegisterPayload) => Promise<UserSession>;
  switchDemoRole: (role: UserRole) => Promise<UserSession>;
  updateProfile: (payload: ProfileUpdatePayload) => Promise<UserSession>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  initialUser = null,
}: {
  children: ReactNode;
  initialUser?: UserSession | null;
}) {
  const [user, setUser] = useState<UserSession | null>(initialUser);
  const [isLoading, setIsLoading] = useState<boolean>(initialUser === null);

  useEffect(() => {
    if (initialUser !== null) {
      setIsLoading(false);
      return;
    }

    let active = true;
    authService
      .getCurrentSession()
      .then((session) => {
        if (active) {
          setUser(session);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [initialUser]);

  const login = useCallback(async (credentials: LoginCredentials) => {
    const session = await authService.login(credentials);
    setUser(session);
    return session;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const session = await authService.register(payload);
    setUser(session);
    return session;
  }, []);

  const switchDemoRole = useCallback(async (role: UserRole) => {
    const session = await authService.switchDemoRole(role);
    setUser(session);
    return session;
  }, []);

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload) => {
      if (!user) {
        throw new Error('You must be signed in to update your profile.');
      }
      const updated = await authService.updateProfile(user.id, payload);
      setUser(updated);
      return updated;
    },
    [user],
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const demoAccounts = useMemo(() => authService.getDemoAccounts(), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      demoAccounts,
      login,
      register,
      switchDemoRole,
      updateProfile,
      logout,
    }),
    [user, isLoading, demoAccounts, login, register, switchDemoRole, updateProfile, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
