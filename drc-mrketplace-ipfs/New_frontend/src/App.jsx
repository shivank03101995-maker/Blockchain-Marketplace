import { useCallback, useEffect, useMemo, useState } from "react";
import { clearAuth, getStoredAuth } from "./api";
import { LANGUAGE_STORAGE_KEY, LanguageProvider } from "./context/LanguageContext";
import HomePage from "./pages/HomePage";
import AdminPanel from "./pages/AdminPanel";
import PropertyDashboardPage from "./pages/PropertyDashboardPage";

function safeParseUser(userLabel) {
  try {
    return JSON.parse(userLabel || "{}");
  } catch {
    return {};
  }
}

export default function App() {
  const [adminAuth, setAdminAuth] = useState(() => getStoredAuth());
  const [language, setLanguage] = useState(() => {
    if (typeof window === "undefined") return "en";
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) || "en";
  });

  const refreshAuth = useCallback(() => {
    setAdminAuth(getStoredAuth());
  }, []);

  const handleAuthSuccess = useCallback((authPayload = null) => {
    if (authPayload?.token && authPayload?.user) {
      setAdminAuth({
        token: authPayload.token,
        user: JSON.stringify(authPayload.user)
      });
      return;
    }

    setAdminAuth(getStoredAuth());
  }, []);

  useEffect(() => {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language === "hi" ? "hi" : "en";
  }, [language]);

  const parsedRole = useMemo(() => {
    return safeParseUser(adminAuth.user)?.role || "";
  }, [adminAuth.user]);

  const isLoggedIn = Boolean(adminAuth.token && parsedRole);
  const isAdminLoggedIn = Boolean(adminAuth.token && parsedRole === "authority");

  const handleUserLogout = useCallback(() => {
    clearAuth();
    refreshAuth();
  }, [refreshAuth]);

  return (
    <LanguageProvider value={{ language, setLanguage }}>
      {!isLoggedIn ? (
        <HomePage onAuthSuccess={handleAuthSuccess} />
      ) : isAdminLoggedIn ? (
        <AdminPanel token={adminAuth.token} userLabel={adminAuth.user} onLogout={refreshAuth} />
      ) : (
        <PropertyDashboardPage
          token={adminAuth.token}
          userLabel={adminAuth.user}
          onLogout={handleUserLogout}
        />
      )}
    </LanguageProvider>
  );
}
