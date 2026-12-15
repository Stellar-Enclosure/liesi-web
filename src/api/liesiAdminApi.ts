import { buildAuthHeaders } from '../auth/liesiAuth'
import { readStoredLocale, type LiesiLocale } from '../i18n/locale'
import { readLiesiApiPrefix } from '../runtimeConfig'

export interface LiesiApiEnvelope<T> {
  readonly success: boolean
  readonly code: number
  readonly message: string
  readonly data: T
}

export interface AdminCampaign {
  readonly id: number
  readonly tenantId: number
  readonly appCode: string
  readonly campaignCode: string
  readonly nameZh: string
  readonly nameEn: string
  readonly campaignType: 'NEW_USER_GIFT' | 'EDU_SCHOLAR_GIFT' | 'SEASONAL_PROMO' | string
  readonly eduRequired: boolean
  readonly rewardPlanCode: string
  readonly rewardDays: number
  readonly rewardAiCredits: number
  readonly maxClaims: number
  readonly claimedCount: number
  readonly startAt: string | null
  readonly endAt: string | null
  readonly status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED' | string
  readonly descriptionZh: string
  readonly descriptionEn: string
  readonly createdAt: string
  readonly updatedAt: string
}

export interface AdminOverview {
  readonly activeCampaigns: number
  readonly totalCampaignClaims: number
  readonly totalRedeemBatches: number
  readonly totalCodesRedeemed: number
  readonly totalReferralsBound: number
  readonly totalReferralsQualified: number
  readonly fulfilledRewardsCount: number
  readonly pendingRetryRewardsCount: number
  readonly launchCampaigns?: readonly AdminCampaign[]
}

export interface SaveCampaignPayload {
  readonly appCode: string
  readonly campaignCode: string
  readonly nameZh: string
  readonly nameEn: string
  readonly campaignType: string
  readonly eduRequired: boolean
  readonly rewardPlanCode: string
  readonly rewardDays: number
  readonly rewardAiCredits: number
  readonly maxClaims: number
  readonly status?: string
  readonly descriptionZh: string
  readonly descriptionEn: string
}

export interface AdminRedeemBatch {
  readonly id: number
  readonly tenantId: number
  readonly appCode: string
  readonly batchCode: string
  readonly titleZh: string
  readonly titleEn: string
  readonly codeMode: 'SINGLE_USE' | 'PUBLIC_PROMO' | string
  readonly rewardPlanCode: string
  readonly rewardDays: number
  readonly rewardAiCredits: number
  readonly totalCodes: number
  readonly maxUsesPerCode: number
  readonly redeemedCount: number
  readonly expiresAt: string | null
  readonly status: 'ACTIVE' | 'PAUSED' | string
  readonly createdAt: string
}

export interface CreateRedeemBatchPayload {
  readonly appCode: string
  readonly batchCode: string
  readonly titleZh: string
  readonly titleEn: string
  readonly codeMode: 'SINGLE_USE' | 'PUBLIC_PROMO'
  readonly rewardPlanCode: string
  readonly rewardDays: number
  readonly rewardAiCredits: number
  readonly count?: number
  readonly promoCode?: string
  readonly maxUses?: number
}

export interface AdminRedeemCode {
  readonly id: number
  readonly batchId: number
  readonly code: string
  readonly maxUses: number
  readonly usedCount: number
  readonly status: string
  readonly createdAt: string
}

export interface AdminReferralRelation {
  readonly id: number
  readonly tenantId: number
  readonly appCode: string
  readonly inviterCustomerId: number
  readonly inviteeCustomerId: number
  readonly inviteCode: string
  readonly inviteeDeviceId: string
  readonly status: 'BOUND' | 'QUALIFIED' | string
  readonly boundAt: string
  readonly qualifiedAt: string | null
}

export interface AdminRewardLog {
  readonly id: number
  readonly tenantId: number
  readonly customerId: number
  readonly appCode: string
  readonly sourceType: string
  readonly sourceRef: string
  readonly idempotencyKey: string
  readonly rewardPlanCode: string
  readonly rewardDays: number
  readonly rewardAiCredits: number
  readonly fulfillmentStatus: 'FULFILLED' | 'PENDING_RETRY' | string
  readonly detailMessage: string
  readonly createdAt: string
}

