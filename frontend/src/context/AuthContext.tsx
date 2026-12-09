import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { api } from '../services/api';
import type { User, NotificationRecord } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  unreadCount: number;
  systemHealth: {
    geminiMode: string;
    databaseMode: string;
  } | null;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: { name: string; email: string; password: string; phone?: string }) => Promise<User>;
  logout: () => void;
  refreshNotificationsCount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('reunite_token'));
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [systemHealth, setSystemHealth] = useState<{ geminiMode: string; databaseMode: string } | null>(null);

  const refreshNotificationsCount = useCallback(async () => {
    if (!localStorage.getItem('reunite_token')) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await api.get<{ unreadCount: number }>('/notifications');
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // ignore silently if unauthenticated
    }
  }, []);

  useEffect(() => {
    api
      .get('/health')
      .then((res) => setSystemHealth(res.data))
      .catch(() => null);
  }, []);

  useEffect(() => {
    async function bootstrap() {
      const savedToken = localStorage.getItem('reunite_token');
      if (!savedToken) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get<{ user: User }>('/auth/me');
        setUser(res.data.user);
        setToken(savedToken);
        await refreshNotificationsCount();
      } catch {
        localStorage.removeItem('reunite_token');
        setToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    bootstrap();
  }, [refreshNotificationsCount]);

  useEffect(() => {
    if (!token || !user) return;
    const socket: Socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('notification', (_notif: NotificationRecord) => {
      setUnreadCount((c) => c + 1);
    });

    return () => {
      socket.disconnect();
    };
  }, [token, user]);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: User }>('/auth/login', { email, password });
    localStorage.setItem('reunite_token', res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    await refreshNotificationsCount();
    return res.data.user;
  };

  const register = async (payload: { name: string; email: string; password: string; phone?: string }) => {
    const res = await api.post<{ token: string; user: User }>('/auth/register', payload);
    localStorage.setItem('reunite_token', res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    setUnreadCount(0);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('reunite_token');
    setToken(null);
    setUser(null);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        unreadCount,
        systemHealth,
        login,
        register,
        logout,
        refreshNotificationsCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
