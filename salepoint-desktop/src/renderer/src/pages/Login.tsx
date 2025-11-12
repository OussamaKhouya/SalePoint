import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Form, Input, Space, Typography, message, Select } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../state/Session';

export const Login: React.FC = () => {
  const nav = useNavigate();
  const { login } = useSession();
  const [cashiers, setCashiers] = useState<Array<{ id: string; name: string }>>([]);
  const [cashierId, setCashierId] = useState<string | undefined>(undefined);
  const [pin, setPin] = useState('');

  const append = (d: string) => setPin(p => (p + d).slice(0, 6));
  const back = () => setPin(p => p.slice(0, -1));
  const clear = () => setPin('');

  useEffect(() => {
    (async () => {
      const list = await window.api.listCashiers();
      setCashiers(list);
      if (!list.length) nav('/setup-cashier', { replace: true });
    })();
  }, [nav]);

  const onSubmit = async () => {
    if (!cashierId) { message.warning('Select a cashier'); return; }
    if (pin.length < 4) { message.warning('Enter at least 4-digit PIN'); return; }
    const res = await window.api.verifyCashier({ cashier_id: cashierId, pin });
    if (!res.ok) { message.error('Invalid PIN'); return; }
    login(res.name || '');
    nav('/sell', { replace: true });
  };

  const keypad = useMemo(() => ['1','2','3','4','5','6','7','8','9','0'], []);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', marginTop: 40 }}>
      <Card className="sp-panel" style={{ width: 520 }}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>Cashier Login</Typography.Title>
        <Form layout="vertical" onFinish={onSubmit}>
          <Form.Item label="Cashier" required>
            <Select placeholder="Select cashier" options={cashiers.map(c => ({ value: c.id, label: c.name }))} value={cashierId} onChange={setCashierId} />
          </Form.Item>
          <Form.Item label="PIN (tap digits)">
            <Input.Password value={'•'.repeat(pin.length)} readOnly />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {keypad.slice(0,9).map(k => <Button key={k} size="large" onClick={() => append(k)}>{k}</Button>)}
            <Button onClick={clear}>Clear</Button>
            <Button size="large" onClick={() => append('0')}>0</Button>
            <Button onClick={back}>Back</Button>
          </div>
          <Space style={{ marginTop: 16 }}>
            <Button type="primary" className="sp-action-primary" onClick={onSubmit}>Enter</Button>
          </Space>
        </Form>
      </Card>
    </div>
  );
};
