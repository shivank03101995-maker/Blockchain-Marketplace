import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const applyUser = (nextUser) => {
    if (nextUser) {
      setUser(nextUser);
      setIsAuthenticated(true);
      api.setUser(nextUser);
    } else {
      setUser(null);
      setIsAuthenticated(false);
      api.removeUser();
    }
  };

  useEffect(() => {
    // Check if user is already logged in
    const storedUser = api.getUser();
    const token = api.getToken();

    if (storedUser && token) {
      applyUser(storedUser);
      // Verify token is still valid
      api.getCurrentUser()
        .then((response) => {
          if (response.data?.user) {
            applyUser(response.data.user);
          }
        })
        .catch(() => {
          // Ignore transient errors here; keep existing session
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email, password, otpSessionId = null, emailOtp = null, phoneOtp = null) => {
    try {
      const response = await api.login(email, password, otpSessionId, emailOtp, phoneOtp);
      if (response.data?.user) {
        applyUser(response.data.user);
        return { success: true, data: response.data };
      }
      return { success: false, message: 'Login failed' };
    } catch (error) {
      return { success: false, message: error.message || 'Login failed' };
    }
  };

  const signup = async (userData) => {
    try {
      const response = await api.signup(userData);
      if (response.data?.user) {
        applyUser(response.data.user);
        return { success: true, data: response.data };
      }
      return { success: false, message: 'Signup failed' };
    } catch (error) {
      return { success: false, message: error.message || 'Signup failed' };
    }
  };

  const logout = () => {
    api.logout();
    applyUser(null);
    try {
      sessionStorage.removeItem('drc_marketplace_role');
    } catch (_) {}
  };

  const value = {
    user,
    isAuthenticated,
    loading,
    login,
    signup,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};


