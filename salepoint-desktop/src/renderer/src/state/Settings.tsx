import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ShopSettings = {
  shopName: string;
  address: string;
  phone: string;
  logoUrl: string;
  receiptWidth: '58mm' | '80mm';
};

const DEFAULTS: ShopSettings = {
  shopName: 'SalePoint Store',
  address: '123 Main St, City',
  phone: '+000 000 000',
  logoUrl: '',
  receiptWidth: '58mm'
};

type SettingsState = {
  settings: ShopSettings;
  save: (s: Partial<ShopSettings>) => void;
};

const STORAGE_KEY = 'salepoint.settings.v1';
const SettingsContext = createContext<SettingsState | undefined>(undefined);

export const SettingsProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [settings, setSettings] = useState<ShopSettings>(DEFAULTS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setSettings({ ...DEFAULTS, ...parsed });
      }
    } catch {}
  }, []);

  const save = (s: Partial<ShopSettings>) => {
    setSettings(prev => {
      const next = { ...prev, ...s };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const value = useMemo(() => ({ settings, save }), [settings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}

