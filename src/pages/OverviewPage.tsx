import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  GiftOutlined,
  ReloadOutlined,
  ShareAltOutlined,
  TagsOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import {
  useT,
  WorkspaceEllipsisText,
  WorkspaceTable,
  type WorkspaceTableColumn,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Progress,
  Row,
  Segmented,
  Select,
  Space,
  Statistic,
  Tag,
  Typography,
} from 'antd'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { liesiAdminApi, type AdminCampaign } from '../api/liesiAdminApi'
import {
  ActivePausedTag,
  formatPercent,
  formatRewardFilterText,
  InlineQuotaProgress,
  RewardTagsCell,
  SvgDonutBreakdown,
  type DonutSliceItem,
} from '../components/liesiWidgets'
import { useLiesiLocale } from '../i18n/locale'

type BreakdownDimension = 'channels' | 'eligibility' | 'fulfillment'

export function OverviewPage() {
  const { locale, isEn } = useLiesiLocale()
  const t = useT('liesi.overview')
  const tCamp = useT('liesi.campaigns')
  const tc = useT('common')
  const navigate = useNavigate()

  const [selectedApp, setSelectedApp] = useState<string>('')
  const [dimension, setDimension] = useState<BreakdownDimension>('channels')

  const overviewQuery = useQuery({
    queryKey: ['liesi', 'overview', locale],
    queryFn: ({ signal }) => liesiAdminApi.getOverview(locale, signal),
  })

  const overview = overviewQuery.data
  const allCampaigns: readonly AdminCampaign[] = useMemo(
    () => overview?.launchCampaigns ?? [],
    [overview?.launchCampaigns],
  )

  const appOptions = useMemo(() => {
    const codes = Array.from(new Set(allCampaigns.map((c) => c.appCode).filter(Boolean))).sort()
    return [
      { value: '', label: t('filterAllApps') },
      ...codes.map((c) => ({ value: c, label: c })),
    ]
  }, [allCampaigns, t])

  const campaigns = useMemo(
    () => (selectedApp ? allCampaigns.filter((c) => c.appCode === selectedApp) : allCampaigns),
    [allCampaigns, selectedApp],
  )

  const activeCampaignCount = selectedApp
    ? campaigns.filter((c) => c.status === 'ACTIVE').length
    : (overview?.activeCampaigns ?? 0)
  const totalClaimsCount = selectedApp
    ? campaigns.reduce((sum, c) => sum + c.claimedCount, 0)
    : (overview?.totalCampaignClaims ?? 0)
  const totalCodesRedeemed = overview?.totalCodesRedeemed ?? 0
  const totalRedeemBatches = overview?.totalRedeemBatches ?? 0
  const totalReferralsBound = overview?.totalReferralsBound ?? 0
  const totalReferralsQualified = overview?.totalReferralsQualified ?? 0
  const fulfilledRewards = overview?.fulfilledRewardsCount ?? 0
  const pendingRetryRewards = overview?.pendingRetryRewardsCount ?? 0

  const breakdownConfig = useMemo<{
    readonly centerLabel: string
    readonly centerValue: number
    readonly slices: readonly DonutSliceItem[]
  }>(() => {
    if (dimension === 'eligibility') {
      const eduCount = campaigns.filter((c) => c.eduRequired).length
      const openCount = Math.max(0, campaigns.length - eduCount)
      return {
        centerLabel: t('centerCampaigns'),
        centerValue: campaigns.length,
        slices: [
          { key: 'open', label: t('segOpenUsers'), value: openCount, color: '#315acb' },
          { key: 'edu', label: t('segEduOnly'), value: eduCount, color: '#722ed1' },
        ],
      }
    }
    if (dimension === 'fulfillment') {
      return {
        centerLabel: t('centerRewards'),
        centerValue: fulfilledRewards + pendingRetryRewards,
        slices: [
          { key: 'fulfilled', label: t('segFulfilled'), value: fulfilledRewards, color: '#16a34a' },
          { key: 'pending', label: t('segPendingRetry'), value: pendingRetryRewards, color: '#f59e0b' },
        ],
      }
    }
    return {
      centerLabel: t('centerTotal'),
      centerValue: totalClaimsCount + totalCodesRedeemed + totalReferralsBound,
      slices: [
        { key: 'claims', label: t('segCampaignClaims'), value: totalClaimsCount, color: '#315acb' },
        { key: 'codes', label: t('segCodeRedeems'), value: totalCodesRedeemed, color: '#722ed1' },
        { key: 'referrals', label: t('segReferralsBound'), value: totalReferralsBound, color: '#13c2c2' },
      ],
    }
  }, [
    campaigns,
    dimension,
    fulfilledRewards,
    pendingRetryRewards,
    t,
    totalClaimsCount,
    totalCodesRedeemed,
    totalReferralsBound,
  ])

  const topQuotaCampaigns = useMemo(
    () =>
      [...campaigns]
        .sort((a, b) => b.claimedCount - a.claimedCount)
        .slice(0, 4),
    [campaigns],
  )

  const renderCampaignType = (type: string) => {
    if (type === 'NEW_USER_GIFT') {
      return (
        <Tag color="blue" style={{ margin: 0 }}>
          {tCamp('typeNewUser')}
        </Tag>
      )
    }
    if (type === 'EDU_SCHOLAR_GIFT') {
      return (
        <Tag color="purple" style={{ margin: 0 }}>
          {tCamp('typeEduScholar')}
        </Tag>
      )
    }
    return (
      <Tag color="orange" style={{ margin: 0 }}>
        {tCamp('typeSeasonal')}
      </Tag>
    )
  }

  const columns = useMemo<readonly WorkspaceTableColumn<AdminCampaign>[]>(
    () => [
      {
        title: t('colCode'),
        dataIndex: 'campaignCode',
        key: 'campaignCode',
        width: 185,
        fieldType: 'text',
        code: true,
        strong: true,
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
          { value: 'NEW_USER_GIFT', label: tCamp('typeNewUser') },
          { value: 'EDU_SCHOLAR_GIFT', label: tCamp('typeEduScholar') },
          { value: 'SEASONAL_PROMO', label: tCamp('typeSeasonal') },
        ],
        render: renderCampaignType,
      },
      {
        title: t('colEligibility'),
        key: 'eduRequired',
        dataIndex: 'eduRequired',
        width: 140,
        fieldType: 'enum',
        filterOptions: [
          { value: true, label: t('eduBadge') },
          { value: false, label: t('allCustomersBadge') },
        ],
        render: (_v, record) =>
          record.eduRequired ? (
            <Tag color="purple" style={{ margin: 0 }}>
              {t('eduBadge')}
            </Tag>
          ) : (
            <Tag color="cyan" style={{ margin: 0 }}>
              {t('allCustomersBadge')}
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
        title: t('colProgress'),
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
        width: 110,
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
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isEn, t, tCamp, tc],
  )

  return (
    <section
      aria-label={tc('navOverview')}
      data-testid="liesi-overview-page"
      className="ls-report-page"
    >
      <div className="ls-report-toolbar">
        <Space wrap size={8}>
          <Select<string>
            style={{ minWidth: 168 }}
            value={selectedApp}
            onChange={setSelectedApp}
            options={appOptions}
          />
          {pendingRetryRewards > 0 && (
            <Button
              size="small"
              danger
              icon={<WarningOutlined />}
              onClick={() => void navigate('/referrals?tab=rewardLogs')}
            >
              {t('pendingAlert')} ({pendingRetryRewards})
            </Button>
          )}
        </Space>
        <Button
          icon={<ReloadOutlined />}
          loading={overviewQuery.isFetching}
          onClick={() => void overviewQuery.refetch()}
        >
          {tc('refresh')}
        </Button>
      </div>

      {overviewQuery.isError && (
        <Alert
          type="error"
          showIcon
          message={tc('loadFailed')}
          description={
            overviewQuery.error instanceof Error ? overviewQuery.error.message : undefined
          }
          action={
            <Button size="small" onClick={() => void overviewQuery.refetch()}>
              {tc('retry')}
            </Button>
          }
        />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={24} sm={12} lg={6}>
          <Card size="small" className="ls-kpi-card" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiActiveCampaigns')}
              value={activeCampaignCount}
              prefix={<GiftOutlined style={{ color: '#315acb' }} />}
            />
            <div className="ls-kpi-foot">
              <span>
                {t('kpiTotalClaimsSub')} <strong>{totalClaimsCount.toLocaleString()}</strong>
              </span>
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto', fontSize: 12 }}
                onClick={() => void navigate('/campaigns')}
              >
                <ArrowRightOutlined />
              </Button>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card size="small" className="ls-kpi-card" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiRedeemCodes')}
              value={totalCodesRedeemed}
              prefix={<TagsOutlined style={{ color: '#722ed1' }} />}
            />
            <div className="ls-kpi-foot">
              <span>
                {t('kpiRedeemBatchesSub')} <strong>{totalRedeemBatches.toLocaleString()}</strong>
              </span>
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto', fontSize: 12 }}
                onClick={() => void navigate('/redeem-batches')}
              >
                <ArrowRightOutlined />
              </Button>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card size="small" className="ls-kpi-card" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiReferrals')}
              value={totalReferralsQualified}
              suffix={`/ ${totalReferralsBound.toLocaleString()}`}
              prefix={<ShareAltOutlined style={{ color: '#13c2c2' }} />}
            />
            <div className="ls-kpi-foot">
              <span>
                {t('kpiReferralRateSub')}{' '}
                <strong>{formatPercent(totalReferralsQualified, totalReferralsBound)}</strong>
              </span>
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto', fontSize: 12 }}
                onClick={() => void navigate('/referrals')}
              >
                <ArrowRightOutlined />
              </Button>
            </div>
          </Card>
        </Col>

        <Col xs={24} sm={12} lg={6}>
          <Card size="small" className="ls-kpi-card" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiFulfilledRewards')}
              value={fulfilledRewards}
              prefix={<CheckCircleOutlined style={{ color: '#16a34a' }} />}
            />
            <div className="ls-kpi-foot">
              <span>
                {t('kpiFulfillRateSub')}{' '}
                <strong>
                  {formatPercent(fulfilledRewards, fulfilledRewards + pendingRetryRewards)}
                </strong>
              </span>
              {pendingRetryRewards > 0 ? (
                <Tag
                  color="warning"
                  style={{ margin: 0, cursor: 'pointer' }}
                  onClick={() => void navigate('/referrals?tab=rewardLogs')}
                >
                  {t('kpiPendingRetrySub')} {pendingRetryRewards}
                </Tag>
              ) : (
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto', fontSize: 12 }}
                  onClick={() => void navigate('/referrals?tab=rewardLogs')}
                >
                  <ArrowRightOutlined />
                </Button>
              )}
            </div>
          </Card>
        </Col>
      </Row>

      <Row gutter={[12, 12]}>
        <Col xs={24} lg={11}>
          <Card
            size="small"
            title={t('chartBreakdownTitle')}
            loading={overviewQuery.isLoading}
            extra={
              <Segmented<BreakdownDimension>
                size="small"
                value={dimension}
                onChange={setDimension}
                options={[
                  { label: t('dimChannels'), value: 'channels' },
                  { label: t('dimEligibility'), value: 'eligibility' },
                  { label: t('dimFulfillment'), value: 'fulfillment' },
                ]}
              />
            }
          >
            <SvgDonutBreakdown
              ariaLabel={t('chartBreakdownTitle')}
              centerLabel={breakdownConfig.centerLabel}
              centerValue={breakdownConfig.centerValue}
              slices={breakdownConfig.slices}
              noDataLabel={tc('noData')}
            />
          </Card>
        </Col>

        <Col xs={24} lg={13}>
          <Card
            size="small"
            title={t('quotaRankTitle')}
            loading={overviewQuery.isLoading}
            extra={
              <Button
                type="link"
                size="small"
                style={{ padding: 0 }}
                onClick={() => void navigate('/campaigns')}
              >
                {t('viewAll')}
              </Button>
            }
          >
            {topQuotaCampaigns.length === 0 ? (
              <div style={{ height: 184, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tc('noData')} />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {topQuotaCampaigns.map((item) => {
                  const pct =
                    item.maxClaims > 0
                      ? Math.min(100, Math.round((item.claimedCount * 100) / item.maxClaims))
                      : 0
                  return (
                    <div key={item.id} className="ls-quota-item">
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <Space size={6} style={{ minWidth: 0, overflow: 'hidden' }}>
                          <Typography.Text code strong style={{ margin: 0 }}>
                            {item.campaignCode}
                          </Typography.Text>
                          <WorkspaceEllipsisText
                            value={isEn ? item.nameEn : item.nameZh}
                            maxWidth={210}
                          />
                        </Space>
                        <span className="ls-inline-progress-text">
                          {item.claimedCount.toLocaleString()} / {item.maxClaims.toLocaleString()}
                        </span>
                      </div>
                      <Progress
                        percent={pct}
                        size="small"
                        showInfo={false}
                        strokeColor={item.status === 'ACTIVE' ? '#315acb' : '#94a3b8'}
                        style={{ margin: 0 }}
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Card
        size="small"
        title={t('campaignTableTitle')}
        styles={{ body: { padding: 0 } }}
        extra={
          <Button
            type="link"
            size="small"
            style={{ padding: 0 }}
            onClick={() => void navigate('/campaigns')}
          >
            {t('viewAll')}
          </Button>
        }
      >
        <WorkspaceTable<AdminCampaign>
          rowKey="id"
          selectable={false}
          loading={overviewQuery.isLoading}
          dataSource={[...campaigns]}
          columns={columns}
          locale={{ emptyText: tc('noData') }}
          scrollCacheKey="liesi-overview-campaigns"
        />
      </Card>
    </section>
  )
}
