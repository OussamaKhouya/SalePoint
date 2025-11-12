import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ShellLayout } from './components/ShellLayout';
import { Sell } from './pages/Sell';
import { Products } from './pages/Products';
import { Customers } from './pages/Customers';
import { Inventory } from './pages/Inventory';
import { SyncStatus } from './pages/SyncStatus';
import { Orders } from './pages/Orders';
import { Login } from './pages/Login';
import { Settings } from './pages/Settings';
import { SessionProvider, useSession } from './state/Session';
import { SettingsProvider } from './state/Settings';
import { SetupCashier } from './pages/SetupCashier';

const Protected: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isLoggedIn } = useSession();
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  return children;
};

export const App: React.FC = () => {
  return (
    <SettingsProvider>
      <SessionProvider>
        <ShellLayout>
          <Routes>
          <Route path="/" element={<Navigate to="/sell" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/setup-cashier" element={<SetupCashier />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/sell" element={<Protected><Sell /></Protected>} />
          <Route path="/products" element={<Protected><Products /></Protected>} />
          <Route path="/customers" element={<Protected><Customers /></Protected>} />
          <Route path="/inventory" element={<Protected><Inventory /></Protected>} />
          <Route path="/sync" element={<Protected><SyncStatus /></Protected>} />
          <Route path="/orders" element={<Protected><Orders /></Protected>} />
          <Route path="*" element={<Navigate to="/sell" replace />} />
          </Routes>
        </ShellLayout>
      </SessionProvider>
    </SettingsProvider>
  );
};
