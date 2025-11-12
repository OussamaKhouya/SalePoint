import React, { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Card, Row, Col, Statistic, DatePicker, Select, Table, Space, Button, Modal, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';

const { RangePicker } = DatePicker;

type SaleRow = { id: string; date: string; total: number; paid: number; change: number; method: string };

export const Orders: React.FC = () => {
  // Default date range: last 7 days (from start of day 7 days ago to now)
  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() - 7);
  start.setHours(0, 0, 0, 0);
  const [range, setRange] = useState<[string | null, string | null]>([
    start.toISOString(),
    now.toISOString()
  ]);
  const from = range[0] ?? start.toISOString();
  const to = range[1] ?? now.toISOString();

  const { data: summary } = useQuery({
    queryKey: ['orders-summary', from, to],
    queryFn: () => window.api.getSalesSummary({ from, to })
  });

  const { data: sales, isLoading } = useQuery({
    queryKey: ['orders-sales', from, to],
    queryFn: () => window.api.listSales({ from, to })
  });

  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);

  const onView = async (id: string) => {
    const d = await window.api.getSaleDetail(id);
    setDetail(d);
    setOpen(true);
  };

  const salesColumns = [
    { title: 'Invoice', dataIndex: 'id', render: (v: string) => v.slice(0, 8) },
    { title: 'Date', dataIndex: 'date', render: (v: string) => new Date(v).toLocaleString() },
    { title: 'Total', dataIndex: 'total', align: 'right' as const, render: (n: number) => n.toLocaleString() },
    { title: 'Paid', dataIndex: 'paid', align: 'right' as const, render: (n: number) => n.toLocaleString() },
    { title: 'Change', dataIndex: 'change', align: 'right' as const, render: (n: number) => n.toLocaleString() },
    { title: 'Method', dataIndex: 'method' },
    { title: 'View', render: (_: any, r: SaleRow) => <Button size="small" onClick={() => onView(r.id)}>View</Button> }
  ];

  const productColumns = [
    { title: 'Name', dataIndex: 'name' },
    { title: 'Sold', dataIndex: 'sold', align: 'right' as const },
    { title: 'Available', dataIndex: 'available', align: 'right' as const },
    { title: 'Sales', dataIndex: 'sales', align: 'right' as const, render: (n: number) => (n || 0).toLocaleString() },
  ];

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Space style={{ marginBottom: 12 }}>
        <Card style={{ minWidth: 220, background: 'var(--sp-green-4)', color: '#fff' }}>
          <Statistic title={<span style={{ color: '#fff' }}>Sales</span>} value={(summary?.salesAmount ?? 0)} precision={0} valueStyle={{ color: '#fff' }} formatter={(v) => Number(v).toLocaleString()} />
        </Card>
        <Card style={{ minWidth: 220, borderColor: '#f0ad4e' }}>
          <Statistic title="Transactions" value={summary?.salesCount ?? 0} />
        </Card>
        <Card style={{ minWidth: 220, borderColor: '#51c3e0' }}>
          <Statistic title="Items Sold" value={summary?.itemsSold ?? 0} />
        </Card>
        <Card style={{ minWidth: 220 }}>
          <Statistic title="Products" value={summary?.productsCount ?? 0} />
        </Card>
      </Space>

      <Card className="sp-panel" style={{ marginBottom: 12 }}>
        <Space wrap>
          <div style={{ fontWeight: 600 }}>Transactions</div>
          <Select disabled defaultValue="All" style={{ width: 140 }} options={[{ value: 'all', label: 'All' }]} />
          <Select placeholder="Cashier" style={{ width: 180 }} allowClear options={[]} />
          <Select placeholder="Status" defaultValue="paid" style={{ width: 160 }} options={[{ value: 'paid', label: 'Paid' }]} />
          <RangePicker
            value={[dayjs(from), dayjs(to)]}
            allowClear={false}
            format="YYYY-MM-DD"
            onChange={(vals) => {
              const a = vals?.[0]?.toDate?.();
              const b = vals?.[1]?.toDate?.();
              setRange([a ? a.toISOString() : null, b ? b.toISOString() : null]);
            }}
          />
        </Space>
      </Card>

      <Row gutter={16} style={{ flex: 1, minHeight: 0 }}>
        <Col span={10} style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Card className="sp-panel" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }} title="Products">
            <div className="sp-green-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
              <Table
                size="small"
                rowKey={(r) => r.id}
                dataSource={summary?.productStats ?? []}
                columns={productColumns}
                pagination={false}
              />
            </div>
          </Card>
        </Col>
        <Col span={14} style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Card className="sp-panel" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }} title="Sales">
            <div className="sp-green-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
              <Table<SaleRow>
                size="small"
                rowKey={(r) => r.id}
                dataSource={sales ?? []}
                columns={salesColumns}
                loading={isLoading}
                pagination={{ pageSize: 10 }}
              />
            </div>
          </Card>
        </Col>
      </Row>

      <Modal title="Sale Details" open={open} onCancel={() => setOpen(false)} footer={null} width={720}>
        <div>
          <div style={{ marginBottom: 8 }}>
            <Typography.Text strong>Sale:</Typography.Text> {detail?.sale?.id?.slice(0,8)}
            <span style={{ marginLeft: 12 }} />
            <Typography.Text strong>Total:</Typography.Text> {(detail?.sale?.total ?? 0).toLocaleString()}
            <span style={{ marginLeft: 12 }} />
            <Typography.Text strong>Paid:</Typography.Text> {(detail?.sale?.paid ?? 0).toLocaleString()}
          </div>
          <Table
            size="small"
            rowKey={(r) => r.id}
            dataSource={detail?.lines ?? []}
            columns={[
              { title: 'Product', dataIndex: 'name' },
              { title: 'Qty', dataIndex: 'qty', align: 'right' as const },
              { title: 'Unit', dataIndex: 'unit_price', align: 'right' as const, render: (n: number) => n.toLocaleString() },
              { title: 'Total', dataIndex: 'line_total', align: 'right' as const, render: (n: number) => n.toLocaleString() },
            ]}
            pagination={false}
          />
        </div>
      </Modal>
    </div>
  );
};
