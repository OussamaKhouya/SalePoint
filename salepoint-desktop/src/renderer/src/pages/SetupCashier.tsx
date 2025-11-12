import React, { useState } from 'react';
import { Card, Form, Input, Button, Space, Typography, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../state/Session';

export const SetupCashier: React.FC = () => {
  const nav = useNavigate();
  const { login } = useSession();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');

  const onCreate = async () => {
    const n = name.trim();
    if (!n) { message.warning('Name is required'); return; }
    if (pin.length < 4) { message.warning('PIN must be at least 4 digits'); return; }
    if (pin !== confirm) { message.warning('PINs do not match'); return; }
    try {
      await window.api.createCashier({ name: n, pin });
      login(n);
      nav('/sell', { replace: true });
    } catch (e: any) {
      message.error(e?.message || 'Failed to create cashier');
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', marginTop: 40 }}>
      <Card className="sp-panel" style={{ width: 520 }}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>Create First Cashier</Typography.Title>
        <Form layout="vertical" onFinish={onCreate}>
          <Form.Item label="Name" required>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Cashier name" />
          </Form.Item>
          <Form.Item label="PIN" required>
            <Input.Password value={pin} onChange={e => setPin(e.target.value)} placeholder="4+ digits" />
          </Form.Item>
          <Form.Item label="Confirm PIN" required>
            <Input.Password value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Repeat PIN" />
          </Form.Item>
          <Space>
            <Button type="primary" className="sp-action-primary" onClick={onCreate}>Create & Continue</Button>
          </Space>
        </Form>
      </Card>
    </div>
  );
};

