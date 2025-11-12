import React, { useState } from 'react';
import { Descriptions, Tag, Button, Space, message } from 'antd';
import { useQuery } from '@tanstack/react-query';

export const SyncStatus: React.FC = () => {
  const { data, refetch, isFetching } = useQuery({
    queryKey: ['sync-status'],
    queryFn: () => window.api.getSyncStatus()
  });
  const [running, setRunning] = useState(false);

  const onSyncNow = async () => {
    try {
      setRunning(true);
      await window.api.runSyncNow();
      await refetch();
      message.success('Sync triggered');
    } catch (e: any) {
      message.error(e?.message || 'Failed to run sync');
    } finally {
      setRunning(false);
    }
  };

  return (
    <Descriptions
      bordered
      column={1}
      title={
        <Space>
          <span>Sync Status</span>
          <Button size="small" type="primary" onClick={onSyncNow} loading={running || isFetching}>
            Sync Now
          </Button>
        </Space>
      }
    >
      <Descriptions.Item label="Last Server Checkpoint">{data?.last_server_checkpoint ?? '-'}</Descriptions.Item>
      <Descriptions.Item label="Last Push">{data?.last_push_at ?? '-'}</Descriptions.Item>
      <Descriptions.Item label="Last Pull">{data?.last_pull_at ?? '-'}</Descriptions.Item>
      <Descriptions.Item label="Outbox Queue">
        <Tag color={data?.outbox_count ? 'orange' : 'green'}>
          {data?.outbox_count ?? 0}
        </Tag>
      </Descriptions.Item>
    </Descriptions>
  );
};
