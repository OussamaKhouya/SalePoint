import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

type SessionState = {
  cashierName: string | null;
  isLoggedIn: boolean;
  login: (name: string) => void;
  logout: () => void;
};

const SessionContext = createContext<SessionState | undefined>(undefined);

const STORAGE_KEY = 'salepoint.session.v1';

export const SessionProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [cashierName, setCashierName] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.cashierName) setCashierName(parsed.cashierName);
      }
    } catch {}
  }, []);

  const login = (name: string) => {
    setCashierName(name);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ cashierName: name, at: Date.now() }));
  };

  const logout = () => {
    setCashierName(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const value = useMemo(() => ({ cashierName, isLoggedIn: !!cashierName, login, logout }), [cashierName]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
};

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}

