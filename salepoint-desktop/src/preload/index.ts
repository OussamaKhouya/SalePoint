import { contextBridge, ipcRenderer } from 'electron';
console.log('[preload] exposing API');

contextBridge.exposeInMainWorld('api', {
  listProducts: () => ipcRenderer.invoke('products:list'),
  upsertProduct: (p: any) => ipcRenderer.invoke('products:upsert', p),
  deleteProduct: (id: string) => ipcRenderer.invoke('products:delete', id),
  getSyncStatus: () => ipcRenderer.invoke('sync:status'),
  runSyncNow: () => ipcRenderer.invoke('sync:runOnce'),
  getSyncBase: () => ipcRenderer.invoke('sync:getBase'),
  setSyncBase: (url: string) => ipcRenderer.invoke('sync:setBase', url),
  findProductBySku: (sku: string) => ipcRenderer.invoke('products:findBySku', sku),
  listCustomers: () => ipcRenderer.invoke('customers:list'),
  createSale: (sale: { customer_id?: string | null; discount?: number; payment?: { method?: string; amount?: number }; lines: Array<{ product_id: string; qty: number }> }) =>
    ipcRenderer.invoke('sales:create', sale)
  ,
  listSales: (filters: { from?: string, to?: string }) => ipcRenderer.invoke('sales:list', filters),
  getSaleDetail: (saleId: string) => ipcRenderer.invoke('sales:detail', saleId),
  getSalesSummary: (filters: { from?: string, to?: string }) => ipcRenderer.invoke('sales:summary', filters),
  listCashiers: () => ipcRenderer.invoke('cashiers:list'),
  createCashier: (payload: { name: string, pin: string }) => ipcRenderer.invoke('cashiers:create', payload),
  verifyCashier: (payload: { cashier_id: string, pin: string }) => ipcRenderer.invoke('cashiers:verify', payload)
  ,
  seedProducts: (count: number) => ipcRenderer.invoke('products:seed', count)
});

declare global {
  interface Window {
    api: {
      listProducts: () => Promise<any[]>;
      upsertProduct: (p: any) => Promise<any>;
      deleteProduct: (id: string) => Promise<void>;
      getSyncStatus: () => Promise<{
        device_id: string | null;
        last_server_checkpoint: string | null;
        last_push_at: string | null;
        last_pull_at: string | null;
        outbox_count: number;
      }>;
      runSyncNow: () => Promise<{ ok: boolean }>;
      getSyncBase: () => Promise<string>;
      setSyncBase: (url: string) => Promise<{ ok: boolean; value: string }>;
      findProductBySku: (sku: string) => Promise<any | undefined>;
      listCustomers: () => Promise<Array<{ id: string; name: string; phone?: string }>>;
      createSale: (sale: { customer_id?: string | null; discount?: number; payment?: { method?: string; amount?: number }; lines: Array<{ product_id: string; qty: number }> }) => Promise<{ sale_id: string; total: number; subtotal: number; tax: number; paid: number; discount: number; method: string }>;
      listSales: (filters: { from?: string, to?: string }) => Promise<Array<{ id: string; date: string; total: number; paid: number; change: number; method: string }>>;
      getSaleDetail: (saleId: string) => Promise<{ sale: { id: string; total: number; paid: number; payment_method: string; created_at: string; closed_at: string }, lines: Array<{ id: string; qty: number; unit_price: number; tax_rate: number; line_total: number; name: string; sku: string }> } | null>;
      getSalesSummary: (filters: { from?: string, to?: string }) => Promise<{ salesAmount: number; salesCount: number; itemsSold: number; productsCount: number; productStats: Array<{ id: string; name: string; sold: number; available: number; sales: number }> }>;
      listCashiers: () => Promise<Array<{ id: string; name: string }>>;
      createCashier: (payload: { name: string; pin: string }) => Promise<{ id: string; name: string }>;
      verifyCashier: (payload: { cashier_id: string; pin: string }) => Promise<{ ok: boolean; name?: string }>;
      seedProducts: (count: number) => Promise<{ inserted: number }>;
    };
  }
}
