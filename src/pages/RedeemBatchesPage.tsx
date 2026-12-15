import { CopyOutlined, EyeOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { useT } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Radio,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import {
  formatUtcTimestamp,
  liesiAdminApi,
  type AdminRedeemBatch,
  type AdminRedeemCode,
  type CreateRedeemBatchPayload,
} from '../api/liesiAdminApi'
import { useAuth } from '../auth/AuthContext'
import { useLiesiLocale } from '../i18n/locale'

interface RedeemBatchFormValues {
  appCode: string
  batchCode: string
  titleZh: string
  titleEn: string
  codeMode: 'SINGLE_USE' | 'PUBLIC_PROMO'
  rewardPlanCode: string
  rewardDays: number
  rewardAiCredits: number
  count: number
  promoCode: string
  maxUses: number
}

export function RedeemBatchesPage() {
  const { locale, isEn } = useLiesiLocale()
  const { canWriteRedeem } = useAuth()
  const t = useT('liesi.redeem')
  const tc = useT('common')
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [modalOpen, setModalOpen] = useState(false)
  const [drawerBatch, setDrawerBatch] = useState<AdminRedeemBatch | null>(null)
  const [form] = Form.useForm<RedeemBatchFormValues>()
  const selectedMode = Form.useWatch('codeMode', form) ?? 'SINGLE_USE'

  const batchesQuery = useQuery({
    queryKey: ['liesi', 'redeem-batches', locale],
    queryFn: ({ signal }) => liesiAdminApi.listRedeemBatches(locale, signal),
  })

  const codesQuery = useQuery({
    queryKey: ['liesi', 'redeem-batch-codes', drawerBatch?.id, locale],
    enabled: drawerBatch !== null,
    queryFn: ({ signal }) =>
      liesiAdminApi.listRedeemBatchCodes(drawerBatch!.id, locale, signal),
  })

  const createMutation = useMutation({
    mutationFn: (values: RedeemBatchFormValues) => {
      const payload: CreateRedeemBatchPayload = {
        appCode: values.appCode || 'smart-reader',
        batchCode: values.batchCode.trim().toUpperCase(),
        titleZh: values.titleZh.trim(),
        titleEn: values.titleEn.trim(),
        codeMode: values.codeMode,
        rewardPlanCode: values.rewardPlanCode || '',
        rewardDays: values.rewardDays ?? 0,
        rewardAiCredits: values.rewardAiCredits ?? 0,
        ...(values.codeMode === 'SINGLE_USE'
          ? { count: values.count ?? 10 }
          : {
              promoCode: values.promoCode.trim().toUpperCase(),
              maxUses: values.maxUses ?? 1000,
            }),
      }
      return liesiAdminApi.createRedeemBatch(payload, locale)
    },
    onSuccess: async () => {
      message.success(tc('actionSucceeded'))
      setModalOpen(false)
      form.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['liesi'] })
    },
    onError: (err: unknown) => {
      message.error(err instanceof Error ? err.message : tc('loadFailed'))
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      liesiAdminApi.updateRedeemBatchStatus(id, status, locale),
    onSuccess: async () => {
      message.success(tc('actionSucceeded'))
      await queryClient.invalidateQueries({ queryKey: ['liesi'] })
    },
    onError: (err: unknown) => {
      message.error(err instanceof Error ? err.message : tc('loadFailed'))
    },
  })

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard?.writeText(text)
      message.success(tc('copied'))
    } catch {
      message.info(text)
    }
  }

  const openGenerateModal = () => {
    form.setFieldsValue({
      appCode: 'smart-reader',
      batchCode: '',
      titleZh: '',
      titleEn: '',
      codeMode: 'SINGLE_USE',
      rewardPlanCode: 'PRO_MONTHLY',
      rewardDays: 14,
      rewardAiCredits: 300,
      count: 20,
      promoCode: '',
      maxUses: 1000,
    })
    setModalOpen(true)
  }

  const batchColumns: ColumnsType<AdminRedeemBatch> = [
    {
      title: t('colBatchCode'),
      dataIndex: 'batchCode',
      key: 'batchCode',
      render: (code: string, record) => (
        <Space orientation="vertical" size={2}>
          <Typography.Text strong code>
            {code}
          </Typography.Text>
          <Tag>{record.appCode}</Tag>
        </Space>
      ),
    },
    {
      title: t('colTitle'),
      key: 'title',
      render: (_, record) => (
        <Typography.Text strong>{isEn ? record.titleEn : record.titleZh}</Typography.Text>
      ),
    },
    {
      title: t('colMode'),
      dataIndex: 'codeMode',
      key: 'codeMode',
      render: (mode: string) =>
        mode === 'PUBLIC_PROMO' ? (
          <Tag color="purple">{t('modePublicPromo')}</Tag>
        ) : (
          <Tag color="blue">{t('modeSingleUse')}</Tag>
        ),
    },
    {
      title: t('colReward'),
      key: 'reward',
      render: (_, record) => (
        <Space orientation="vertical" size={4}>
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
      title: t('colUsage'),
      key: 'usage',
      width: 200,
      render: (_, record) => {
        const capacity = Math.max(1, record.totalCodes * record.maxUsesPerCode)
        const pct = Math.min(100, Math.round((record.redeemedCount / capacity) * 100))
        return (
          <Space orientation="vertical" size={0} style={{ width: '100%' }}>
            <Typography.Text style={{ fontSize: 12 }}>
              {record.redeemedCount.toLocaleString()} / {capacity.toLocaleString()}
            </Typography.Text>
            <Progress percent={pct} size="small" />
          </Space>
        )
      },
    },
    {
      title: t('colStatus'),
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'ACTIVE' ? 'success' : 'default'}>
          {status === 'ACTIVE' ? tc('statusActive') : tc('statusPaused')}
        </Tag>
      ),
    },
    {
      title: t('colCreatedAt'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (iso: string) => formatUtcTimestamp(iso),
    },
    {
      title: t('colActions'),
      key: 'actions',
      render: (_, record) => {
        const isActive = record.status === 'ACTIVE'
        return (
          <Space>
            <Button
              size="small"
              icon={<EyeOutlined />}
              data-testid={`view-codes-${record.batchCode}`}
              onClick={() => setDrawerBatch(record)}
            >
              {t('viewCodesBtn')}
            </Button>
            <Button
              size="small"
              disabled={!canWriteRedeem}
              data-testid={`toggle-batch-${record.batchCode}`}
              onClick={() =>
                statusMutation.mutate({
                  id: record.id,
                  status: isActive ? 'PAUSED' : 'ACTIVE',
                })
              }
            >
              {isActive ? t('pauseBtn') : t('enableBtn')}
            </Button>
          </Space>
        )
      },
    },
  ]

  const codeColumns: ColumnsType<AdminRedeemCode> = [
    {
      title: t('colCodeValue'),
      dataIndex: 'code',
      key: 'code',
      render: (code: string) => (
        <Typography.Text strong code>
          {code}
        </Typography.Text>
      ),
    },
    {
      title: t('colCodeUsage'),
      key: 'usage',
      render: (_, record) => `${record.usedCount} / ${record.maxUses}`,
    },
    {
      title: t('colCodeStatus'),
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'ACTIVE' ? 'success' : 'warning'}>
          {status === 'ACTIVE' ? tc('statusActive') : tc('statusExhausted')}
        </Tag>
      ),
    },
    {
      title: tc('copy'),
      key: 'copy',
      render: (_, record) => (
        <Button
          size="small"
          icon={<CopyOutlined />}
          data-testid={`copy-code-${record.code}`}
          onClick={() => void copyToClipboard(record.code)}
        >
          {tc('copy')}
        </Button>
      ),
    },
  ]

  return (
    <div data-testid="liesi-redeem-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card size="small">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Typography.Title level={4} style={{ margin: 0 }}>
              {t('pageTitle')}
            </Typography.Title>
            <Typography.Text type="secondary">{t('pageSubtitle')}</Typography.Text>
          </div>
          <Space>
            <Button
              icon={<ReloadOutlined />}
              loading={batchesQuery.isFetching}
              onClick={() => void batchesQuery.refetch()}
            >
              {tc('refresh')}
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canWriteRedeem}
              data-testid="generate-batch-btn"
              onClick={openGenerateModal}
            >
              {t('generateBtn')}
            </Button>
          </Space>
        </div>
      </Card>

      {batchesQuery.isError && (
        <Alert
          type="error"
          showIcon
          message={tc('loadFailed')}
          description={batchesQuery.error instanceof Error ? batchesQuery.error.message : undefined}
          action={
            <Button size="small" onClick={() => void batchesQuery.refetch()}>
              {tc('refresh')}
            </Button>
          }
        />
      )}

      <Card size="small">
        <Table<AdminRedeemBatch>
          rowKey="id"
          loading={batchesQuery.isLoading}
          dataSource={[...(batchesQuery.data ?? [])]}
          columns={batchColumns}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      <Modal
        title={t('modalTitle')}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        okText={tc('save')}
        cancelText={tc('cancel')}
        confirmLoading={createMutation.isPending}
        destroyOnHidden
        width={620}
      >
        <Form<RedeemBatchFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => createMutation.mutate(values)}
        >
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item name="appCode" label="App Code" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Input placeholder="smart-reader" />
            </Form.Item>
            <Form.Item
              name="batchCode"
              label={t('fieldBatchCode')}
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="BATCH_SR_CONF_2026" />
            </Form.Item>
          </Space>

          <Form.Item name="titleZh" label={t('fieldTitleZh')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="titleEn" label={t('fieldTitleEn')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>

          <Form.Item name="codeMode" label={t('fieldCodeMode')} rules={[{ required: true }]}>
            <Radio.Group>
              <Radio.Button value="SINGLE_USE">{t('modeSingleUse')}</Radio.Button>
              <Radio.Button value="PUBLIC_PROMO">{t('modePublicPromo')}</Radio.Button>
            </Radio.Group>
          </Form.Item>

          {selectedMode === 'SINGLE_USE' ? (
            <Form.Item name="count" label={t('fieldCount')} rules={[{ required: true }]}>
              <InputNumber min={1} max={500} style={{ width: '100%' }} />
            </Form.Item>
          ) : (
            <Space style={{ display: 'flex' }} align="start">
              <Form.Item
                name="promoCode"
                label={t('fieldPromoCode')}
                rules={[{ required: true }]}
                style={{ flex: 1 }}
              >
                <Input placeholder="SMARTREADER2026" />
              </Form.Item>
              <Form.Item
                name="maxUses"
                label={t('fieldMaxUses')}
                rules={[{ required: true }]}
                style={{ flex: 1 }}
              >
                <InputNumber min={1} max={1000000} style={{ width: '100%' }} />
              </Form.Item>
            </Space>
          )}

          <Space style={{ display: 'flex' }} align="start">
            <Form.Item name="rewardPlanCode" label={t('fieldRewardPlan')} style={{ flex: 1 }}>
              <Select
                options={[
                  { value: '', label: 'None' },
                  { value: 'PRO_MONTHLY', label: 'PRO_MONTHLY' },
                  { value: 'PRO_YEARLY', label: 'PRO_YEARLY' },
                  { value: 'SCHOLAR', label: 'SCHOLAR (.edu)' },
                ]}
              />
            </Form.Item>
            <Form.Item name="rewardDays" label={t('fieldRewardDays')} style={{ flex: 1 }}>
              <InputNumber min={0} max={3650} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="rewardAiCredits" label={t('fieldRewardCredits')} style={{ flex: 1 }}>
              <InputNumber min={0} max={1000000} style={{ width: '100%' }} />
            </Form.Item>
          </Space>
        </Form>
      </Modal>

      <Drawer
        title={
          drawerBatch
            ? `${t('drawerTitle')} · ${drawerBatch.batchCode}`
            : t('drawerTitle')
        }
        open={drawerBatch !== null}
        onClose={() => setDrawerBatch(null)}
        size="large"
        extra={
          <Button
            icon={<CopyOutlined />}
            disabled={!codesQuery.data || codesQuery.data.length === 0}
            onClick={() => {
              const allActive = (codesQuery.data ?? [])
                .filter((c) => c.status === 'ACTIVE')
                .map((c) => c.code)
                .join('\n')
              void copyToClipboard(allActive)
            }}
          >
            {t('copyAllBtn')}
          </Button>
        }
      >
        <Table<AdminRedeemCode>
          rowKey="id"
          size="small"
          loading={codesQuery.isLoading}
          dataSource={[...(codesQuery.data ?? [])]}
          columns={codeColumns}
          pagination={{ pageSize: 20 }}
        />
      </Drawer>
    </div>
  )
}
