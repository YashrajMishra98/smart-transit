import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import api from "../services/api";

const AUTH_BASE = "/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchUser = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const { data } = await api.get(`${AUTH_BASE}/me`);
      setUser(data.user);
    } catch (err) {
      localStorage.removeItem("token");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const login = async (email, password) => {
    setError(null);
    try {
      const { data } = await api.post(`${AUTH_BASE}/login`, {
        email,
        password,
      });
      localStorage.setItem("token", data.token);
      setUser(data.user);
      return data;
    } catch (err) {
      const message = err.response?.data?.error || "Login failed";
      setError(message);
      throw new Error(message);
    }
  };

  const register = async (name, email, password) => {
    setError(null);
    try {
      const { data } = await api.post(`${AUTH_BASE}/register`, {
        name,
        email,
        password,
      });
      localStorage.setItem("token", data.token);
      setUser(data.user);
      return data;
    } catch (err) {
      const message = err.response?.data?.error || "Registration failed";
      setError(message);
      throw new Error(message);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  const isAdmin = user?.role === "admin";
  const isDriver = user?.role === "driver";
  const isPassenger = user?.role === "passenger";

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        login,
        register,
        logout,
        fetchUser,
        isAdmin,
        isDriver,
        isPassenger,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
