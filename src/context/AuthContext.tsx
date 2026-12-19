import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { authApi, AuthResponse, LoginRequest, AdminLoginRequest, RegisterRequest } from '../services/api';

interface User {
  id: string;
  email: string;
  role: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  adminLogin: (username: string, password: string) => Promise<void>;
  register: (email: string, password: string, role?: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  error: string | null;
  setError: (msg: string | null) => void;
  csrfToken: string | null;
  setCsrfToken: (token: string | null) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);

  const checkAuth = useCallback(async () => {
    try {
      const result = await authApi.me();
      setUser(result.data.user);
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = useCallback(async (email: string, password: string) => {
    setError(null);
    try {
      const result = await authApi.login({ email, password });
      // Extract CSRF token from response for subsequent requests
      if (result.data.csrfToken) {
        setCsrfToken(result.data.csrfToken);
      }
      setUser(result.data.user);
    } catch (err: any) {
      setError(err.message || 'Login failed');
      throw err;
    }
  }, []);

  const adminLogin = useCallback(async (username: string, password: string) => {
    setError(null);
    try {
      const result = await authApi.adminLogin({ username, password });
      // Extract CSRF token from response for subsequent requests
      if (result.data.csrfToken) {
        setCsrfToken(result.data.csrfToken);
      }
      setUser(result.data.user);
    } catch (err: any) {
      setError(err.message || 'Admin login failed');
      throw err;
    }
  }, []);

  const register = useCallback(async (email: string, password: string, role?: string) => {
    setError(null);
    try {
      const result = await authApi.register({ email, password, role });
      // Extract CSRF token from response for subsequent requests
      if (result.data.csrfToken) {
        setCsrfToken(result.data.csrfToken);
      }
      setUser(result.data.user);
    } catch (err: any) {
      setError(err.message || 'Registration failed');
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    setError(null);
    try {
      // Browser automatically sends csrfToken cookie with credentials: 'include'
      await authApi.logout();
    } catch {
      // Ignore logout errors
    } finally {
      setUser(null);
      setCsrfToken(null);
    }
  }, []);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    adminLogin,
    register,
    logout,
    checkAuth,
    error,
    setError,
    csrfToken,
    setCsrfToken,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
