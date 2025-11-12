import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Input, Button, Space, Typography, Table, InputNumber, Select, Row, Col, Tag, message, Modal, Radio } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useSettings } from '../state/Settings';

type Product = {
  id: string; sku: string; name: string; price: number; tax_rate: number; stock_qty: number; active: number;
};

type CartLine = { product: Product; qty: number };

export const Sell: React.FC = () => {
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: () => window.api.listProducts() });
  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: () => window.api.listCustomers() });

  const [customerId, setCustomerId] = useState<string | null>(null);
  const [barcode, setBarcode] = useState('');
  const [search, setSearch] = useState('');
  const [discount, setDiscount] = useState<number>(0);
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<'cash' | 'card'>('cash');
  const [payInput, setPayInput] = useState<string>('');
  const [lines, setLines] = useState<CartLine[]>([]);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receipt, setReceipt] = useState<{
    saleId: string;
    items: Array<{ name: string; qty: number; unit: number; total: number }>;
    subtotal: number;
    tax: number;
    discount: number;
    total: number;
    paid: number;
    change: number;
    method: string;
  } | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const { settings } = useSettings();

  const addToCart = (p: Product) => {
    setLines(prev => {
      const idx = prev.findIndex(l => l.product.id === p.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [...prev, { product: p, qty: 1 }];
    });
  };

  const decQty = (id: string) => setLines(prev => prev.map(l => l.product.id === id ? { ...l, qty: Math.max(1, l.qty - 1) } : l));
  const incQty = (id: string) => setLines(prev => prev.map(l => l.product.id === id ? { ...l, qty: l.qty + 1 } : l));
  const removeLine = (id: string) => setLines(prev => prev.filter(l => l.product.id !== id));

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.product.price * l.qty, 0), [lines]);
  const tax = useMemo(() => lines.reduce((s, l) => s + (l.product.price * l.product.tax_rate) * l.qty, 0), [lines]);
  const total = Math.max(0, subtotal + tax - (discount || 0));
  const paid = Number(payInput || '0');
  const change = Math.max(0, paid - total);

  const tap = (s: string) => setPayInput(v => {
    if (s === 'AC') return '';
    if (s === 'BK') return v.slice(0, -1);
    if (s === '.' && v.includes('.')) return v;
    return (v + s);
  });

  const onScanAdd = async () => {
    const code = barcode.trim();
    if (!code) return;
    try {
      const p = await window.api.findProductBySku(code);
      if (p) addToCart(p);
      else message.warning('No product with that SKU');
    } finally {
      setBarcode('');
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    (products ?? []).forEach(p => { if (p.category) set.add(p.category); });
    return Array.from(set).sort();
  }, [products]);

  // Nice background palette for category cards
  const categoryColors = useMemo(() => (
    ['#E8F5E9', '#E3F2FD', '#FFF3E0', '#FCE4EC', '#EDE7F6', '#E0F2F1', '#FFFDE7', '#F3E5F5', '#E0F7FA', '#F1F8E9']
  ), []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = products ?? [];
    if (category) list = list.filter(p => p.category === category);
    if (!q) return list;
    return list.filter(p => p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q));
  }, [products, search, category]);

  const columns = [
    { title: '#', render: (_: any, __: any, index: number) => index + 1, width: 50 },
    { title: 'Item', dataIndex: ['product', 'name'] },
    {
      title: 'Qty', width: 160,
      render: (_: any, record: CartLine) => (
        <Space>
          <Button onClick={() => decQty(record.product.id)}>-</Button>
          <InputNumber min={1} value={record.qty} onChange={(v) => setLines(ls => ls.map(l => l.product.id === record.product.id ? { ...l, qty: Number(v) || 1 } : l))} />
          <Button onClick={() => incQty(record.product.id)}>+</Button>
        </Space>
      )
    },
    { title: 'Price', align: 'right' as const, render: (_: any, r: CartLine) => r.product.price.toLocaleString() },
    { title: '', width: 60, render: (_: any, r: CartLine) => <Button danger onClick={() => removeLine(r.product.id)}>×</Button> }
  ];

  return (
    <div className="sp-sell-root" style={{ height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
    <Row gutter={16} style={{ flex: 1, justifyContent:'space-between', height: '100%', overflow: 'hidden' }}>
      <Col span={14} style={{ height: '100%', overflow: 'hidden' }}>
        <Space direction="vertical" style={{ width: '100%', height: '100%', display: 'flex', minHeight: 0 }} size="middle">
          <div className="sp-panel">
          <Space>
            <Select
              style={{ minWidth: 260 }}
              placeholder="Walk-in customer"
              value={customerId ?? undefined}
              onChange={setCustomerId}
              options={(customers ?? []).map(c => ({ value: c.id, label: c.name }))}
              allowClear
            />
            <Button type="primary">+</Button>
          </Space>
          <Space.Compact style={{ width: '100%', marginTop: 8 }}>
            <Input
              placeholder="Scan barcode or enter SKU then press Enter"
              value={barcode}
              onChange={e => setBarcode(e.target.value)}
              onPressEnter={onScanAdd}
            />
            <Button type="primary" onClick={onScanAdd}>Add</Button>
          </Space.Compact>
          </div>
          <Card className="sp-panel sp-sell-leftCard" style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, flex: 1 }}>
            <div className="sp-sell-cartTable sp-green-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
              <Table<CartLine>
                size="small"
                rowKey={(r) => r.product.id}
                columns={columns}
                dataSource={lines}
                pagination={false}
              />
            </div>
            <div className="sp-sell-footer">
              <div>
                <div>Total Items: <b>{lines.reduce((s, l) => s + l.qty, 0)}</b></div>
                <div>Discount: <InputNumber min={0} value={discount} onChange={(v) => setDiscount(Number(v) || 0)} /></div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div>Subtotal: {subtotal.toLocaleString()}</div>
                <div>Tax: {tax.toLocaleString()}</div>
                <Typography.Title level={3} style={{ margin: 0 }}>Total: {total.toLocaleString()}</Typography.Title>
              </div>
            </div>
            <div className="sp-sell-actions">
              <Button className="sp-action-print" type="primary">Print</Button>
              <Button className="sp-action-cancel" type="primary" onClick={() => setLines([])}>Cancel</Button>
              <Button className="sp-action-hold" type="primary">Hold</Button>
              <Button className="sp-action-primary" type="primary" onClick={async () => {
                if (!lines.length) return;
                setPayInput('');
                setPayMethod('cash');
                setPayOpen(true);
              }}>Pay</Button>
            </div>
          </Card>
        </Space>
      </Col>
      <Col span={10} style={{ height: '100%', overflow: 'hidden' }}>
        <Space direction="vertical" style={{ width: '100%', height: '100%', display: 'flex', minHeight: 0 }} size="middle">
          <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', overflow: 'hidden', gap: 10 }}>
            <div className="sp-panel" style={{minHeight: 0, maxHeight:'15vh' }}>
              <Space.Compact>
                <Input placeholder="Search product by name or sku" value={search} onChange={e => setSearch(e.target.value)} style={{ width: 320 }} />
                <Select allowClear placeholder="Category" style={{ width: 180 }} value={category}
                  onChange={(v) => setCategory(v)} options={categories.map(c => ({ value: c, label: c }))} />
              </Space.Compact>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, maxHeight:'79vh', overflow: 'hidden', gap: 10 }}>
              {/* Products: vertical-only scroll area (takes remaining space) */}
              <div className="sp-sell-grid sp-green-scroll" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0, maxHeight:'60vh', paddingRight: 2 }}>
                {(filtered ?? []).map(p => (
                  <Card
                    key={p.id}
                    hoverable
                    size="small"
                    bodyStyle={{ padding: 10 }}
                    style={{ borderRadius: 8 }}
                    onClick={() => addToCart(p)}
                  >
                    <div style={{ height: 70, background: '#fafafa', marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 6 }}>
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.name} style={{ maxHeight: '70px', maxWidth: '100%', objectFit: 'contain' }} />
                      ) : (
                        <span style={{ color: '#aaa', fontSize: 12 }}>No Image</span>
                      )}
                    </div>
                    <Typography.Text strong ellipsis style={{ fontSize: 13 }}>{p.name || p.sku}</Typography.Text>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, alignItems: 'center' }}>
                      <Tag style={{ fontSize: 12, padding: '0 6px' }} color={p.stock_qty > 0 ? 'green' : 'red'}>stock {p.stock_qty}</Tag>
                      <Typography.Text strong style={{ color: 'var(--sp-green-5)' }}>{p.price.toLocaleString()}</Typography.Text>
                    </div>
                  </Card>
                ))}
              </div>
              {/* Categories: horizontal-only scroll section under products */}
              <div className="sp-categories-bar sp-green-scroll" style={{ width: '100%', minWidth: 0, display: 'flex', gap: 10, overflowX: 'auto', overflowY: 'hidden', paddingTop: 0, paddingBottom: 4, flexWrap: 'nowrap', maxHeight:'20vh' }}>
                <Card
                  hoverable
                  size="small"
                  bodyStyle={{ padding: 8 }}
                  onClick={() => setCategory(undefined)}
                  style={{ width: 120, minWidth: 120, borderColor: !category ? 'var(--sp-green-4)' : undefined, borderRadius: 8 }}
                >
                  <div style={{ height: 48, background: '#f5f5f5', marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666', borderRadius: 6 }}>
                    All Categories
                  </div>
                </Card>
                {(categories ?? []).map((c, idx) => (
                  <Card
                    key={c}
                    hoverable
                    size="small"
                    bodyStyle={{ padding: 8 }}
                    onClick={() => setCategory(c)}
                    style={{ width: 120, minWidth: 120, borderColor: category === c ? 'var(--sp-green-4)' : undefined, borderRadius: 8 }}
                  >
                    <div style={{ height: 48, background: categoryColors[idx % categoryColors.length], marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 6 }}>
                      <span style={{ fontSize: 13, color: '#666' }}>{c}</span>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </Space>
      </Col>
    </Row>

    <Modal title="Payment" open={payOpen} onCancel={() => setPayOpen(false)} footer={null} width={720}>
      <Row gutter={16}>
        <Col span={6}>
          <Space direction="vertical" style={{ width: '100%' }}>
            <Button type={payMethod==='cash'?'primary':'default'} className="sp-action-hold" onClick={() => setPayMethod('cash')}>Cash</Button>
            <Button type={payMethod==='card'?'primary':'default'} className="sp-action-primary" onClick={() => setPayMethod('card')}>Card</Button>
          </Space>
        </Col>
        <Col span={18}>
          <Space direction="vertical" style={{ width: '100%' }}>
            <Input addonBefore="Price" value={total.toLocaleString()} readOnly />
            <Input addonBefore="Payment" value={payInput} readOnly />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {['1','2','3','4','5','6','7','8','9','BK','0','.','AC'].map(k => (
                <Button key={k} size="large" className={k==='AC'?'sp-action-cancel':k==='BK'?'sp-action-print':''} onClick={() => tap(k)}>{k}</Button>
              ))}
            </div>
          </Space>
        </Col>
      </Row>
      <div style={{ borderTop: '1px solid #eaeaea', marginTop: 16, paddingTop: 12, display: 'flex', gap: 12 }}>
        <Button style={{ flex: 1, background: 'var(--sp-blue)', color: '#fff' }}>Change {change.toLocaleString()}</Button>
                <Button style={{ flex: 1 }} className="sp-action-primary" type="primary" disabled={payMethod==='cash' && paid < total} onClick={async () => {
          try {
            const res = await window.api.createSale({
              customer_id: customerId,
              discount,
              payment: { method: payMethod, amount: paid || total },
              lines: lines.map(l => ({ product_id: l.product.id, qty: l.qty }))
            });
            message.success(`Payment confirmed. Total: ${res.total.toLocaleString()}`);
            // snapshot for receipt
            const snapshot = lines.map(l => ({ name: l.product.name, qty: l.qty, unit: l.product.price, total: l.product.price * l.qty * (1 + l.product.tax_rate) }));
            setReceipt({
              saleId: res.sale_id,
              items: snapshot,
              subtotal,
              tax,
              discount,
              total: res.total,
              paid: res.paid,
              change: Math.max(0, (res.paid ?? 0) - res.total),
              method: res.method || 'cash'
            });
            setLines([]);
            setPayOpen(false);
            setReceiptOpen(true);
          } catch (e: any) {
            message.error(e?.message || 'Payment failed');
          }
        }}>Confirm Payment</Button>
      </div>
    </Modal>
    <Modal title="Receipt Preview" open={receiptOpen} onCancel={() => setReceiptOpen(false)} footer={null} width={520}>
      <div ref={receiptRef} style={{ fontFamily: 'monospace', color: '#333' }}>
        <div style={{ textAlign: 'center', marginBottom: 8 }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>SalePoint</div>
          <div>{new Date().toLocaleString()}</div>
          <div>Sale: {receipt?.saleId?.slice(0,8)}</div>
        </div>
        <div style={{ borderTop: '1px dashed #ccc', margin: '8px 0' }} />
        <div>
          {(receipt?.items ?? []).map((it, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ maxWidth: 240 }}>
                <div>{it.name}</div>
                <div style={{ fontSize: 12, color: '#777' }}>{it.qty} x {it.unit.toLocaleString()}</div>
              </div>
              <div>{it.total.toLocaleString()}</div>
            </div>
          ))}
        </div>
        <div style={{ borderTop: '1px dashed #ccc', margin: '8px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div>Subtotal</div><div>{receipt?.subtotal.toLocaleString()}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div>Tax</div><div>{receipt?.tax.toLocaleString()}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div>Discount</div><div>{(receipt?.discount ?? 0).toLocaleString()}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
          <div>Total</div><div>{receipt?.total.toLocaleString()}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div>Paid ({receipt?.method})</div><div>{(receipt?.paid ?? 0).toLocaleString()}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <div>Change</div><div>{(receipt?.change ?? 0).toLocaleString()}</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <Button className="sp-action-print" type="primary" onClick={() => {
          const html = receiptRef.current?.innerHTML || '';
          const w = window.open('', 'PRINT', 'height=600,width=400');
          if (!w) return;
          const width = settings.receiptWidth === '80mm' ? '80mm' : '58mm';
          w.document.write('<html><head><title>Receipt</title>');
          w.document.write(`<style>
            @page { size: ${width}; margin: 0; }
            body{font-family:monospace;padding:10px;width:${width};}
            .logo{ max-width: ${width}; max-height: 60px; margin: 0 auto 6px auto; display:block }
            .center{ text-align:center }
            .dash{ border-top:1px dashed #999; margin:6px 0 }
            .row{ display:flex; justify-content:space-between }
          </style>`);
          w.document.write('</head><body>');
          // header
          if (settings.logoUrl) {
            w.document.write(`<img class="logo" src="${settings.logoUrl}">`);
          }
          w.document.write(`<div class="center"><div style="font-weight:700">${settings.shopName || 'SalePoint Store'}</div>`);
          if (settings.address) w.document.write(`<div>${settings.address}</div>`);
          if (settings.phone) w.document.write(`<div>${settings.phone}</div>`);
          w.document.write('</div><div class="dash"></div>');
          w.document.write(html);
          w.document.write('</body></html>');
          w.document.close();
          w.focus();
          w.print();
          w.close();
        }}>Print</Button>
        <Button className="sp-action-primary" type="primary" onClick={() => setReceiptOpen(false)}>Done</Button>
      </div>
    </Modal>
    </div>
  );
};

