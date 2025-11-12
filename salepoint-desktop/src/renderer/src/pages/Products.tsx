import React, { useEffect, useMemo, useState } from 'react';
import { Button, Modal, Form, Input, InputNumber, Table, Space, Tag, Image, Select, Pagination, message } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';

type Product = {
  id: string;
  sku: string;
  name: string;
  price: number;
  tax_rate: number;
  stock_qty: number;
  active: number;
  version: number;
  updated_at: string;
  origin_device: string;
};

export const Products: React.FC = () => {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => window.api?.listProducts?.() ?? Promise.reject(new Error('preload not attached'))
  });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [form] = Form.useForm();

  // Reset to first page when filters change
  useEffect(() => { setPage(1); }, [search, category]);

  const onCreate = async () => {
    if (!window.api?.upsertProduct) {
      console.error('preload bridge not available: window.api.upsertProduct undefined');
      return;
    }
    const values = await form.validateFields();
    await window.api.upsertProduct({
      id: editing?.id,
      sku: values.sku,
      name: values.name,
      price: values.price ?? 0,
      tax_rate: values.tax_rate ?? 0,
      stock_qty: values.stock_qty ?? 0,
      category: values.category ?? null,
      image_url: values.image_url ?? null,
      active: 1
    });
    setOpen(false);
    form.resetFields();
    setEditing(null);
    await qc.invalidateQueries({ queryKey: ['products'] });
  };

  const onDelete = async (id: string) => {
    if (!window.api?.deleteProduct) {
      console.error('preload bridge not available: window.api.deleteProduct undefined');
      return;
    }
    await window.api.deleteProduct(id);
    await qc.invalidateQueries({ queryKey: ['products'] });
  };

  const columns = useMemo(() => ([
    { title: '', width: 64, render: (_: any, r: Product) => r.image_url ? <Image src={r.image_url} width={48} height={32} style={{ objectFit: 'cover' }} /> : <div style={{ width: 48, height: 32, background: '#f5f5f5' }} /> },
    { title: 'SKU', dataIndex: 'sku', key: 'sku' },
    { title: 'Name', dataIndex: 'name', key: 'name' },
    { title: 'Category', dataIndex: 'category', key: 'category', render: (c: string) => c ? <Tag>{c}</Tag> : null },
    { title: 'Price', dataIndex: 'price', key: 'price' },
    { title: 'Stock', dataIndex: 'stock_qty', key: 'stock_qty' },
    {
      title: 'Actions', key: 'actions', render: (_: any, record: Product) => (
        <Space>
          <Button size="small" onClick={() => { setEditing(record); setOpen(true); form.setFieldsValue(record); }}>Edit</Button>
          <Button danger size="small" onClick={() => onDelete(record.id)}>Delete</Button>
        </Space>
      )
    }
  ]), []);

  const categories = useMemo(() => {
    const s = new Set<string>();
    (data ?? []).forEach((p: any) => { if ((p as any).category) s.add((p as any).category); });
    return Array.from(s);
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = (data as any[]) ?? [];
    if (category) list = list.filter(p => (p as any).category === category);
    if (!q) return list;
    return list.filter(p => ((p as any).name || '').toLowerCase().includes(q) || ((p as any).sku || '').toLowerCase().includes(q));
  }, [data, search, category]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return (filtered ?? []).slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Space>
          <Input placeholder="Search by name or SKU" value={search} onChange={e => setSearch(e.target.value)} style={{ width: 280 }} />
          <Select allowClear placeholder="Category" style={{ width: 180 }} value={category} onChange={setCategory} options={categories.map(c => ({ value: c, label: c }))} />
          <Button type="primary" onClick={() => { setEditing(null); form.resetFields(); setOpen(true); }}>Add Product</Button>
          <Button onClick={async () => { const res = await window.api.seedProducts(50); message.success(`Inserted ${res.inserted} products`); await qc.invalidateQueries({ queryKey: ['products'] }); }}>Seed 50</Button>
        </Space>
        <div style={{ flex: 1 }} />
        <Pagination
          size="small"
          current={page}
          pageSize={pageSize}
          total={filtered.length}
          showSizeChanger
          pageSizeOptions={[10, 20, 50, 100]}
          onChange={(p, ps) => { setPage(p); setPageSize(ps); }}
          showTotal={(total, range) => `${range[0]}-${range[1]} of ${total}`}
        />
      </div>
      <div className="sp-green-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        <Table
          rowKey="id"
          size="middle"
          loading={isLoading}
          dataSource={paged}
          columns={columns}
          pagination={false}
        />
      </div>

      <Modal title={editing ? 'Edit Product' : 'New Product'} open={open} onOk={onCreate} onCancel={() => { setOpen(false); setEditing(null); }} okText={editing ? 'Save' : 'Create'}>
        <Form layout="vertical" form={form}>
          <Form.Item name="sku" label="SKU" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="category" label="Category">
            <Input />
          </Form.Item>
          <Form.Item name="image_url" label="Image URL">
            <Input placeholder="https://..." />
          </Form.Item>
          <Form.Item name="price" label="Price">
            <InputNumber style={{ width: '100%' }} min={0} />
          </Form.Item>
          <Form.Item name="tax_rate" label="Tax Rate">
            <InputNumber style={{ width: '100%' }} min={0} max={1} step={0.01} />
          </Form.Item>
          <Form.Item name="stock_qty" label="Stock Qty">
            <InputNumber style={{ width: '100%' }} min={0} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
