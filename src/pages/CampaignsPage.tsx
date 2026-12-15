import { EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { useT } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useState } from 'react'
import {
  liesiAdminApi,
  type AdminCampaign,
  type SaveCampaignPayload,
} from '../api/liesiAdminApi'
import { useAuth } from '../auth/AuthContext'
import { useLiesiLocale } from '../i18n/locale'

interface CampaignFormValues {
  appCode: string
  campaignCode: string
  nameZh: string
  nameEn: string
  campaignType: string
  eduRequired: boolean
  rewardPlanCode: string
  rewardDays: number
  rewardAiCredits: number
  maxClaims: number
  descriptionZh: string
  descriptionEn: string
}

export function CampaignsPage() {
  const { locale, isEn } = useLiesiLocale()
  const { canWriteCampaigns } = useAuth()
  const t = useT('liesi.campaigns')
  const tc = useT('common')
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminCampaign | null>(null)
  const [form] = Form.useForm<CampaignFormValues>()

  const campaignsQuery = useQuery({
    queryKey: ['liesi', 'campaigns', locale],
    queryFn: ({ signal }) => liesiAdminApi.listCampaigns(locale, signal),
  })

  const saveMutation = useMutation({
    mutationFn: async (values: CampaignFormValues) => {
      const payload: SaveCampaignPayload = {
        appCode: values.appCode || 'smart-reader',
        campaignCode: values.campaignCode.trim().toUpperCase(),
        nameZh: values.nameZh.trim(),
        nameEn: values.nameEn.trim(),
        campaignType: values.campaignType,
        eduRequired: Boolean(values.eduRequired),
        rewardPlanCode: values.rewardPlanCode || '',
        rewardDays: values.rewardDays ?? 0,
        rewardAiCredits: values.rewardAiCredits ?? 0,
        maxClaims: values.maxClaims ?? 100000,
        status: editing ? editing.status : 'ACTIVE',
        descriptionZh: values.descriptionZh || '',
        descriptionEn: values.descriptionEn || '',
      }
      return editing
        ? liesiAdminApi.updateCampaign(editing.id, payload, locale)
        : liesiAdminApi.createCampaign(payload, locale)
    },
    onSuccess: async () => {
      message.success(tc('actionSucceeded'))
      setModalOpen(false)
      setEditing(null)
      form.resetFields()
      await queryClient.invalidateQueries({ queryKey: ['liesi'] })
    },
    onError: (err: unknown) => {
      message.error(err instanceof Error ? err.message : tc('loadFailed'))
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      liesiAdminApi.updateCampaignStatus(id, status, locale),
    onSuccess: async () => {
      message.success(tc('actionSucceeded'))
      await queryClient.invalidateQueries({ queryKey: ['liesi'] })
    },
    onError: (err: unknown) => {
      message.error(err instanceof Error ? err.message : tc('loadFailed'))
    },
  })

  const openCreateModal = () => {
    setEditing(null)
    form.setFieldsValue({
      appCode: 'smart-reader',
      campaignCode: '',
      nameZh: '',
      nameEn: '',
      campaignType: 'SEASONAL_PROMO',
      eduRequired: false,
      rewardPlanCode: 'PRO_MONTHLY',
      rewardDays: 7,
      rewardAiCredits: 200,
      maxClaims: 10000,
      descriptionZh: '',
      descriptionEn: '',
    })
    setModalOpen(true)
  }

  const openEditModal = (record: AdminCampaign) => {
    setEditing(record)
    form.setFieldsValue({
      appCode: record.appCode,
      campaignCode: record.campaignCode,
      nameZh: record.nameZh,
      nameEn: record.nameEn,
      campaignType: record.campaignType,
      eduRequired: record.eduRequired,
      rewardPlanCode: record.rewardPlanCode,
      rewardDays: record.rewardDays,
      rewardAiCredits: record.rewardAiCredits,
      maxClaims: record.maxClaims,
      descriptionZh: record.descriptionZh,
      descriptionEn: record.descriptionEn,
    })
    setModalOpen(true)
  }

  const renderTypeLabel = (type: string) => {
    if (type === 'NEW_USER_GIFT') return <Tag color="blue">{t('typeNewUser')}</Tag>
    if (type === 'EDU_SCHOLAR_GIFT') return <Tag color="purple">{t('typeEduScholar')}</Tag>
    return <Tag color="orange">{t('typeSeasonal')}</Tag>
  }

  const columns: ColumnsType<AdminCampaign> = [
    {
      title: t('colCode'),
      dataIndex: 'campaignCode',
      key: 'campaignCode',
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
      title: t('colName'),
      key: 'name',
      render: (_, record) => (
        <Space orientation="vertical" size={2}>
          <Typography.Text strong>{isEn ? record.nameEn : record.nameZh}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {isEn ? record.descriptionEn : record.descriptionZh}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: t('colType'),
      dataIndex: 'campaignType',
      key: 'campaignType',
      render: renderTypeLabel,
    },
    {
      title: t('colEligibility'),
      key: 'eligibility',
      render: (_, record) =>
        record.eduRequired ? (
          <Tag color="magenta" data-testid={`edu-badge-${record.campaignCode}`}>
            {t('eduRequiredTag')}
          </Tag>
        ) : (
          <Tag color="green">{t('openEligibilityTag')}</Tag>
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
      title: t('colClaims'),
      key: 'claims',
      width: 200,
      render: (_, record) => {
        const pct =
          record.maxClaims > 0
            ? Math.min(100, Math.round((record.claimedCount / record.maxClaims) * 100))
            : 0
        return (
          <Space orientation="vertical" size={0} style={{ width: '100%' }}>
            <Typography.Text style={{ fontSize: 12 }}>
              {record.claimedCount.toLocaleString()} / {record.maxClaims.toLocaleString()}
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
      title: t('colActions'),
      key: 'actions',
      render: (_, record) => {
        const isActive = record.status === 'ACTIVE'
        return (
          <Space>
            <Tooltip title={!canWriteCampaigns ? t('writeDeniedTip') : undefined}>
              <Button
                size="small"
                icon={<EditOutlined />}
                disabled={!canWriteCampaigns}
                data-testid={`edit-campaign-${record.campaignCode}`}
                onClick={() => openEditModal(record)}
              >
                {tc('edit')}
              </Button>
            </Tooltip>
            <Tooltip title={!canWriteCampaigns ? t('writeDeniedTip') : undefined}>
              <Button
                size="small"
                type={isActive ? 'default' : 'primary'}
                disabled={!canWriteCampaigns}
                loading={statusMutation.isPending}
                data-testid={`toggle-campaign-${record.campaignCode}`}
                onClick={() =>
                  statusMutation.mutate({
                    id: record.id,
                    status: isActive ? 'PAUSED' : 'ACTIVE',
                  })
                }
              >
                {isActive ? t('pauseBtn') : t('enableBtn')}
              </Button>
            </Tooltip>
          </Space>
        )
      },
    },
  ]

  return (
    <div data-testid="liesi-campaigns-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
              loading={campaignsQuery.isFetching}
              onClick={() => void campaignsQuery.refetch()}
            >
              {tc('refresh')}
            </Button>
            <Tooltip title={!canWriteCampaigns ? t('writeDeniedTip') : undefined}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={!canWriteCampaigns}
                data-testid="create-campaign-btn"
                onClick={openCreateModal}
              >
                {t('createBtn')}
              </Button>
            </Tooltip>
          </Space>
        </div>
      </Card>

      {campaignsQuery.isError && (
        <Alert
          type="error"
          showIcon
          message={tc('loadFailed')}
          description={campaignsQuery.error instanceof Error ? campaignsQuery.error.message : undefined}
          action={
            <Button size="small" onClick={() => void campaignsQuery.refetch()}>
              {tc('refresh')}
            </Button>
          }
        />
      )}

      <Card size="small">
        <Table<AdminCampaign>
          rowKey="id"
          loading={campaignsQuery.isLoading}
          dataSource={[...(campaignsQuery.data ?? [])]}
          columns={columns}
          pagination={{ pageSize: 10 }}
        />
      </Card>

      <Modal
        title={editing ? t('modalEditTitle') : t('modalCreateTitle')}
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onOk={() => void form.submit()}
        okText={tc('save')}
        cancelText={tc('cancel')}
        confirmLoading={saveMutation.isPending}
        destroyOnHidden
        width={640}
      >
        <Form<CampaignFormValues>
          form={form}
          layout="vertical"
          onFinish={(values) => saveMutation.mutate(values)}
        >
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item
              name="appCode"
              label={t('fieldAppCode')}
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="smart-reader" />
            </Form.Item>
            <Form.Item
              name="campaignCode"
              label={t('fieldCampaignCode')}
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="SR_AUTUMN_2026" disabled={Boolean(editing)} />
            </Form.Item>
          </Space>

          <Form.Item name="nameZh" label={t('fieldNameZh')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="nameEn" label={t('fieldNameEn')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>

          <Space style={{ display: 'flex' }} align="start">
            <Form.Item
              name="campaignType"
              label={t('fieldCampaignType')}
              rules={[{ required: true }]}
              style={{ flex: 1 }}
            >
              <Select
                options={[
                  { value: 'NEW_USER_GIFT', label: t('typeNewUser') },
                  { value: 'EDU_SCHOLAR_GIFT', label: t('typeEduScholar') },
                  { value: 'SEASONAL_PROMO', label: t('typeSeasonal') },
                ]}
              />
            </Form.Item>
            <Form.Item
              name="eduRequired"
              label={t('fieldEduRequired')}
              valuePropName="checked"
              style={{ flex: 1 }}
            >
              <Switch />
            </Form.Item>
          </Space>

          <Space style={{ display: 'flex' }} align="start">
            <Form.Item name="rewardPlanCode" label={t('fieldRewardPlan')} style={{ flex: 1 }}>
              <Select
                allowClear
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

          <Form.Item name="maxClaims" label={t('fieldMaxClaims')} rules={[{ required: true }]}>
            <InputNumber min={1} max={10000000} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item name="descriptionZh" label={t('fieldDescZh')}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="descriptionEn" label={t('fieldDescEn')}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
