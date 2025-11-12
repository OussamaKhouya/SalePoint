import React, { useEffect, useState } from 'react';
import { Card, Descriptions, Button, Space, Form, Input, Select, Tag, message } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useSettings } from '../state/Settings';

export const Settings: React.FC = () => {
  const [syncBase, setSyncBaseLocal] = useState<string>('http://localhost:8080/api/sync');
  const { settings, save } = useSettings();
  const [form] = Form.useForm();
  const [syncRunning, setSyncRunning] = useState(false);

  const { data: syncStatus, refetch: refetchSync, isFetching: syncIsFetching } = useQuery({
    queryKey: ['sync-status'],
    queryFn: () => window.api.getSyncStatus()
  });

  useEffect(() => { form.setFieldsValue(settings); }, [settings, form]);
  useEffect(() => {
    (async () => {
      try {
        const url = await window.api.getSyncBase();
        setSyncBaseLocal(url);
      } catch {}
    })();
  }, []);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div className="sp-green-scroll" style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card className="sp-panel" title="App Settings">
        <Form form={form} layout="vertical" onFinish={(v) => save(v)}>
          <Form.Item label="Shop Name" name="shopName" rules={[{ required: true }]}>
            <Input placeholder="My Store" />
          </Form.Item>
          <Form.Item label="Address" name="address">
            <Input placeholder="Street, City" />
          </Form.Item>
          <Form.Item label="Phone" name="phone">
            <Input placeholder="+000 000 000" />
          </Form.Item>
          <Form.Item label="Logo URL" name="logoUrl">
            <Input placeholder="https://..." />
          </Form.Item>
          <Form.Item label="Receipt Width" name="receiptWidth">
            <Select options={[{ value: '58mm', label: '58mm' }, { value: '80mm', label: '80mm' }]} />
          </Form.Item>
          <Space>
            <Button type="primary" htmlType="submit">Save</Button>
            <Button onClick={() => form.resetFields()}>Reset</Button>
            <Button onClick={() => location.reload()}>Reload App</Button>
          </Space>
        </Form>
      </Card>

      <Card className="sp-panel">
        <Descriptions
          bordered
          column={1}
          title={
            <Space>
              <span>Sync Status</span>
              <Button size="small" type="primary" onClick={async () => {
                try {
                  setSyncRunning(true);
                  await window.api.runSyncNow();
                  await refetchSync();
                  message.success('Sync triggered');
                } catch (e: any) {
                  message.error(e?.message || 'Failed to run sync');
                } finally {
                  setSyncRunning(false);
                }
              }} loading={syncRunning || syncIsFetching}>
                Sync Now
              </Button>
            </Space>
          }
        >
          <Descriptions.Item label="Sync URL">
            <Space.Compact style={{ width: '100%' }}>
              <Input value={syncBase} onChange={(e) => setSyncBaseLocal(e.target.value)} placeholder="http://server:8080/api/sync" />
              <Button type="primary" onClick={async () => {
                try {
                  await window.api.setSyncBase(syncBase);
                  message.success('Sync URL saved');
                } catch (e: any) {
                  message.error(e?.message || 'Failed to save');
                }
              }}>Save URL</Button>
            </Space.Compact>
          </Descriptions.Item>
          <Descriptions.Item label="Device ID">{syncStatus?.device_id ?? '-'}</Descriptions.Item>
          <Descriptions.Item label="Last Server Checkpoint">{syncStatus?.last_server_checkpoint ?? '-'}</Descriptions.Item>
          <Descriptions.Item label="Last Push">{syncStatus?.last_push_at ?? '-'}</Descriptions.Item>
          <Descriptions.Item label="Last Pull">{syncStatus?.last_pull_at ?? '-'}</Descriptions.Item>
          <Descriptions.Item label="Outbox Queue">
            <Tag color={syncStatus?.outbox_count ? 'orange' : 'green'}>
              {syncStatus?.outbox_count ?? 0}
            </Tag>
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </Space>
      </div>
    </div>
  );
};
