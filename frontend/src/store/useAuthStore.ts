import { create } from 'zustand';
import { User, Role } from '../types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  token: string | null;
  refreshToken: string | null;
  isDemoMode: boolean;
  login: (email: string, role: Role) => void;
  logout: () => void;
  toggleDemoMode: () => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setAuth: (user: User, token: string, refreshToken: string) => void;
}

export const DEFAULT_DEMO_USER: User = {
  id: 'usr_admin_01',
  name: 'Admin User',
  email: 'admin@contextos.local',
  role: 'ADMIN',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
  title: 'System Administrator',
};

const getStoredToken = () => localStorage.getItem('token') || 'demo_jwt_token_contextos_admin';
const getStoredRefreshToken = () => localStorage.getItem('refreshToken') || 'demo_refresh_token_contextos';
const getStoredUser = () => {
  const user = localStorage.getItem('user');
  if (user) {
    try {
      return JSON.parse(user);
    } catch {
      return DEFAULT_DEMO_USER;
    }
  }
  return DEFAULT_DEMO_USER;
};

export const useAuthStore = create<AuthState>((set) => ({
  user: getStoredUser(),
  isAuthenticated: true,
  token: getStoredToken(),
  refreshToken: getStoredRefreshToken(),
  isDemoMode: true,
  
  login: (email: string, role: Role) => {
    const name = email.split('@')[0];
    const formattedName = name.charAt(0).toUpperCase() + name.slice(1);
    const user: User = {
      id: `usr_${Date.now()}`,
      name: formattedName || (role === 'ADMIN' ? 'Admin User' : 'Participant User'),
      email,
      role,
      avatarUrl: role === 'ADMIN' 
        ? 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
        : 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      title: role === 'ADMIN' ? 'System Administrator' : 'Project Contributor',
    };
    const token = 'mock_jwt_token_user_logged_in';
    const refreshToken = 'mock_refresh_token';
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('token', token);
    localStorage.setItem('refreshToken', refreshToken);
    set({
      user,
      isAuthenticated: true,
      token,
      refreshToken,
      isDemoMode: true,
    });
  },
  
  setAuth: (user: User, token: string, refreshToken: string) => {
    localStorage.setItem('token', token);
    localStorage.setItem('refreshToken', refreshToken);
    localStorage.setItem('user', JSON.stringify(user));
    set({ user, token, refreshToken, isAuthenticated: true, isDemoMode: false });
  },

  setTokens: (accessToken: string, refreshToken: string) => {
    localStorage.setItem('token', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    set({ token: accessToken, refreshToken });
  },

  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    set({ user: null, isAuthenticated: false, token: null, refreshToken: null });
  },
  
  toggleDemoMode: () => {
    set((state) => ({ isDemoMode: !state.isDemoMode }));
  }
}));
