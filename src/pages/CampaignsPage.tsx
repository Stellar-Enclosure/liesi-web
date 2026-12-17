import {
  EditOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import {
  useT,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  App as AntdApp,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import { useCallback, useMemo, useState } from 'react'
import {
  formatUtcTimestamp,
  liesiAdminApi,
  type AdminCampaign,
  type SaveCampaignPayload,
} from '../api/liesiAdminApi'
import { useAuth } from '../auth/AuthContext'
import {
  ActivePausedTag,
  formatRewardFilterText,
  InlineQuotaProgress,
  RewardTagsCell,
} from '../components/liesiWidgets'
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

interface CampaignFilters {
  readonly keyword: string
  readonly appCode: string
  readonly campaignType: string
  readonly status: string
  readonly eligibility: string
}

const EMPTY_FILTERS: CampaignFilters = {
  keyword: '',
  appCode: '',
  campaignType: '',
  status: '',
  eligibility: '',
}

export function CampaignsPage() {
  const { locale, isEn } = useLiesiLocale()
  const { canWriteCampaigns } = useAuth()
  const t = useT('liesi.campaigns')
  const tc = useT('common')
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [draftKeyword, setDraftKeyword] = useState('')
  const [filters, setFilters] = useState<CampaignFilters>(EMPTY_FILTERS)
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminCampaign | null>(null)
  const [detailRecord, setDetailRecord] = useState<AdminCampaign | null>(null)
  const [form] = Form.useForm<CampaignFormValues>()

  const campaignsQuery = useQuery({
    queryKey: ['liesi', 'campaigns', locale],
    queryFn: ({ signal }) => liesiAdminApi.listCampaigns(locale, signal),
  })

  const saveMutation = useMutation({
    mutationFn: async (values: CampaignFormValues) => {
      const payload: SaveCampaignPayload = {
        appCode: values.appCode.trim() || 'smart-reader',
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
        descriptionZh: values.descriptionZh?.trim() || '',
        descriptionEn: values.descriptionEn?.trim() || '',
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
    onSuccess: async (updated) => {
      message.success(tc('actionSucceeded'))
      if (detailRecord && detailRecord.id === updated.id) {
        setDetailRecord(updated)
      }
      await queryClient.invalidateQueries({ queryKey: ['liesi'] })
    },
    onError: (err: unknown) => {
      message.error(err instanceof Error ? err.message : tc('loadFailed'))
    },
  })

  const allRows = useMemo(() => campaignsQuery.data ?? [], [campaignsQuery.data])

  const appOptions = useMemo(() => {
    const codes = Array.from(new Set(allRows.map((r) => r.appCode).filter(Boolean))).sort()
    return codes.map((c) => ({ value: c, label: c }))
  }, [allRows])

  const filteredRows = useMemo(() => {
    const kw = filters.keyword.trim().toLowerCase()
    return allRows.filter((r) => {
      if (filters.appCode && r.appCode !== filters.appCode) return false
      if (filters.campaignType && r.campaignType !== filters.campaignType) return false
      if (filters.status && r.status !== filters.status) return false
      if (filters.eligibility === 'EDU' && !r.eduRequired) return false
      if (filters.eligibility === 'OPEN' && r.eduRequired) return false
      if (kw) {
        const haystack = [
          r.campaignCode,
          r.nameZh,
          r.nameEn,
          r.descriptionZh,
          r.descriptionEn,
          r.appCode,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(kw)) return false
      }
      return true
    })
  }, [allRows, filters])

  const pagedRows = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return filteredRows.slice(start, start + pageSize)
  }, [filteredRows, pageNo, pageSize])

  const activeCount = useMemo(
    () => filteredRows.filter((r) => r.status === 'ACTIVE').length,
    [filteredRows],
  )
  const totalClaimed = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.claimedCount, 0),
    [filteredRows],
  )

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

  const openEditModal = useCallback(
    (record: AdminCampaign) => {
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
    },
    [form],
  )

  const renderTypeLabel = useCallback(
    (type: string) => {
      if (type === 'NEW_USER_GIFT') {
        return (
          <Tag color="blue" style={{ margin: 0 }}>
            {t('typeNewUser')}
          </Tag>
        )
      }
      if (type === 'EDU_SCHOLAR_GIFT') {
        return (
          <Tag color="purple" style={{ margin: 0 }}>
            {t('typeEduScholar')}
          </Tag>
        )
      }
      return (
        <Tag color="orange" style={{ margin: 0 }}>
          {t('typeSeasonal')}
        </Tag>
      )
    },
    [t],
  )

  const columns = useMemo<readonly WorkspaceTableColumn<AdminCampaign>[]>(
    () => [
      {
        title: t('colCode'),
        dataIndex: 'campaignCode',
        key: 'campaignCode',
        width: 190,
        fieldType: 'text',
        render: (code: string, record) => (
          <a
            onClick={() => setDetailRecord(record)}
            style={{ cursor: 'pointer', fontWeight: 600 }}
          >
            <WorkspaceEllipsisText value={code} code strong />
          </a>
        ),
      },
      {
        title: t('colName'),
        key: 'name',
        width: 220,
        fieldType: 'text',
        filterValue: (r) => (isEn ? r.nameEn : r.nameZh),
        sortValue: (r) => (isEn ? r.nameEn : r.nameZh),
        render: (_, record) => (
          <WorkspaceEllipsisText value={isEn ? record.nameEn : record.nameZh} strong />
        ),
      },
      {
        title: t('colApp'),
        dataIndex: 'appCode',
        key: 'appCode',
        width: 130,
        fieldType: 'enum',
        filterOptions: appOptions,
        render: (app: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {app}
          </Tag>
        ),
      },
      {
        title: t('colType'),
        dataIndex: 'campaignType',
        key: 'campaignType',
        width: 120,
        fieldType: 'enum',
        filterOptions: [
          { value: 'NEW_USER_GIFT', label: t('typeNewUser') },
          { value: 'EDU_SCHOLAR_GIFT', label: t('typeEduScholar') },
          { value: 'SEASONAL_PROMO', label: t('typeSeasonal') },
        ],
        render: renderTypeLabel,
      },
      {
        title: t('colEligibility'),
        dataIndex: 'eduRequired',
        key: 'eduRequired',
        width: 145,
        fieldType: 'enum',
        filterOptions: [
          { value: true, label: t('eduRequiredTag') },
          { value: false, label: t('openEligibilityTag') },
        ],
        render: (_, record) =>
          record.eduRequired ? (
            <Tag
              color="magenta"
              style={{ margin: 0 }}
              data-testid={`edu-badge-${record.campaignCode}`}
            >
              {t('eduRequiredTag')}
            </Tag>
          ) : (
            <Tag color="green" style={{ margin: 0 }}>
              {t('openEligibilityTag')}
            </Tag>
          ),
      },
      {
        title: t('colReward'),
        key: 'reward',
        width: 220,
        fieldType: 'text',
        filterValue: (r) => formatRewardFilterText(r),
        sortValue: (r) => r.rewardDays * 1000 + r.rewardAiCredits,
        render: (_, record) => (
          <RewardTagsCell
            record={record}
            daysUnit={tc('daysUnit')}
            creditsUnit={tc('creditsUnit')}
            emptyText={tc('noReward')}
          />
        ),
      },
      {
        title: t('colClaims'),
        dataIndex: 'claimedCount',
        key: 'claimedCount',
        width: 205,
        fieldType: 'number',
        render: (_, record) => (
          <InlineQuotaProgress
            current={record.claimedCount}
            total={record.maxClaims}
            muted={record.status !== 'ACTIVE'}
          />
        ),
      },
      {
        title: t('colStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 105,
        fieldType: 'enum',
        filterOptions: [
          { value: 'ACTIVE', label: tc('statusActive') },
          { value: 'PAUSED', label: tc('statusPaused') },
        ],
        render: (status: string) => (
          <ActivePausedTag
            status={status}
            activeLabel={tc('statusActive')}
            pausedLabel={tc('statusPaused')}
            archivedLabel={tc('statusArchived')}
          />
        ),
      },
      {
        title: t('colDescription'),
        key: 'description',
        width: 220,
        fieldType: 'text',
        filterValue: (r) => (isEn ? r.descriptionEn : r.descriptionZh),
        sortValue: (r) => (isEn ? r.descriptionEn : r.descriptionZh),
        render: (_, record) => (
          <WorkspaceEllipsisText value={isEn ? record.descriptionEn : record.descriptionZh} />
        ),
      },
      {
        title: t('colCreatedAt'),
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 175,
        fieldType: 'datetime',
        mono: true,
        render: (iso: string) => <WorkspaceEllipsisText value={formatUtcTimestamp(iso)} mono />,
      },
      {
        title: t('colActions'),
        key: 'actions',
        isAction: true,
        width: 155,
        render: (_, record) => {
          const isActive = record.status === 'ACTIVE'
          const rowPending =
            statusMutation.isPending && statusMutation.variables?.id === record.id
          return (
            <>
              <Tooltip title={!canWriteCampaigns ? t('writeDeniedTip') : undefined}>
                <Button
                  type="link"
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
                  type="link"
                  size="small"
                  danger={isActive}
                  icon={isActive ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
                  disabled={!canWriteCampaigns}
                  loading={rowPending}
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
            </>
          )
        },
      },
    ],
    [
      appOptions,
      canWriteCampaigns,
      isEn,
      openEditModal,
      renderTypeLabel,
      statusMutation,
      t,
      tc,
    ],
  )

  const handleSearch = () => {
    setFilters((prev) => ({ ...prev, keyword: draftKeyword.trim() }))
    setPageNo(1)
  }

  const handleReset = () => {
    setDraftKeyword('')
    setFilters(EMPTY_FILTERS)
    setPageNo(1)
  }

  const hiddenActiveCount = filters.eligibility ? 1 : 0

  return (
    <div data-testid="liesi-campaigns-page" className="ls-list-page">
      <WorkspaceList
        ariaLabel={tc('navCampaigns')}
        preserveTableOnEmpty
        onRefresh={() => campaignsQuery.refetch()}
        refreshLabel={tc('refresh')}
        search={{
          defaultVisibleCount: 4,
          hiddenActiveCount,
          loading: campaignsQuery.isFetching,
          searchLabel: tc('search'),
          resetLabel: tc('reset'),
          onSearch: handleSearch,
          onReset: handleReset,
          items: [
            <Input
              key="keyword"
              allowClear
              placeholder={t('keywordPlaceholder')}
              value={draftKeyword}
              onChange={(e) => {
                const val = e.target.value
                setDraftKeyword(val)
                if (!val) {
                  setFilters((prev) => ({ ...prev, keyword: '' }))
                  setPageNo(1)
                }
              }}
            />,
            <Select
              key="appCode"
              allowClear
              style={{ width: '100%' }}
              placeholder={t('appPlaceholder')}
              value={filters.appCode || undefined}
              onChange={(val) => {
                setFilters((prev) => ({ ...prev, appCode: val ?? '' }))
                setPageNo(1)
              }}
              options={appOptions}
            />,
            <Select
              key="campaignType"
              allowClear
              style={{ width: '100%' }}
              placeholder={t('typePlaceholder')}
              value={filters.campaignType || undefined}
              onChange={(val) => {
                setFilters((prev) => ({ ...prev, campaignType: val ?? '' }))
                setPageNo(1)
              }}
              options={[
                { value: 'NEW_USER_GIFT', label: t('typeNewUser') },
                { value: 'EDU_SCHOLAR_GIFT', label: t('typeEduScholar') },
                { value: 'SEASONAL_PROMO', label: t('typeSeasonal') },
              ]}
            />,
            <Select
              key="status"
              allowClear
              style={{ width: '100%' }}
              placeholder={t('statusPlaceholder')}
              value={filters.status || undefined}
              onChange={(val) => {
                setFilters((prev) => ({ ...prev, status: val ?? '' }))
                setPageNo(1)
              }}
              options={[
                { value: 'ACTIVE', label: tc('statusActive') },
                { value: 'PAUSED', label: tc('statusPaused') },
              ]}
            />,
            <Select
              key="eligibility"
              allowClear
              style={{ width: '100%' }}
              placeholder={t('eligibilityPlaceholder')}
              value={filters.eligibility || undefined}
              onChange={(val) => {
                setFilters((prev) => ({ ...prev, eligibility: val ?? '' }))
                setPageNo(1)
              }}
              options={[
                { value: 'EDU', label: t('eduRequiredTag') },
                { value: 'OPEN', label: t('openEligibilityTag') },
              ]}
            />,
          ],
        }}
        actions={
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
        }
        footer={
          <span>
            {tc('totalPrefix')} <strong>{filteredRows.length.toLocaleString()}</strong>{' '}
            {tc('itemsUnit')} · {t('summaryActive')}{' '}
            <strong style={{ color: '#16a34a' }}>{activeCount}</strong> · {t('summaryClaimed')}{' '}
            <strong style={{ color: '#315acb' }}>{totalClaimed.toLocaleString()}</strong>
          </span>
        }
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: filteredRows.length,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50, 100],
          onChange: (nextPage, nextSize) => {
            if (nextSize !== pageSize) {
              setPageSize(nextSize)
              setPageNo(1)
            } else {
              setPageNo(nextPage)
            }
          },
        }}
        pageState={{
          loading: campaignsQuery.isLoading,
          error: campaignsQuery.error ?? null,
          empty: false,
          onRetry: () => void campaignsQuery.refetch(),
        }}
        table={
          <WorkspaceTable<AdminCampaign>
            rowKey="id"
            loading={campaignsQuery.isFetching}
            dataSource={pagedRows}
            columns={columns}
            locale={{ emptyText: t('emptyCampaigns') }}
            scrollCacheKey="liesi-campaigns-table"
          />
        }
      />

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
          <div className="ls-form-grid-2">
            <Form.Item name="appCode" label={t('fieldAppCode')} rules={[{ required: true }]}>
              <Input placeholder="smart-reader" />
            </Form.Item>
            <Form.Item
              name="campaignCode"
              label={t('fieldCampaignCode')}
              rules={[{ required: true }]}
            >
              <Input placeholder="SR_AUTUMN_2026" disabled={Boolean(editing)} />
            </Form.Item>
          </div>

          <div className="ls-form-grid-2">
            <Form.Item name="nameZh" label={t('fieldNameZh')} rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="nameEn" label={t('fieldNameEn')} rules={[{ required: true }]}>
              <Input />
            </Form.Item>
          </div>

          <div className="ls-form-grid-3">
            <Form.Item
              name="campaignType"
              label={t('fieldCampaignType')}
              rules={[{ required: true }]}
            >
              <Select
                options={[
                  { value: 'NEW_USER_GIFT', label: t('typeNewUser') },
                  { value: 'EDU_SCHOLAR_GIFT', label: t('typeEduScholar') },
                  { value: 'SEASONAL_PROMO', label: t('typeSeasonal') },
                ]}
              />
            </Form.Item>
            <Form.Item name="maxClaims" label={t('fieldMaxClaims')} rules={[{ required: true }]}>
              <InputNumber min={1} max={10000000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="eduRequired"
              label={t('fieldEduRequired')}
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </div>

          <div className="ls-form-grid-3">
            <Form.Item name="rewardPlanCode" label={t('fieldRewardPlan')}>
              <Select
                allowClear
                options={[
                  { value: '', label: tc('noReward') },
                  { value: 'PRO_MONTHLY', label: 'PRO_MONTHLY' },
                  { value: 'PRO_YEARLY', label: 'PRO_YEARLY' },
                  { value: 'SCHOLAR', label: 'SCHOLAR (.edu)' },
                ]}
              />
            </Form.Item>
            <Form.Item name="rewardDays" label={t('fieldRewardDays')}>
              <InputNumber min={0} max={3650} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="rewardAiCredits" label={t('fieldRewardCredits')}>
              <InputNumber min={0} max={1000000} style={{ width: '100%' }} />
            </Form.Item>
          </div>

          <div className="ls-form-grid-2">
            <Form.Item name="descriptionZh" label={t('fieldDescZh')}>
              <Input.TextArea rows={2} />
            </Form.Item>
            <Form.Item name="descriptionEn" label={t('fieldDescEn')}>
              <Input.TextArea rows={2} />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      <Drawer
        title={
          detailRecord
            ? `${t('drawerDetailTitle')} · ${detailRecord.campaignCode}`
            : t('drawerDetailTitle')
        }
        open={detailRecord !== null}
        onClose={() => setDetailRecord(null)}
        size="large"
        extra={
          detailRecord && (
            <Space>
              <Tooltip title={!canWriteCampaigns ? t('writeDeniedTip') : undefined}>
                <Button
                  icon={<EditOutlined />}
                  disabled={!canWriteCampaigns}
                  onClick={() => {
                    const target = detailRecord
                    setDetailRecord(null)
                    openEditModal(target)
                  }}
                >
                  {tc('edit')}
                </Button>
              </Tooltip>
            </Space>
          )
        }
      >
        {detailRecord && (
          <Descriptions bordered size="small" column={2}>
            <Descriptions.Item label={t('colCode')}>
              <Typography.Text code copyable>
                {detailRecord.campaignCode}
              </Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={t('colStatus')}>
              <ActivePausedTag
                status={detailRecord.status}
                activeLabel={tc('statusActive')}
                pausedLabel={tc('statusPaused')}
                archivedLabel={tc('statusArchived')}
              />
            </Descriptions.Item>
            <Descriptions.Item label={t('fieldNameZh')}>{detailRecord.nameZh}</Descriptions.Item>
            <Descriptions.Item label={t('fieldNameEn')}>{detailRecord.nameEn}</Descriptions.Item>
            <Descriptions.Item label={t('colApp')}>
              <Tag color="geekblue" style={{ margin: 0 }}>
                {detailRecord.appCode}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('colType')}>
              {renderTypeLabel(detailRecord.campaignType)}
            </Descriptions.Item>
            <Descriptions.Item label={t('colEligibility')}>
              {detailRecord.eduRequired ? (
                <Tag color="magenta" style={{ margin: 0 }}>
                  {t('eduRequiredTag')}
                </Tag>
              ) : (
                <Tag color="green" style={{ margin: 0 }}>
                  {t('openEligibilityTag')}
                </Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('colClaims')}>
              <InlineQuotaProgress
                current={detailRecord.claimedCount}
                total={detailRecord.maxClaims}
                muted={detailRecord.status !== 'ACTIVE'}
              />
            </Descriptions.Item>
            <Descriptions.Item label={t('colReward')} span={2}>
              <RewardTagsCell
                record={detailRecord}
                daysUnit={tc('daysUnit')}
                creditsUnit={tc('creditsUnit')}
                emptyText={tc('noReward')}
              />
            </Descriptions.Item>
            <Descriptions.Item label={t('fieldDescZh')} span={2}>
              {detailRecord.descriptionZh || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('fieldDescEn')} span={2}>
              {detailRecord.descriptionEn || '—'}
            </Descriptions.Item>
            <Descriptions.Item label={t('colCreatedAt')}>
              {formatUtcTimestamp(detailRecord.createdAt)}
            </Descriptions.Item>
            <Descriptions.Item label={t('colUpdatedAt')}>
              {formatUtcTimestamp(detailRecord.updatedAt)}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </div>
  )
}
