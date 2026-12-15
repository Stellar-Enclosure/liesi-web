import {
  CheckCircleOutlined,
  GiftOutlined,
  ReloadOutlined,
  ShareAltOutlined,
  TagsOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { useT } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useQuery } from '@tanstack/react-query'
import {
  Alert,
  Button,
  Card,
  Col,
  Progress,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useNavigate } from 'react-router-dom'
import { liesiAdminApi, type AdminCampaign } from '../api/liesiAdminApi'
import { useLiesiLocale } from '../i18n/locale'

export function OverviewPage() {
  const { locale, isEn } = useLiesiLocale()
  const t = useT('liesi.overview')
  const tc = useT('common')
  const navigate = useNavigate()

  const overviewQuery = useQuery({
    queryKey: ['liesi', 'overview', locale],
    queryFn: ({ signal }) => liesiAdminApi.getOverview(locale, signal),
  })

  const campaignsQuery = useQuery({
    queryKey: ['liesi', 'campaigns', locale],
    queryFn: ({ signal }) => liesiAdminApi.listCampaigns(locale, signal),
  })

  const overview = overviewQuery.data
  const campaigns: readonly AdminCampaign[] =
    overview?.launchCampaigns ?? campaignsQuery.data ?? []

  const columns: ColumnsType<AdminCampaign> = [
    {
      title: t('colCampaign'),
      key: 'campaign',
      render: (_, record) => (
        <Space orientation="vertical" size={2}>
          <Typography.Text strong code>
            {record.campaignCode}
          </Typography.Text>
          <Typography.Text>{isEn ? record.nameEn : record.nameZh}</Typography.Text>
        </Space>
      ),
    },
    {
      title: t('colEligibility'),
      key: 'eligibility',
      render: (_, record) =>
        record.eduRequired ? (
          <Tag color="purple">{t('eduBadge')}</Tag>
        ) : (
          <Tag color="cyan">{t('allCustomersBadge')}</Tag>
        ),
    },
    {
      title: t('colReward'),
      key: 'reward',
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
      title: t('colProgress'),
      key: 'progress',
      width: 220,
      render: (_, record) => {
        const pct =
          record.maxClaims > 0
            ? Math.min(100, Math.round((record.claimedCount / record.maxClaims) * 100))
            : 0
        return (
          <Space orientation="vertical" size={0} style={{ width: '100%' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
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
  ]

  return (
    <div data-testid="liesi-overview-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card size="small">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Typography.Title level={4} style={{ margin: 0 }}>
              {t('pageTitle')}
            </Typography.Title>
            <Typography.Text type="secondary">{t('pageSubtitle')}</Typography.Text>
          </div>
          <Space wrap>
            <Button onClick={() => void navigate('/campaigns')}>{t('goCampaigns')}</Button>
            <Button onClick={() => void navigate('/redeem-batches')}>{t('goRedeemBatches')}</Button>
            <Button onClick={() => void navigate('/referrals')}>{t('goReferrals')}</Button>
            <Button
              icon={<ReloadOutlined />}
              loading={overviewQuery.isFetching}
              onClick={() => {
                void overviewQuery.refetch()
                void campaignsQuery.refetch()
              }}
            >
              {tc('refresh')}
            </Button>
          </Space>
        </div>
      </Card>

      {overviewQuery.isError && (
        <Alert
          type="error"
          showIcon
          message={tc('loadFailed')}
          description={overviewQuery.error instanceof Error ? overviewQuery.error.message : undefined}
          action={
            <Button size="small" onClick={() => void overviewQuery.refetch()}>
              {tc('refresh')}
            </Button>
          }
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={5}>
          <Card size="small" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiActiveCampaigns')}
              value={overview?.activeCampaigns ?? 0}
              prefix={<GiftOutlined style={{ color: '#1677ff' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={5}>
          <Card size="small" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiCampaignClaims')}
              value={overview?.totalCampaignClaims ?? 0}
              prefix={<ThunderboltOutlined style={{ color: '#fa8c16' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={5}>
          <Card size="small" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiRedeemCodes')}
              value={overview?.totalCodesRedeemed ?? 0}
              prefix={<TagsOutlined style={{ color: '#722ed1' }} />}
              suffix={
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  ({t('kpiRedeemBatchesSub')}: {overview?.totalRedeemBatches ?? 0})
                </Typography.Text>
              }
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={5}>
          <Card size="small" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiReferrals')}
              value={overview?.totalReferralsBound ?? 0}
              prefix={<ShareAltOutlined style={{ color: '#13c2c2' }} />}
              suffix={`/ ${overview?.totalReferralsQualified ?? 0}`}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={4}>
          <Card size="small" loading={overviewQuery.isLoading}>
            <Statistic
              title={t('kpiFulfilledRewards')}
              value={overview?.fulfilledRewardsCount ?? 0}
              prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
              suffix={
                (overview?.pendingRetryRewardsCount ?? 0) > 0 ? (
                  <Tag color="warning" style={{ marginLeft: 6 }}>
                    {t('kpiPendingRetrySub')}: {overview?.pendingRetryRewardsCount}
                  </Tag>
                ) : undefined
              }
            />
          </Card>
        </Col>
      </Row>

      <Card title={t('launchSectionTitle')} size="small">
        <Table<AdminCampaign>
          rowKey="id"
          size="small"
          pagination={false}
          loading={overviewQuery.isLoading && campaignsQuery.isLoading}
          dataSource={[...campaigns]}
          columns={columns}
        />
      </Card>
    </div>
  )
}
