import { I18nProvider, type WorkbenchHost } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { clearCachedLiesiAuthForTests, TIANQUAN_TOKEN_KEY } from './auth/liesiAuth'
import {
  applyStoredLocale,
  resetMergedRemoteLocaleCacheForTests,
  setupLiesiI18n,
} from './i18n/locale'
import type { TianshuLocaleHost } from './runtimeConfig'
import { buildLiesiCatalogPages } from './workbench/routes'

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

const sampleCampaigns = [
  {
    id: 1,
    tenantId: 1,
    appCode: 'smart-reader',
    campaignCode: 'SR_WELCOME_2026',
    nameZh: '首发新客启航礼',
    nameEn: 'Launch Welcome Pack',
    campaignType: 'NEW_USER_GIFT',
    eduRequired: false,
    rewardPlanCode: 'PRO_MONTHLY',
    rewardDays: 7,
    rewardAiCredits: 200,
    maxClaims: 100000,
    claimedCount: 128,
    startAt: '2026-01-01T00:00:00Z',
    endAt: null,
    status: 'ACTIVE',
    descriptionZh: '新注册用户领取 7 天会员与 200 AI 点数',
    descriptionEn: 'Claim 7 days of Pro membership plus 200 AI credits',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 2,
    tenantId: 1,
    appCode: 'smart-reader',
    campaignCode: 'SR_EDU_SCHOLAR_2026',
    nameZh: '高校学术先锋计划',
    nameEn: 'Academic Scholar Grant',
    campaignType: 'EDU_SCHOLAR_GIFT',
    eduRequired: true,
    rewardPlanCode: 'SCHOLAR',
    rewardDays: 30,
    rewardAiCredits: 500,
    maxClaims: 100000,
    claimedCount: 64,
    startAt: '2026-01-01T00:00:00Z',
    endAt: null,
    status: 'ACTIVE',
    descriptionZh: '完成高校邮箱认证领取 30 天学术版与 500 AI 点数',
    descriptionEn: 'Verified .edu researchers receive 30 days of Scholar Edition and 500 AI credits',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
]

const sampleBatches = [
  {
    id: 1,
    tenantId: 1,
    appCode: 'smart-reader',
    batchCode: 'BATCH_SR_LAUNCH_2026',
    titleZh: '2026 公测通用兑换码',
    titleEn: '2026 Public Beta Promo',
    codeMode: 'PUBLIC_PROMO',
    rewardPlanCode: 'PRO_MONTHLY',
    rewardDays: 14,
    rewardAiCredits: 300,
    totalCodes: 1,
    maxUsesPerCode: 5000,
    redeemedCount: 42,
    expiresAt: null,
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00Z',
  },
]

describe('Liesi Web Workbench, WorkspaceList/WorkspaceTable UI, and Tianshu i18n', () => {
  beforeAll(async () => {
    await setupLiesiI18n()
  })

  beforeEach(() => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    localStorage.clear()
    clearCachedLiesiAuthForTests()
    resetMergedRemoteLocaleCacheForTests()
    applyStoredLocale('zh-CN')
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    localStorage.clear()
    delete window.$wujie
  })

  it('publishes all 4 localized workbench pages for liesi', () => {
    const zhPages = buildLiesiCatalogPages(false)
    const enPages = buildLiesiCatalogPages(true)

    expect(zhPages.map((p) => p.pattern)).toEqual([
      '/overview',
      '/campaigns',
      '/redeem-batches',
      '/referrals',
    ])
    expect(zhPages[0]?.label).toBe('营销转化概览')
    expect(enPages[0]?.label).toBe('Growth Overview')
    expect(enPages[2]?.label).toBe('Redeem Code Batches')
  })

  it('connects workbenchHost & tianshuLocaleHost, renders WorkspaceList/WorkspaceTable across pages without redundant intros, and handles filtering, drawers, and retry actions', async () => {
    localStorage.setItem(TIANQUAN_TOKEN_KEY, 'test-liesi-staff-token')

    let attachedPort: {
      version: string
      present: (presentation: unknown) => Promise<{ ok: boolean; code?: string }>
    } | null = null
    let hostChangeLocale: ((locale: string) => Promise<boolean>) | null = null

    const reportCatalog = vi.fn((): { readonly ok: true } => ({ ok: true }))
    const workbenchHost: WorkbenchHost = {
      attach: (port) => {
        attachedPort = port as unknown as typeof attachedPort
        return { ok: true }
      },
      reportCatalog,
      requestNavigation: vi.fn((): { readonly ok: true } => ({ ok: true })),
    }

    const tianshuLocaleHost: TianshuLocaleHost = {
      getPreferredLocale: () => 'zh-CN',
      connect: (opts) => {
        hostChangeLocale = opts.changeLocale
        return () => {
          hostChangeLocale = null
        }
      },
    }

    window.$wujie = {
      props: {
        embedded: true,
        workbenchHost,
        tianshuLocaleHost,
      },
    }

    const observedAcceptLanguages: string[] = []
    const observedCalls: { url: string; method: string }[] = []

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        const method = init?.method ?? 'GET'
        observedCalls.push({ url, method })
        const headers = (init?.headers ?? {}) as Record<string, string>
        if (url.includes('/api/v1/liesi/admin/') && headers['Accept-Language']) {
          observedAcceptLanguages.push(headers['Accept-Language'])
        }

        if (url.includes('/me/permissions')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: {
                tenantId: 1,
                tenantCode: 'control',
                superAdmin: true,
                username: 'liesi-ops',
                realName: '天市运营官',
                subscribedApps: ['liesi'],
                actions: ['liesi:campaign:write', 'liesi:redeem:write'],
              },
            }),
          )
        }
        if (url.includes('/tianshu/api/v1/tianshu/i18n/public/bundle')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: {
                pageCode: 'tianshu.auth',
                messages: { 'common.retry': '重试' },
              },
            }),
          )
        }
        if (url.endsWith('/api/v1/liesi/admin/overview')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              code: 200,
              message: 'OK',
              data: {
                activeCampaigns: 2,
                totalCampaignClaims: 192,
                totalRedeemBatches: 1,
                totalCodesRedeemed: 42,
                totalReferralsBound: 35,
                totalReferralsQualified: 21,
                fulfilledRewardsCount: 254,
                pendingRetryRewardsCount: 1,
                launchCampaigns: sampleCampaigns,
              },
            }),
          )
        }
        if (url.endsWith('/api/v1/liesi/admin/campaigns') && method === 'GET') {
          return Promise.resolve(
            jsonResponse({ success: true, code: 200, message: 'OK', data: sampleCampaigns }),
          )
        }
        if (url.includes('/api/v1/liesi/admin/campaigns/') && method === 'PATCH') {
          return Promise.resolve(
            jsonResponse({
              success: true,
              code: 200,
              message: 'OK',
              data: { ...sampleCampaigns[0], status: 'PAUSED' },
            }),
          )
        }
        if (url.endsWith('/api/v1/liesi/admin/redeem-batches') && method === 'GET') {
          return Promise.resolve(
            jsonResponse({ success: true, code: 200, message: 'OK', data: sampleBatches }),
          )
        }
        if (url.endsWith('/api/v1/liesi/admin/redeem-batches/1/codes')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              code: 200,
              message: 'OK',
              data: [
                {
                  id: 1,
                  batchId: 1,
                  code: 'SMARTREADER2026',
                  maxUses: 5000,
                  usedCount: 42,
                  status: 'ACTIVE',
                  createdAt: '2026-01-01T00:00:00Z',
                },
              ],
            }),
          )
        }
        if (url.endsWith('/api/v1/liesi/admin/referrals')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              code: 200,
              message: 'OK',
              data: [
                {
                  id: 100001,
                  tenantId: 1,
                  appCode: 'smart-reader',
                  inviterCustomerId: 4001,
                  inviteeCustomerId: 4002,
                  inviteCode: 'SR8K2M9Q',
                  inviteeDeviceId: 'dev-mac-01',
                  status: 'QUALIFIED',
                  boundAt: '2026-03-01T00:00:00Z',
                  qualifiedAt: '2026-03-01T00:10:00Z',
                },
              ],
            }),
          )
        }
        if (url.endsWith('/api/v1/liesi/admin/reward-logs')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              code: 200,
              message: 'OK',
              data: [
                {
                  id: 100005,
                  tenantId: 1,
                  customerId: 4001,
                  appCode: 'smart-reader',
                  sourceType: 'REFERRAL_INVITER',
                  sourceRef: 'SR8K2M9Q:invitee:4002',
                  idempotencyKey: 'liesi:ref:inviter:1:100001',
                  rewardPlanCode: 'PRO_MONTHLY',
                  rewardDays: 7,
                  rewardAiCredits: 200,
                  fulfillmentStatus: 'PENDING_RETRY',
                  detailMessage: 'bodu timeout',
                  createdAt: '2026-03-01T00:10:00Z',
                },
              ],
            }),
          )
        }
        if (url.endsWith('/api/v1/liesi/admin/reward-logs/100005/retry') && method === 'POST') {
          return Promise.resolve(
            jsonResponse({
              success: true,
              code: 200,
              message: 'OK',
              data: {
                id: 100005,
                tenantId: 1,
                customerId: 4001,
                appCode: 'smart-reader',
                sourceType: 'REFERRAL_INVITER',
                sourceRef: 'SR8K2M9Q:invitee:4002',
                idempotencyKey: 'liesi:ref:inviter:1:100001',
                rewardPlanCode: 'PRO_MONTHLY',
                rewardDays: 7,
                rewardAiCredits: 200,
                fulfillmentStatus: 'FULFILLED',
                detailMessage: 'Fulfilled via bodu-service',
                createdAt: '2026-03-01T00:10:00Z',
              },
            }),
          )
        }
        return Promise.resolve(jsonResponse({ success: true, code: 200, message: 'OK', data: [] }))
      }),
    )

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <I18nProvider>
        <AntdApp>
          <QueryClientProvider client={queryClient}>
            <App />
          </QueryClientProvider>
        </AntdApp>
      </I18nProvider>,
    )

    await waitFor(() => {
      expect(attachedPort?.version).toBe('workbench-1')
      expect(reportCatalog).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'ready' }),
      )
    })

    // 1. Present /workbench alias -> renders /overview in zh-CN without redundant header prose
    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 1,
        tabKey: '["liesi","workbench"]',
        target: { path: '/workbench', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    expect(await screen.findByTestId('liesi-overview-page')).toBeInTheDocument()
    expect(await screen.findByText('增长与履约构成')).toBeInTheDocument()
    expect((await screen.findAllByText('首发新客启航礼')).length).toBeGreaterThan(0)
    expect(screen.queryByText('列肆 · 营销增长与权益转化总览')).not.toBeInTheDocument()
    expect(container.querySelector('[data-workspace-table="true"]')).not.toBeNull()
    expect(observedAcceptLanguages).toContain('zh-CN')

    // 2. Switch locale to en-US via Portal tianshuLocaleHost bridge
    await act(async () => {
      await hostChangeLocale?.('en-US')
    })

    expect(await screen.findByText('Growth & Fulfillment Mix')).toBeInTheDocument()
    expect((await screen.findAllByText('Launch Welcome Pack')).length).toBeGreaterThan(0)
    await waitFor(() => {
      expect(observedAcceptLanguages).toContain('en-US')
      expect(
        observedCalls.some((c) =>
          c.url.includes('/tianshu/api/v1/tianshu/i18n/public/bundle?locale=en-US'),
        ),
      ).toBe(true)
    })

    // 3. Navigate to /campaigns -> verify WorkspaceList + WorkspaceTable, search filter, detail drawer, and status toggle
    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 2,
        tabKey: '["liesi","liesi.page.campaigns"]',
        target: { path: '/campaigns', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    const campaignsPage = await screen.findByTestId('liesi-campaigns-page')
    expect(campaignsPage.querySelector('.se-tl-page')).not.toBeNull()
    expect(campaignsPage.querySelector('[data-workspace-table="true"]')).not.toBeNull()
    expect(await screen.findByTestId('edu-badge-SR_EDU_SCHOLAR_2026')).toBeInTheDocument()

    // Filter campaigns via WorkspaceList search bar
    const searchInput = screen.getByPlaceholderText('Code / name / description')
    fireEvent.change(searchInput, { target: { value: 'EDU_SCHOLAR' } })
    fireEvent.click(screen.getByRole('button', { name: /Search/i }))
    await waitFor(() => {
      expect(screen.queryByText('Launch Welcome Pack')).not.toBeInTheDocument()
      expect(screen.getByText('Academic Scholar Grant')).toBeInTheDocument()
    })

    // Reset search filter
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }))
    expect(await screen.findByText('Launch Welcome Pack')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('toggle-campaign-SR_WELCOME_2026'))
    await waitFor(() => {
      expect(
        observedCalls.some(
          (c) => c.url.endsWith('/api/v1/liesi/admin/campaigns/1/status') && c.method === 'PATCH',
        ),
      ).toBe(true)
    })

    // 4. Navigate to /redeem-batches -> verify WorkspaceList + View Codes drawer with WorkspaceTable
    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 3,
        tabKey: '["liesi","liesi.page.redeemBatches"]',
        target: { path: '/redeem-batches', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    const redeemPage = await screen.findByTestId('liesi-redeem-page')
    expect(redeemPage.querySelector('.se-tl-page')).not.toBeNull()
    expect(await screen.findByText('2026 Public Beta Promo')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('view-codes-BATCH_SR_LAUNCH_2026'))
    expect(await screen.findByText('SMARTREADER2026')).toBeInTheDocument()

    // 5. Navigate to /referrals -> verify WorkspaceList, switch to Reward Logs tab, and click Retry
    await act(async () => {
      const res = await attachedPort!.present({
        mode: 'show',
        navigationId: 4,
        tabKey: '["liesi","liesi.page.referrals"]',
        target: { path: '/referrals', search: '' },
        signal: new AbortController().signal,
      })
      expect(res).toEqual({ ok: true })
    })

    const referralsPage = await screen.findByTestId('liesi-referrals-page')
    expect(referralsPage.querySelector('.se-tl-page')).not.toBeNull()
    expect(await screen.findByText('SR8K2M9Q')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Reward Logs/i }))
    expect(await screen.findByText('Inviter Bonus')).toBeInTheDocument()
    const retryBtn = await screen.findByTestId('retry-reward-100005')
    fireEvent.click(retryBtn)

    await waitFor(() => {
      expect(
        observedCalls.some(
          (c) =>
            c.url.endsWith('/api/v1/liesi/admin/reward-logs/100005/retry') && c.method === 'POST',
        ),
      ).toBe(true)
    })
  })

  it('renders standalone EnterpriseLayout with concise branding and toggles locale via header button', async () => {
    window.history.pushState({}, '', '/liesi/overview')
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/api/v1/liesi/admin/overview')) {
          return Promise.resolve(
            jsonResponse({
              success: true,
              code: 200,
              message: 'OK',
              data: {
                activeCampaigns: 2,
                totalCampaignClaims: 10,
                totalRedeemBatches: 1,
                totalCodesRedeemed: 5,
                totalReferralsBound: 3,
                totalReferralsQualified: 2,
                fulfilledRewardsCount: 17,
                pendingRetryRewardsCount: 0,
                launchCampaigns: sampleCampaigns,
              },
            }),
          )
        }
        return Promise.resolve(jsonResponse({ success: true, code: 200, message: 'OK', data: [] }))
      }),
    )

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <I18nProvider>
        <AntdApp>
          <QueryClientProvider client={queryClient}>
            <App />
          </QueryClientProvider>
        </AntdApp>
      </I18nProvider>,
    )

    expect(await screen.findByTestId('liesi-overview-page')).toBeInTheDocument()
    expect(screen.getByText('列肆')).toBeInTheDocument()
    expect(screen.queryByText('列肆 · 营销活动与裂变增长中心')).not.toBeInTheDocument()

    const langBtn = await screen.findByTestId('liesi-lang-toggle')
    expect(langBtn).toHaveTextContent('EN')

    fireEvent.click(langBtn)
    expect(await screen.findByText('Growth & Fulfillment Mix')).toBeInTheDocument()
    expect(screen.getByText('Liesi')).toBeInTheDocument()
    expect(screen.getByTestId('liesi-lang-toggle')).toHaveTextContent('中文')
  })
})
