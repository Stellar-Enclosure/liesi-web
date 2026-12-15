import { ReloadOutlined, SyncOutlined } from '@ant-design/icons'
import { useT } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import {
  formatUtcTimestamp,
  liesiAdminApi,
  type AdminReferralRelation,
  type AdminRewardLog,
} from '../api/liesiAdminApi'
import { useLiesiLocale } from '../i18n/locale'

export function ReferralsPage() {
  const { locale } = useLiesiLocale()
  const t = useT('liesi.referrals')
  const tc = useT('common')
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<string>('relations')

  const relationsQuery = useQuery({
    queryKey: ['liesi', 'referrals', locale],
    queryFn: ({ signal }) => liesiAdminApi.listReferrals(locale, signal),
  })

  const rewardLogsQuery = useQuery({
    queryKey: ['liesi', 'reward-logs', locale],
    queryFn: ({ signal }) => liesiAdminApi.listRewardLogs(locale, signal),
  })

  const retryMutation = useMutation({
    mutationFn: (id: number) => liesiAdminApi.retryRewardLog(id, locale),
    onSuccess: async () => {
      message.success(t('retrySuccess'))
      await queryClient.invalidateQueries({ queryKey: ['liesi'] })
    },
    onError: (err: unknown) => {
      message.error(err instanceof Error ? err.message : tc('loadFailed'))
    },
  })

  const relationColumns: ColumnsType<AdminReferralRelation> = [
    {
      title: t('colInviteCode'),
      dataIndex: 'inviteCode',
      key: 'inviteCode',
      render: (code: string) => (
        <Typography.Text strong code>
          {code}
        </Typography.Text>
      ),
    },
    {
      title: t('colInviter'),
      dataIndex: 'inviterCustomerId',
      key: 'inviterCustomerId',
      render: (cid: number) => `#${cid}`,
    },
    {
      title: t('colInvitee'),
      dataIndex: 'inviteeCustomerId',
      key: 'inviteeCustomerId',
      render: (cid: number) => `#${cid}`,
    },
    {
      title: t('colDevice'),
      dataIndex: 'inviteeDeviceId',
      key: 'inviteeDeviceId',
      render: (did: string) => (did ? <Typography.Text code>{did}</Typography.Text> : '—'),
    },
    {
      title: t('colRelStatus'),
      dataIndex: 'status',
      key: 'status',
      render: (status: string) =>
        status === 'QUALIFIED' ? (
          <Tag color="success">{t('statusQualified')}</Tag>
        ) : (
          <Tag color="processing">{t('statusBound')}</Tag>
        ),
    },
    {
      title: t('colBoundAt'),
      dataIndex: 'boundAt',
      key: 'boundAt',
      render: (iso: string) => formatUtcTimestamp(iso),
    },
    {
      title: t('colQualifiedAt'),
      dataIndex: 'qualifiedAt',
      key: 'qualifiedAt',
      render: (iso: string | null) => formatUtcTimestamp(iso),
    },
  ]

  const rewardLogColumns: ColumnsType<AdminRewardLog> = [
    {
      title: t('colLogId'),
      dataIndex: 'id',
      key: 'id',
      width: 90,
      render: (id: number) => `#${id}`,
    },
    {
      title: t('colCustomerId'),
      dataIndex: 'customerId',
      key: 'customerId',
      width: 110,
      render: (cid: number) => `#${cid}`,
    },
    {
      title: t('colSourceType'),
      dataIndex: 'sourceType',
      key: 'sourceType',
      render: (st: string) => <Tag color="blue">{st}</Tag>,
    },
    {
      title: t('colSourceRef'),
      dataIndex: 'sourceRef',
      key: 'sourceRef',
      render: (ref: string) => <Typography.Text code>{ref}</Typography.Text>,
    },
    {
      title: t('colRewardContent'),
      key: 'rewardContent',
      render: (_, record) => (
        <Space wrap size={4}>
          {record.rewardDays > 0 && record.rewardPlanCode && (
            <Tag color="geekblue">
              {record.rewardPlanCode} · +{record.rewardDays} {tc('daysUnit')}
            </Tag>
          )}
          {record.rewardAiCredits > 0 && (
            <Tag color="gold">
              +{record.rewardAiCredits} {tc('creditsUnit')}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: t('colFulfillment'),
      dataIndex: 'fulfillmentStatus',
      key: 'fulfillmentStatus',
      render: (st: string) =>
        st === 'FULFILLED' ? (
          <Tag color="success">{t('statusFulfilled')}</Tag>
        ) : (
          <Tag color="warning">{t('statusPendingRetry')}</Tag>
        ),
    },
    {
      title: t('colDetail'),
      dataIndex: 'detailMessage',
      key: 'detailMessage',
      ellipsis: true,
    },
    {
      title: t('colCreatedAt'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (iso: string) => formatUtcTimestamp(iso),
    },
    {
      title: t('colAction'),
      key: 'action',
      render: (_, record) =>
        record.fulfillmentStatus === 'PENDING_RETRY' ? (
          <Button
            size="small"
            type="primary"
            icon={<SyncOutlined />}
            loading={retryMutation.isPending}
            data-testid={`retry-reward-${record.id}`}
            onClick={() => retryMutation.mutate(record.id)}
          >
            {t('retryBtn')}
          </Button>
        ) : null,
    },
  ]

  return (
    <div data-testid="liesi-referrals-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card size="small">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Typography.Title level={4} style={{ margin: 0 }}>
              {t('pageTitle')}
            </Typography.Title>
            <Typography.Text type="secondary">{t('pageSubtitle')}</Typography.Text>
          </div>
          <Button
            icon={<ReloadOutlined />}
            loading={relationsQuery.isFetching || rewardLogsQuery.isFetching}
            onClick={() => {
              void relationsQuery.refetch()
              void rewardLogsQuery.refetch()
            }}
          >
            {tc('refresh')}
          </Button>
        </div>
      </Card>

      {(relationsQuery.isError || rewardLogsQuery.isError) && (
        <Alert
          type="error"
          showIcon
          message={tc('loadFailed')}
          action={
            <Button
              size="small"
              onClick={() => {
                void relationsQuery.refetch()
                void rewardLogsQuery.refetch()
              }}
            >
              {tc('refresh')}
            </Button>
          }
        />
      )}

      <Card size="small">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'relations',
              label: t('tabRelations'),
              children: (
                <Table<AdminReferralRelation>
                  rowKey="id"
                  loading={relationsQuery.isLoading}
                  dataSource={[...(relationsQuery.data ?? [])]}
                  columns={relationColumns}
                  pagination={{ pageSize: 10 }}
                />
              ),
            },
            {
              key: 'rewardLogs',
              label: t('tabRewardLogs'),
              children: (
                <Table<AdminRewardLog>
                  rowKey="id"
                  loading={rewardLogsQuery.isLoading}
                  dataSource={[...(rewardLogsQuery.data ?? [])]}
                  columns={rewardLogColumns}
                  pagination={{ pageSize: 10 }}
                />
              ),
            },
          ]}
        />
      </Card>
    </div>
  )
}
