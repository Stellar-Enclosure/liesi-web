import {
  CopyOutlined,
  EyeOutlined,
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
  Radio,
  Segmented,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import { useMemo, useState } from 'react'
import {
  formatUtcTimestamp,
  liesiAdminApi,
  type AdminRedeemBatch,
  type AdminRedeemCode,
  type CreateRedeemBatchPayload,
} from '../api/liesiAdminApi'
import { useAuth } from '../auth/AuthContext'
import {
  ActivePausedTag,
  formatRewardFilterText,
  InlineQuotaProgress,
  RewardTagsCell,
} from '../components/liesiWidgets'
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

interface BatchFilters {
  readonly keyword: string
  readonly appCode: string
  readonly codeMode: string
  readonly status: string
}

const EMPTY_BATCH_FILTERS: BatchFilters = {
  keyword: '',
  appCode: '',
  codeMode: '',
  status: '',
}

type CodeStatusFilter = 'ALL' | 'ACTIVE' | 'EXHAUSTED'

export function RedeemBatchesPage() {
  const { locale, isEn } = useLiesiLocale()
  const { canWriteRedeem } = useAuth()
  const t = useT('liesi.redeem')
  const tc = useT('common')
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()

  const [draftKeyword, setDraftKeyword] = useState('')
  const [filters, setFilters] = useState<BatchFilters>(EMPTY_BATCH_FILTERS)
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [modalOpen, setModalOpen] = useState(false)
  const [drawerBatch, setDrawerBatch] = useState<AdminRedeemBatch | null>(null)
  const [codeKeyword, setCodeKeyword] = useState('')
  const [codeStatusFilter, setCodeStatusFilter] = useState<CodeStatusFilter>('ALL')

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
        appCode: values.appCode.trim() || 'smart-reader',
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
    onSuccess: async (updated) => {
      message.success(tc('actionSucceeded'))
      if (drawerBatch && drawerBatch.id === updated.id) {
        setDrawerBatch(updated)
      }
      await queryClient.invalidateQueries({ queryKey: ['liesi'] })
    },
    onError: (err: unknown) => {
      message.error(err instanceof Error ? err.message : tc('loadFailed'))
    },
  })

  const copyToClipboard = async (text: string) => {
    if (!text) return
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

  const openCodesDrawer = (batch: AdminRedeemBatch) => {
    setCodeKeyword('')
    setCodeStatusFilter('ALL')
    setDrawerBatch(batch)
  }

  const allBatches = useMemo(() => batchesQuery.data ?? [], [batchesQuery.data])

  const appOptions = useMemo(() => {
    const codes = Array.from(new Set(allBatches.map((b) => b.appCode).filter(Boolean))).sort()
    return codes.map((c) => ({ value: c, label: c }))
  }, [allBatches])

  const filteredBatches = useMemo(() => {
    const kw = filters.keyword.trim().toLowerCase()
    return allBatches.filter((b) => {
      if (filters.appCode && b.appCode !== filters.appCode) return false
      if (filters.codeMode && b.codeMode !== filters.codeMode) return false
      if (filters.status && b.status !== filters.status) return false
      if (kw) {
        const haystack = [b.batchCode, b.titleZh, b.titleEn, b.appCode].join(' ').toLowerCase()
        if (!haystack.includes(kw)) return false
      }
      return true
    })
  }, [allBatches, filters])

  const pagedBatches = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return filteredBatches.slice(start, start + pageSize)
  }, [filteredBatches, pageNo, pageSize])

  const activeBatchCount = useMemo(
    () => filteredBatches.filter((b) => b.status === 'ACTIVE').length,
    [filteredBatches],
  )
  const totalRedeemedCount = useMemo(
    () => filteredBatches.reduce((sum, b) => sum + b.redeemedCount, 0),
    [filteredBatches],
  )

  const filteredDrawerCodes = useMemo(() => {
    const raw = codesQuery.data ?? []
    const kw = codeKeyword.trim().toLowerCase()
    return raw.filter((c) => {
      if (codeStatusFilter === 'ACTIVE' && c.status !== 'ACTIVE') return false
      if (codeStatusFilter === 'EXHAUSTED' && c.status === 'ACTIVE') return false
      if (kw && !c.code.toLowerCase().includes(kw)) return false
      return true
    })
  }, [codeKeyword, codeStatusFilter, codesQuery.data])

  const activeDrawerCodesCount = useMemo(
    () => (codesQuery.data ?? []).filter((c) => c.status === 'ACTIVE').length,
    [codesQuery.data],
  )

  const batchColumns = useMemo<readonly WorkspaceTableColumn<AdminRedeemBatch>[]>(
    () => [
      {
        title: t('colBatchCode'),
        dataIndex: 'batchCode',
        key: 'batchCode',
        width: 195,
        fieldType: 'text',
        render: (code: string, record) => (
          <a
            onClick={() => openCodesDrawer(record)}
            style={{ cursor: 'pointer', fontWeight: 600 }}
          >
            <WorkspaceEllipsisText value={code} code strong />
          </a>
        ),
      },
      {
        title: t('colTitle'),
        key: 'title',
        width: 220,
        fieldType: 'text',
        filterValue: (r) => (isEn ? r.titleEn : r.titleZh),
        sortValue: (r) => (isEn ? r.titleEn : r.titleZh),
        render: (_, record) => (
          <WorkspaceEllipsisText value={isEn ? record.titleEn : record.titleZh} strong />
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
        title: t('colMode'),
        dataIndex: 'codeMode',
        key: 'codeMode',
        width: 120,
        fieldType: 'enum',
        filterOptions: [
          { value: 'SINGLE_USE', label: t('modeSingleUse') },
          { value: 'PUBLIC_PROMO', label: t('modePublicPromo') },
        ],
        render: (mode: string) =>
          mode === 'PUBLIC_PROMO' ? (
            <Tag color="purple" style={{ margin: 0 }}>
              {t('modePublicPromo')}
            </Tag>
          ) : (
            <Tag color="blue" style={{ margin: 0 }}>
              {t('modeSingleUse')}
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
        title: t('colSpec'),
        key: 'spec',
        width: 140,
        fieldType: 'number',
        filterValue: (r) => r.totalCodes * r.maxUsesPerCode,
        sortValue: (r) => r.totalCodes * r.maxUsesPerCode,
        render: (_, record) => (
          <span className="ls-inline-progress-text">
            {record.totalCodes.toLocaleString()} × {record.maxUsesPerCode.toLocaleString()}
          </span>
        ),
      },
      {
        title: t('colUsage'),
        dataIndex: 'redeemedCount',
        key: 'redeemedCount',
        width: 205,
        fieldType: 'number',
        render: (_, record) => {
          const capacity = Math.max(1, record.totalCodes * record.maxUsesPerCode)
          return (
            <InlineQuotaProgress
              current={record.redeemedCount}
              total={capacity}
              muted={record.status !== 'ACTIVE'}
            />
          )
        },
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
          />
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
              <Button
                type="link"
                size="small"
                icon={<EyeOutlined />}
                data-testid={`view-codes-${record.batchCode}`}
                onClick={() => openCodesDrawer(record)}
              >
                {t('viewCodesBtn')}
              </Button>
              <Tooltip title={!canWriteRedeem ? t('writeDeniedTip') : undefined}>
                <Button
                  type="link"
                  size="small"
                  danger={isActive}
                  icon={isActive ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
                  disabled={!canWriteRedeem}
                  loading={rowPending}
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
              </Tooltip>
            </>
          )
        },
      },
    ],
    [appOptions, canWriteRedeem, isEn, statusMutation, t, tc],
  )

  const codeColumns = useMemo<readonly WorkspaceTableColumn<AdminRedeemCode>[]>(
    () => [
      {
        title: t('colCodeValue'),
        dataIndex: 'code',
        key: 'code',
        width: 210,
        fieldType: 'text',
        code: true,
        strong: true,
      },
      {
        title: t('colCodeUsage'),
        dataIndex: 'usedCount',
        key: 'usedCount',
        width: 185,
        fieldType: 'number',
        render: (_, record) => (
          <InlineQuotaProgress
            current={record.usedCount}
            total={record.maxUses}
            muted={record.status !== 'ACTIVE'}
          />
        ),
      },
      {
        title: t('colCodeStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 110,
        fieldType: 'enum',
        filterOptions: [
          { value: 'ACTIVE', label: tc('statusActive') },
          { value: 'EXHAUSTED', label: tc('statusExhausted') },
        ],
        render: (status: string) => (
          <Tag color={status === 'ACTIVE' ? 'success' : 'warning'} style={{ margin: 0 }}>
            {status === 'ACTIVE' ? tc('statusActive') : tc('statusExhausted')}
          </Tag>
        ),
      },
      {
        title: tc('actions'),
        key: 'actions',
        isAction: true,
        width: 105,
        render: (_, record) => (
          <Button
            type="link"
            size="small"
            icon={<CopyOutlined />}
            data-testid={`copy-code-${record.code}`}
            onClick={() => void copyToClipboard(record.code)}
          >
            {tc('copy')}
          </Button>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, tc],
  )

  const handleSearch = () => {
    setFilters((prev) => ({ ...prev, keyword: draftKeyword.trim() }))
    setPageNo(1)
  }

  const handleReset = () => {
    setDraftKeyword('')
    setFilters(EMPTY_BATCH_FILTERS)
    setPageNo(1)
  }

  return (
    <div data-testid="liesi-redeem-page" className="ls-list-page">
      <WorkspaceList
        ariaLabel={tc('navRedeemBatches')}
        preserveTableOnEmpty
        onRefresh={() => batchesQuery.refetch()}
        refreshLabel={tc('refresh')}
        search={{
          defaultVisibleCount: 4,
          loading: batchesQuery.isFetching,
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
              key="codeMode"
              allowClear
              style={{ width: '100%' }}
              placeholder={t('modePlaceholder')}
              value={filters.codeMode || undefined}
              onChange={(val) => {
                setFilters((prev) => ({ ...prev, codeMode: val ?? '' }))
                setPageNo(1)
              }}
              options={[
                { value: 'SINGLE_USE', label: t('modeSingleUse') },
                { value: 'PUBLIC_PROMO', label: t('modePublicPromo') },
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
          ],
        }}
        actions={
          <Tooltip title={!canWriteRedeem ? t('writeDeniedTip') : undefined}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!canWriteRedeem}
              data-testid="generate-batch-btn"
              onClick={openGenerateModal}
            >
              {t('generateBtn')}
            </Button>
          </Tooltip>
        }
        footer={
          <span>
            {tc('totalPrefix')} <strong>{filteredBatches.length.toLocaleString()}</strong>{' '}
            {tc('itemsUnit')} · {t('summaryActive')}{' '}
            <strong style={{ color: '#16a34a' }}>{activeBatchCount}</strong> ·{' '}
            {t('summaryRedeemed')}{' '}
            <strong style={{ color: '#722ed1' }}>{totalRedeemedCount.toLocaleString()}</strong>
          </span>
        }
        pagination={{
          mode: 'page',
          current: pageNo,
          pageSize,
          total: filteredBatches.length,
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
          loading: batchesQuery.isLoading,
          error: batchesQuery.error ?? null,
          empty: false,
          onRetry: () => void batchesQuery.refetch(),
        }}
        table={
          <WorkspaceTable<AdminRedeemBatch>
            rowKey="id"
            loading={batchesQuery.isFetching}
            dataSource={pagedBatches}
            columns={batchColumns}
            locale={{ emptyText: t('emptyBatches') }}
            scrollCacheKey="liesi-redeem-batches-table"
          />
        }
      />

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
          <div className="ls-form-grid-2">
            <Form.Item name="appCode" label={t('fieldAppCode')} rules={[{ required: true }]}>
              <Input placeholder="smart-reader" />
            </Form.Item>
            <Form.Item
              name="batchCode"
              label={t('fieldBatchCode')}
              rules={[{ required: true }]}
            >
              <Input placeholder="BATCH_SR_CONF_2026" />
            </Form.Item>
          </div>

          <div className="ls-form-grid-2">
            <Form.Item name="titleZh" label={t('fieldTitleZh')} rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="titleEn" label={t('fieldTitleEn')} rules={[{ required: true }]}>
              <Input />
            </Form.Item>
          </div>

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
            <div className="ls-form-grid-2">
              <Form.Item
                name="promoCode"
                label={t('fieldPromoCode')}
                rules={[{ required: true }]}
              >
                <Input placeholder="SMARTREADER2026" />
              </Form.Item>
              <Form.Item
                name="maxUses"
                label={t('fieldMaxUses')}
                rules={[{ required: true }]}
              >
                <InputNumber min={1} max={1000000} style={{ width: '100%' }} />
              </Form.Item>
            </div>
          )}

          <div className="ls-form-grid-3">
            <Form.Item name="rewardPlanCode" label={t('fieldRewardPlan')}>
              <Select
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
            disabled={activeDrawerCodesCount === 0}
            onClick={() => {
              const allActive = (codesQuery.data ?? [])
                .filter((c) => c.status === 'ACTIVE')
                .map((c) => c.code)
                .join('\n')
              void copyToClipboard(allActive)
            }}
          >
            {t('copyAllBtn')} ({activeDrawerCodesCount})
          </Button>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {drawerBatch && (
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label={t('colTitle')}>
                {isEn ? drawerBatch.titleEn : drawerBatch.titleZh}
              </Descriptions.Item>
              <Descriptions.Item label={t('colMode')}>
                {drawerBatch.codeMode === 'PUBLIC_PROMO' ? (
                  <Tag color="purple" style={{ margin: 0 }}>
                    {t('modePublicPromo')}
                  </Tag>
                ) : (
                  <Tag color="blue" style={{ margin: 0 }}>
                    {t('modeSingleUse')}
                  </Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('colReward')}>
                <RewardTagsCell
                  record={drawerBatch}
                  daysUnit={tc('daysUnit')}
                  creditsUnit={tc('creditsUnit')}
                  emptyText={tc('noReward')}
                />
              </Descriptions.Item>
              <Descriptions.Item label={t('colUsage')}>
                <InlineQuotaProgress
                  current={drawerBatch.redeemedCount}
                  total={Math.max(1, drawerBatch.totalCodes * drawerBatch.maxUsesPerCode)}
                  muted={drawerBatch.status !== 'ACTIVE'}
                />
              </Descriptions.Item>
            </Descriptions>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Input
              allowClear
              style={{ width: 220 }}
              placeholder={t('codeKeywordPlaceholder')}
              value={codeKeyword}
              onChange={(e) => setCodeKeyword(e.target.value)}
            />
            <Space size={8}>
              <Segmented<CodeStatusFilter>
                size="small"
                value={codeStatusFilter}
                onChange={setCodeStatusFilter}
                options={[
                  { label: tc('all'), value: 'ALL' },
                  { label: t('filterAvailable'), value: 'ACTIVE' },
                  { label: t('filterExhausted'), value: 'EXHAUSTED' },
                ]}
              />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {tc('totalPrefix')} {filteredDrawerCodes.length} {tc('itemsUnit')}
              </Typography.Text>
            </Space>
          </div>

          <WorkspaceTable<AdminRedeemCode>
            rowKey="id"
            selectable={false}
            loading={codesQuery.isLoading}
            dataSource={filteredDrawerCodes}
            columns={codeColumns}
            locale={{ emptyText: t('emptyCodes') }}
            scrollCacheKey={`liesi-batch-codes-${drawerBatch?.id ?? 0}`}
          />
        </div>
      </Drawer>
    </div>
  )
}
