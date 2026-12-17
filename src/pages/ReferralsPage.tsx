import { SyncOutlined, WarningOutlined } from '@ant-design/icons'
import {
  useT,
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App as AntdApp, Button, Input, Select, Space, Tabs, Tag } from 'antd'
import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  formatUtcTimestamp,
  liesiAdminApi,
  type AdminReferralRelation,
  type AdminRewardLog,
} from '../api/liesiAdminApi'
import { formatRewardFilterText, RewardTagsCell } from '../components/liesiWidgets'
import { useLiesiLocale } from '../i18n/locale'

type ReferralsTabKey = 'relations' | 'rewardLogs'

interface RelationFilters {
  readonly keyword: string
  readonly appCode: string
  readonly status: string
}

interface RewardLogFilters {
  readonly keyword: string
  readonly appCode: string
  readonly sourceType: string
  readonly fulfillmentStatus: string
}

const EMPTY_REL_FILTERS: RelationFilters = {
  keyword: '',
  appCode: '',
  status: '',
}

const EMPTY_LOG_FILTERS: RewardLogFilters = {
  keyword: '',
  appCode: '',
  sourceType: '',
  fulfillmentStatus: '',
}

export function ReferralsPage() {
  const { locale } = useLiesiLocale()
  const t = useT('liesi.referrals')
  const tc = useT('common')
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialTab: ReferralsTabKey =
    searchParams.get('tab') === 'rewardLogs' ? 'rewardLogs' : 'relations'
  const [activeTab, setActiveTab] = useState<ReferralsTabKey>(initialTab)

  const [relDraftKeyword, setRelDraftKeyword] = useState('')
  const [relFilters, setRelFilters] = useState<RelationFilters>(EMPTY_REL_FILTERS)
  const [relPageNo, setRelPageNo] = useState(1)
  const [relPageSize, setRelPageSize] = useState(20)

  const [logDraftKeyword, setLogDraftKeyword] = useState('')
  const [logFilters, setLogFilters] = useState<RewardLogFilters>(EMPTY_LOG_FILTERS)
  const [logPageNo, setLogPageNo] = useState(1)
  const [logPageSize, setLogPageSize] = useState(20)

  const handleTabChange = (nextKey: string) => {
    const tab: ReferralsTabKey = nextKey === 'rewardLogs' ? 'rewardLogs' : 'relations'
    setActiveTab(tab)
    const nextParams = new URLSearchParams(searchParams)
    if (tab === 'relations') {
      nextParams.delete('tab')
    } else {
      nextParams.set('tab', tab)
    }
    setSearchParams(nextParams, { replace: true })
  }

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

  const allRelations = useMemo(() => relationsQuery.data ?? [], [relationsQuery.data])
  const allLogs = useMemo(() => rewardLogsQuery.data ?? [], [rewardLogsQuery.data])

  const appOptions = useMemo(() => {
    const codes = Array.from(
      new Set([
        ...allRelations.map((r) => r.appCode),
        ...allLogs.map((l) => l.appCode),
      ].filter(Boolean)),
    ).sort()
    return codes.map((c) => ({ value: c, label: c }))
  }, [allLogs, allRelations])

  const filteredRelations = useMemo(() => {
    const kw = relFilters.keyword.trim().toLowerCase()
    return allRelations.filter((r) => {
      if (relFilters.appCode && r.appCode !== relFilters.appCode) return false
      if (relFilters.status && r.status !== relFilters.status) return false
      if (kw) {
        const haystack = [
          r.inviteCode,
          String(r.inviterCustomerId),
          `#${r.inviterCustomerId}`,
          String(r.inviteeCustomerId),
          `#${r.inviteeCustomerId}`,
          r.inviteeDeviceId,
          r.appCode,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(kw)) return false
      }
      return true
    })
  }, [allRelations, relFilters])

  const pagedRelations = useMemo(() => {
    const start = (relPageNo - 1) * relPageSize
    return filteredRelations.slice(start, start + relPageSize)
  }, [filteredRelations, relPageNo, relPageSize])

  const qualifiedCount = useMemo(
    () => filteredRelations.filter((r) => r.status === 'QUALIFIED').length,
    [filteredRelations],
  )
  const boundOnlyCount = Math.max(0, filteredRelations.length - qualifiedCount)

  const filteredLogs = useMemo(() => {
    const kw = logFilters.keyword.trim().toLowerCase()
    return allLogs.filter((l) => {
      if (logFilters.appCode && l.appCode !== logFilters.appCode) return false
      if (logFilters.sourceType && l.sourceType !== logFilters.sourceType) return false
      if (logFilters.fulfillmentStatus && l.fulfillmentStatus !== logFilters.fulfillmentStatus) {
        return false
      }
      if (kw) {
        const haystack = [
          String(l.id),
          `#${l.id}`,
          String(l.customerId),
          `#${l.customerId}`,
          l.sourceRef,
          l.detailMessage,
          l.idempotencyKey,
          l.appCode,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(kw)) return false
      }
      return true
    })
  }, [allLogs, logFilters])

  const pagedLogs = useMemo(() => {
    const start = (logPageNo - 1) * logPageSize
    return filteredLogs.slice(start, start + logPageSize)
  }, [filteredLogs, logPageNo, logPageSize])

  const totalPendingLogs = useMemo(
    () => allLogs.filter((l) => l.fulfillmentStatus === 'PENDING_RETRY').length,
    [allLogs],
  )
  const filteredFulfilledCount = useMemo(
    () => filteredLogs.filter((l) => l.fulfillmentStatus === 'FULFILLED').length,
    [filteredLogs],
  )
  const filteredPendingCount = Math.max(0, filteredLogs.length - filteredFulfilledCount)

  const renderSourceTypeTag = useCallback(
    (st: string) => {
      if (st === 'CAMPAIGN_CLAIM') {
        return (
          <Tag color="blue" style={{ margin: 0 }}>
            {t('sourceCampaign')}
          </Tag>
        )
      }
      if (st === 'REDEEM_CODE') {
        return (
          <Tag color="purple" style={{ margin: 0 }}>
            {t('sourceRedeem')}
          </Tag>
        )
      }
      if (st === 'REFERRAL_INVITEE') {
        return (
          <Tag color="cyan" style={{ margin: 0 }}>
            {t('sourceInvitee')}
          </Tag>
        )
      }
      if (st === 'REFERRAL_INVITER') {
        return (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {t('sourceInviter')}
          </Tag>
        )
      }
      return <Tag style={{ margin: 0 }}>{st}</Tag>
    },
    [t],
  )

  const relationColumns = useMemo<readonly WorkspaceTableColumn<AdminReferralRelation>[]>(
    () => [
      {
        title: t('colInviteCode'),
        dataIndex: 'inviteCode',
        key: 'inviteCode',
        width: 155,
        fieldType: 'text',
        code: true,
        strong: true,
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
        title: t('colInviter'),
        dataIndex: 'inviterCustomerId',
        key: 'inviterCustomerId',
        width: 120,
        fieldType: 'number',
        mono: true,
        render: (cid: number) => <span className="ls-inline-progress-text">#{cid}</span>,
      },
      {
        title: t('colInvitee'),
        dataIndex: 'inviteeCustomerId',
        key: 'inviteeCustomerId',
        width: 120,
        fieldType: 'number',
        mono: true,
        render: (cid: number) => <span className="ls-inline-progress-text">#{cid}</span>,
      },
      {
        title: t('colDevice'),
        dataIndex: 'inviteeDeviceId',
        key: 'inviteeDeviceId',
        width: 190,
        fieldType: 'text',
        code: true,
      },
      {
        title: t('colRelStatus'),
        dataIndex: 'status',
        key: 'status',
        width: 120,
        fieldType: 'enum',
        filterOptions: [
          { value: 'QUALIFIED', label: t('statusQualified') },
          { value: 'BOUND', label: t('statusBound') },
        ],
        render: (status: string) =>
          status === 'QUALIFIED' ? (
            <Tag color="success" style={{ margin: 0 }}>
              {t('statusQualified')}
            </Tag>
          ) : (
            <Tag color="processing" style={{ margin: 0 }}>
              {t('statusBound')}
            </Tag>
          ),
      },
      {
        title: t('colBoundAt'),
        dataIndex: 'boundAt',
        key: 'boundAt',
        width: 175,
        fieldType: 'datetime',
        mono: true,
        render: (iso: string) => <WorkspaceEllipsisText value={formatUtcTimestamp(iso)} mono />,
      },
      {
        title: t('colQualifiedAt'),
        dataIndex: 'qualifiedAt',
        key: 'qualifiedAt',
        width: 175,
        fieldType: 'datetime',
        mono: true,
        sortValue: (r) => r.qualifiedAt ?? '',
        render: (iso: string | null) => (
          <WorkspaceEllipsisText value={iso ? formatUtcTimestamp(iso) : undefined} mono />
        ),
      },
    ],
    [appOptions, t],
  )

  const sourceFilterOptions = useMemo(
    () => [
      { value: 'CAMPAIGN_CLAIM', label: t('sourceCampaign') },
      { value: 'REDEEM_CODE', label: t('sourceRedeem') },
      { value: 'REFERRAL_INVITEE', label: t('sourceInvitee') },
      { value: 'REFERRAL_INVITER', label: t('sourceInviter') },
    ],
    [t],
  )

  const rewardLogColumns = useMemo<readonly WorkspaceTableColumn<AdminRewardLog>[]>(
    () => [
      {
        title: t('colLogId'),
        dataIndex: 'id',
        key: 'id',
        width: 105,
        fieldType: 'number',
        mono: true,
        render: (id: number) => <span className="ls-inline-progress-text">#{id}</span>,
      },
      {
        title: t('colApp'),
        dataIndex: 'appCode',
        key: 'appCode',
        width: 125,
        fieldType: 'enum',
        filterOptions: appOptions,
        render: (app: string) => (
          <Tag color="geekblue" style={{ margin: 0 }}>
            {app}
          </Tag>
        ),
      },
      {
        title: t('colCustomerId'),
        dataIndex: 'customerId',
        key: 'customerId',
        width: 115,
        fieldType: 'number',
        mono: true,
        render: (cid: number) => <span className="ls-inline-progress-text">#{cid}</span>,
      },
      {
        title: t('colSourceType'),
        dataIndex: 'sourceType',
        key: 'sourceType',
        width: 130,
        fieldType: 'enum',
        filterOptions: sourceFilterOptions,
        render: renderSourceTypeTag,
      },
      {
        title: t('colSourceRef'),
        dataIndex: 'sourceRef',
        key: 'sourceRef',
        width: 210,
        fieldType: 'text',
        code: true,
      },
      {
        title: t('colRewardContent'),
        key: 'rewardContent',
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
        title: t('colFulfillment'),
        dataIndex: 'fulfillmentStatus',
        key: 'fulfillmentStatus',
        width: 115,
        fieldType: 'enum',
        filterOptions: [
          { value: 'FULFILLED', label: t('statusFulfilled') },
          { value: 'PENDING_RETRY', label: t('statusPendingRetry') },
        ],
        render: (st: string) =>
          st === 'FULFILLED' ? (
            <Tag color="success" style={{ margin: 0 }}>
              {t('statusFulfilled')}
            </Tag>
          ) : (
            <Tag color="warning" style={{ margin: 0 }}>
              {t('statusPendingRetry')}
            </Tag>
          ),
      },
      {
        title: t('colDetail'),
        dataIndex: 'detailMessage',
        key: 'detailMessage',
        width: 220,
        fieldType: 'text',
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
        title: t('colAction'),
        key: 'actions',
        isAction: true,
        width: 110,
        render: (_, record) =>
          record.fulfillmentStatus === 'PENDING_RETRY' ? (
            <Button
              size="small"
              type="primary"
              icon={<SyncOutlined />}
              loading={retryMutation.isPending && retryMutation.variables === record.id}
              data-testid={`retry-reward-${record.id}`}
              onClick={() => retryMutation.mutate(record.id)}
            >
              {t('retryBtn')}
            </Button>
          ) : null,
      },
    ],
    [appOptions, renderSourceTypeTag, retryMutation, sourceFilterOptions, t, tc],
  )

  return (
    <div data-testid="liesi-referrals-page" className="ls-tabbed-list-page">
      <div className="ls-tabbed-header">
        <Tabs
          size="small"
          activeKey={activeTab}
          onChange={handleTabChange}
          items={[
            {
              key: 'relations',
              label: (
                <Space size={6}>
                  <span>{t('tabRelations')}</span>
                  <Tag style={{ margin: 0 }}>{allRelations.length}</Tag>
                </Space>
              ),
            },
            {
              key: 'rewardLogs',
              label: (
                <Space size={6}>
                  <span>{t('tabRewardLogs')}</span>
                  <Tag color={totalPendingLogs > 0 ? 'warning' : 'default'} style={{ margin: 0 }}>
                    {totalPendingLogs > 0
                      ? `${allLogs.length} · ${t('summaryPending')} ${totalPendingLogs}`
                      : allLogs.length}
                  </Tag>
                </Space>
              ),
            },
          ]}
        />
      </div>

      {activeTab === 'relations' ? (
        <WorkspaceList
          key="relations-list"
          ariaLabel={t('tabRelations')}
          preserveTableOnEmpty
          onRefresh={async () => {
            await Promise.all([relationsQuery.refetch(), rewardLogsQuery.refetch()])
          }}
          refreshLabel={tc('refresh')}
          search={{
            defaultVisibleCount: 4,
            loading: relationsQuery.isFetching,
            searchLabel: tc('search'),
            resetLabel: tc('reset'),
            onSearch: () => {
              setRelFilters((prev) => ({ ...prev, keyword: relDraftKeyword.trim() }))
              setRelPageNo(1)
            },
            onReset: () => {
              setRelDraftKeyword('')
              setRelFilters(EMPTY_REL_FILTERS)
              setRelPageNo(1)
            },
            items: [
              <Input
                key="keyword"
                allowClear
                placeholder={t('relKeywordPlaceholder')}
                value={relDraftKeyword}
                onChange={(e) => {
                  const val = e.target.value
                  setRelDraftKeyword(val)
                  if (!val) {
                    setRelFilters((prev) => ({ ...prev, keyword: '' }))
                    setRelPageNo(1)
                  }
                }}
              />,
              <Select
                key="appCode"
                allowClear
                style={{ width: '100%' }}
                placeholder={t('appPlaceholder')}
                value={relFilters.appCode || undefined}
                onChange={(val) => {
                  setRelFilters((prev) => ({ ...prev, appCode: val ?? '' }))
                  setRelPageNo(1)
                }}
                options={appOptions}
              />,
              <Select
                key="status"
                allowClear
                style={{ width: '100%' }}
                placeholder={t('stagePlaceholder')}
                value={relFilters.status || undefined}
                onChange={(val) => {
                  setRelFilters((prev) => ({ ...prev, status: val ?? '' }))
                  setRelPageNo(1)
                }}
                options={[
                  { value: 'QUALIFIED', label: t('statusQualified') },
                  { value: 'BOUND', label: t('statusBound') },
                ]}
              />,
            ],
          }}
          footer={
            <span>
              {tc('totalPrefix')} <strong>{filteredRelations.length.toLocaleString()}</strong>{' '}
              {tc('itemsUnit')} · {t('summaryQualified')}{' '}
              <strong style={{ color: '#16a34a' }}>{qualifiedCount}</strong> · {t('summaryBound')}{' '}
              <strong style={{ color: '#315acb' }}>{boundOnlyCount}</strong>
            </span>
          }
          pagination={{
            mode: 'page',
            current: relPageNo,
            pageSize: relPageSize,
            total: filteredRelations.length,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            onChange: (nextPage, nextSize) => {
              if (nextSize !== relPageSize) {
                setRelPageSize(nextSize)
                setRelPageNo(1)
              } else {
                setRelPageNo(nextPage)
              }
            },
          }}
          pageState={{
            loading: relationsQuery.isLoading,
            error: relationsQuery.error ?? null,
            empty: false,
            onRetry: () => void relationsQuery.refetch(),
          }}
          table={
            <WorkspaceTable<AdminReferralRelation>
              rowKey="id"
              loading={relationsQuery.isFetching}
              dataSource={pagedRelations}
              columns={relationColumns}
              locale={{ emptyText: t('emptyRelations') }}
              scrollCacheKey="liesi-referrals-relations-table"
            />
          }
        />
      ) : (
        <WorkspaceList
          key="reward-logs-list"
          ariaLabel={t('tabRewardLogs')}
          preserveTableOnEmpty
          onRefresh={async () => {
            await Promise.all([rewardLogsQuery.refetch(), relationsQuery.refetch()])
          }}
          refreshLabel={tc('refresh')}
          search={{
            defaultVisibleCount: 4,
            loading: rewardLogsQuery.isFetching,
            searchLabel: tc('search'),
            resetLabel: tc('reset'),
            onSearch: () => {
              setLogFilters((prev) => ({ ...prev, keyword: logDraftKeyword.trim() }))
              setLogPageNo(1)
            },
            onReset: () => {
              setLogDraftKeyword('')
              setLogFilters(EMPTY_LOG_FILTERS)
              setLogPageNo(1)
            },
            items: [
              <Input
                key="keyword"
                allowClear
                placeholder={t('logKeywordPlaceholder')}
                value={logDraftKeyword}
                onChange={(e) => {
                  const val = e.target.value
                  setLogDraftKeyword(val)
                  if (!val) {
                    setLogFilters((prev) => ({ ...prev, keyword: '' }))
                    setLogPageNo(1)
                  }
                }}
              />,
              <Select
                key="appCode"
                allowClear
                style={{ width: '100%' }}
                placeholder={t('appPlaceholder')}
                value={logFilters.appCode || undefined}
                onChange={(val) => {
                  setLogFilters((prev) => ({ ...prev, appCode: val ?? '' }))
                  setLogPageNo(1)
                }}
                options={appOptions}
              />,
              <Select
                key="sourceType"
                allowClear
                style={{ width: '100%' }}
                placeholder={t('sourcePlaceholder')}
                value={logFilters.sourceType || undefined}
                onChange={(val) => {
                  setLogFilters((prev) => ({ ...prev, sourceType: val ?? '' }))
                  setLogPageNo(1)
                }}
                options={sourceFilterOptions}
              />,
              <Select
                key="fulfillmentStatus"
                allowClear
                style={{ width: '100%' }}
                placeholder={t('fulfillmentPlaceholder')}
                value={logFilters.fulfillmentStatus || undefined}
                onChange={(val) => {
                  setLogFilters((prev) => ({ ...prev, fulfillmentStatus: val ?? '' }))
                  setLogPageNo(1)
                }}
                options={[
                  { value: 'FULFILLED', label: t('statusFulfilled') },
                  { value: 'PENDING_RETRY', label: t('statusPendingRetry') },
                ]}
              />,
            ],
          }}
          actions={
            totalPendingLogs > 0 ? (
              <Button
                type={logFilters.fulfillmentStatus === 'PENDING_RETRY' ? 'primary' : 'default'}
                danger={logFilters.fulfillmentStatus !== 'PENDING_RETRY'}
                icon={<WarningOutlined />}
                onClick={() => {
                  setLogFilters((prev) => ({
                    ...prev,
                    fulfillmentStatus:
                      prev.fulfillmentStatus === 'PENDING_RETRY' ? '' : 'PENDING_RETRY',
                  }))
                  setLogPageNo(1)
                }}
              >
                {logFilters.fulfillmentStatus === 'PENDING_RETRY'
                  ? t('showAllLogsBtn')
                  : `${t('onlyPendingBtn')} (${totalPendingLogs})`}
              </Button>
            ) : undefined
          }
          footer={
            <span>
              {tc('totalPrefix')} <strong>{filteredLogs.length.toLocaleString()}</strong>{' '}
              {tc('itemsUnit')} · {t('summaryFulfilled')}{' '}
              <strong style={{ color: '#16a34a' }}>{filteredFulfilledCount}</strong> ·{' '}
              {t('summaryPending')}{' '}
              <strong style={{ color: filteredPendingCount > 0 ? '#d97706' : '#64748b' }}>
                {filteredPendingCount}
              </strong>
            </span>
          }
          pagination={{
            mode: 'page',
            current: logPageNo,
            pageSize: logPageSize,
            total: filteredLogs.length,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50, 100],
            onChange: (nextPage, nextSize) => {
              if (nextSize !== logPageSize) {
                setLogPageSize(nextSize)
                setLogPageNo(1)
              } else {
                setLogPageNo(nextPage)
              }
            },
          }}
          pageState={{
            loading: rewardLogsQuery.isLoading,
            error: rewardLogsQuery.error ?? null,
            empty: false,
            onRetry: () => void rewardLogsQuery.refetch(),
          }}
          table={
            <WorkspaceTable<AdminRewardLog>
              rowKey="id"
              loading={rewardLogsQuery.isFetching}
              dataSource={pagedLogs}
              columns={rewardLogColumns}
              locale={{ emptyText: t('emptyLogs') }}
              scrollCacheKey="liesi-referrals-logs-table"
            />
          }
        />
      )}
    </div>
  )
}
