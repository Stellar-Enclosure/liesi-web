import {
  validateRelativeRoutePath,
  type AppPageDescriptor,
} from '@stellar-enclosure/stellar-enclosure-web-shared'

export const LIESI_APP_ID = 'liesi'

export interface LiesiRouteDefinition {
  readonly pageId: string
  readonly pattern: string
  readonly labelZh: string
  readonly labelEn: string
  readonly queryKeys?: readonly string[]
}

export const liesiWorkbenchRoutes: readonly LiesiRouteDefinition[] = [
  {
    pageId: 'liesi.page.overview',
    pattern: '/overview',
    labelZh: '营销转化概览',
    labelEn: 'Growth Overview',
  },
  {
    pageId: 'liesi.page.campaigns',
    pattern: '/campaigns',
    labelZh: '营销活动管理',
    labelEn: 'Marketing Campaigns',
  },
  {
    pageId: 'liesi.page.redeemBatches',
    pattern: '/redeem-batches',
    labelZh: '兑换码批次与核销',
    labelEn: 'Redeem Code Batches',
  },
  {
    pageId: 'liesi.page.referrals',
    pattern: '/referrals',
    labelZh: '邀请裂变与奖励日志',
    labelEn: 'Referrals & Reward Logs',
    queryKeys: ['tab'],
  },
]

export function normalizeLiesiTargetPath(rawPath: string): string {
  if (rawPath === '/' || rawPath === '/workbench') {
    return '/overview'
  }
  return rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath
}

export function matchLiesiRoute(rawPath: string): LiesiRouteDefinition | null {
  if (!validateRelativeRoutePath(rawPath)) return null
  const normalized = normalizeLiesiTargetPath(rawPath)
  return liesiWorkbenchRoutes.find((r) => r.pattern === normalized) ?? null
}

export function buildLiesiCatalogPages(isEn = false): readonly AppPageDescriptor[] {
  return liesiWorkbenchRoutes.map((route) => ({
    pageId: route.pageId,
    pattern: route.pattern,
    label: isEn ? route.labelEn : route.labelZh,
    identityParams: [],
    queryKeys: route.queryKeys ?? [],
  }))
}