export class LiesiHttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'LiesiHttpError'
    this.status = status
  }
}

async function requestAdminApi<T>(
  path: string,
  options: {
    readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH'
    readonly body?: unknown
    readonly locale?: LiesiLocale
    readonly signal?: AbortSignal
  } = {},
): Promise<T> {
  const locale = options.locale ?? readStoredLocale()
  const authHeaders = await buildAuthHeaders(options.signal)
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': locale,
    ...authHeaders,
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  const url = `${readLiesiApiPrefix()}/api/v1/liesi/admin${path}`
  const resp = await globalThis.fetch(url, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'same-origin',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  })
  const text = await resp.text()
  let parsed: LiesiApiEnvelope<T> | null = null
  if (text) {
    try {
      parsed = JSON.parse(text) as LiesiApiEnvelope<T>
    } catch {
      parsed = null
    }
  }
  if (!resp.ok || (parsed && !parsed.success)) {
    throw new LiesiHttpError(
      resp.status,
      parsed?.message || `HTTP ${resp.status}`,
    )
  }
  if (!parsed) {
    throw new LiesiHttpError(500, 'Invalid JSON response from liesi-service')
  }
  return parsed.data
}

export const liesiAdminApi = {
  getOverview: (locale?: LiesiLocale, signal?: AbortSignal) =>
    requestAdminApi<AdminOverview>('/overview', { locale, signal }),

  listCampaigns: (locale?: LiesiLocale, signal?: AbortSignal) =>
    requestAdminApi<readonly AdminCampaign[]>('/campaigns', { locale, signal }),

  createCampaign: (payload: SaveCampaignPayload, locale?: LiesiLocale) =>
    requestAdminApi<AdminCampaign>('/campaigns', { method: 'POST', body: payload, locale }),

  updateCampaign: (id: number, payload: SaveCampaignPayload, locale?: LiesiLocale) =>
    requestAdminApi<AdminCampaign>(`/campaigns/${id}`, { method: 'PUT', body: payload, locale }),

  updateCampaignStatus: (id: number, status: string, locale?: LiesiLocale) =>
    requestAdminApi<AdminCampaign>(`/campaigns/${id}/status`, {
      method: 'PATCH',
      body: { status },
      locale,
    }),

  listRedeemBatches: (locale?: LiesiLocale, signal?: AbortSignal) =>
    requestAdminApi<readonly AdminRedeemBatch[]>('/redeem-batches', { locale, signal }),

  createRedeemBatch: (payload: CreateRedeemBatchPayload, locale?: LiesiLocale) =>
    requestAdminApi<AdminRedeemBatch>('/redeem-batches', {
      method: 'POST',
      body: payload,
      locale,
    }),

  listRedeemBatchCodes: (batchId: number, locale?: LiesiLocale, signal?: AbortSignal) =>
    requestAdminApi<readonly AdminRedeemCode[]>(`/redeem-batches/${batchId}/codes`, {
      locale,
      signal,
    }),

  updateRedeemBatchStatus: (batchId: number, status: string, locale?: LiesiLocale) =>
    requestAdminApi<AdminRedeemBatch>(`/redeem-batches/${batchId}/status`, {
      method: 'PATCH',
      body: { status },
      locale,
    }),

  listReferrals: (locale?: LiesiLocale, signal?: AbortSignal) =>
    requestAdminApi<readonly AdminReferralRelation[]>('/referrals', { locale, signal }),

  listRewardLogs: (locale?: LiesiLocale, signal?: AbortSignal) =>
    requestAdminApi<readonly AdminRewardLog[]>('/reward-logs', { locale, signal }),

  retryRewardLog: (id: number, locale?: LiesiLocale) =>
    requestAdminApi<AdminRewardLog>(`/reward-logs/${id}/retry`, { method: 'POST', locale }),
}

export function formatUtcTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
}
