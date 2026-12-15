import {
  createPublicOAuthClient,
  relayPublicOAuthPopupCode,
  type PublicOAuthClient,
  type PublicOAuthIdentity,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { readRuntimeOAuthConfig } from '../runtimeConfig'

const PLATFORM_KEY = 'liesi'
export const TIANQUAN_TOKEN_KEY = 'stellar.tianquan.access_token'
const SESSION_HINT_KEY = 'stellar.tianquan.session_active'

interface HostAuthBridge {
  readonly getAccessToken: () => string | null
  readonly ensureFreshAccessToken: (signal?: AbortSignal) => Promise<string | null>
  readonly getTenantCode: () => string
}

interface HostBridgeWindow extends Window {
  __STELLAR_TIANQUAN_AUTH__?: HostAuthBridge
  __WUJIE_RAW_WINDOW__?: HostBridgeWindow
}

export const LOGIN_CALLBACK = '/auth/oidc/callback/:registrationId'
export const POPUP_CALLBACK = '/auth/oidc/popup/:registrationId'

export interface LiesiSessionProfile {
  readonly tenantId: string
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly username: string
  readonly displayName: string
  readonly subscribedApps: readonly string[]
  readonly actionCodes: readonly string[]
}

let cachedOAuthClient: PublicOAuthClient | null | undefined
let memAccessToken: string | null = null
let memExpiresAtMs: number | null = null

export function isEmbeddedInPortal(): boolean {
  return window.__POWERED_BY_WUJIE__ === true || window.$wujie?.props?.embedded === true
}

function decodeJwtExpMs(token: string): number | null {
  const segs = token.split('.')
  if (segs.length !== 3) return null
  try {
    const b64 = segs[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const parsed = JSON.parse(atob(padded)) as { exp?: unknown }
    return typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp * 1000 : null
  } catch {
    return null
  }
}

function resolveHostBridge(): HostAuthBridge | null {
  if (typeof window === 'undefined') return null
  const win = window as HostBridgeWindow
  if (win.__STELLAR_TIANQUAN_AUTH__) return win.__STELLAR_TIANQUAN_AUTH__
  try {
    if (win.parent && win.parent !== window) {
      const parentBridge = (win.parent as HostBridgeWindow).__STELLAR_TIANQUAN_AUTH__
      if (parentBridge) return parentBridge
    }
  } catch {
    // ignore cross-origin restrictions
  }
  try {
    const rawParent = win.__WUJIE_RAW_WINDOW__?.parent as HostBridgeWindow | undefined
    if (rawParent?.__STELLAR_TIANQUAN_AUTH__) return rawParent.__STELLAR_TIANQUAN_AUTH__
  } catch {
    // ignore sandbox boundary
  }
  return null
}

function cacheToken(token: string, expiresInSec?: number): void {
  memAccessToken = token
  memExpiresAtMs =
    decodeJwtExpMs(token) ??
    (typeof expiresInSec === 'number' && expiresInSec > 0 ? Date.now() + expiresInSec * 1000 : null)
  try {
    localStorage.setItem(SESSION_HINT_KEY, '1')
  } catch {
    // ignore storage errors
  }
}

export function readTianquanAccessToken(): string | null {
  const bridge = resolveHostBridge()
  if (bridge) {
    const hostToken = bridge.getAccessToken()
    if (hostToken && hostToken.trim()) return hostToken.trim()
  }
  try {
    const own = localStorage.getItem(TIANQUAN_TOKEN_KEY)
    if (own && own.trim()) {
      cacheToken(own.trim())
      return memAccessToken
    }
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      const parentToken = window.parent.localStorage.getItem(TIANQUAN_TOKEN_KEY)
      if (parentToken && parentToken.trim()) {
        cacheToken(parentToken.trim())
        return memAccessToken
      }
    }
  } catch {
    // ignore
  }
  return memAccessToken
}

export async function ensureTianquanAccessToken(signal?: AbortSignal): Promise<string | null> {
  const bridge = resolveHostBridge()
  if (bridge) {
    const fresh = await bridge.ensureFreshAccessToken(signal)
    if (fresh) return fresh
  }
  const current = readTianquanAccessToken()
  if (current && (!memExpiresAtMs || memExpiresAtMs - Date.now() > 30_000)) {
    return current
  }
  if (isEmbeddedInPortal()) return current
  let hasHint = Boolean(current)
  if (!hasHint) {
    try {
      hasHint = localStorage.getItem(SESSION_HINT_KEY) === '1'
    } catch {
      hasHint = false
    }
  }
  if (!hasHint) return null
  try {
    const resp = await globalThis.fetch('/tianquan/api/v1/tianquan/auth/refresh', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'X-Tianquan-Requested-By': 'stellar-web',
      },
      signal,
    })
    if (!resp.ok) return null
    const json = (await resp.json()) as {
      success?: boolean
      data?: { accessToken?: string; expiresIn?: number }
    }
    const nextToken = json.data?.accessToken?.trim()
    if (!json.success || !nextToken) return null
    cacheToken(nextToken, json.data?.expiresIn)
    return nextToken
  } catch {
    return current
  }
}

export async function loadLiesiSessionProfile(
  signal?: AbortSignal,
): Promise<LiesiSessionProfile | null> {
  const token = await ensureTianquanAccessToken(signal)
  if (!token) return null
  const resp = await globalThis.fetch('/tianquan/api/v1/tianquan/me/permissions', {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    credentials: 'same-origin',
    signal,
  })
  if (!resp.ok) return null
  const json = (await resp.json()) as {
    success?: boolean
    data?: {
      tenantId?: number
      tenantCode?: string
      superAdmin?: boolean
      username?: string
      realName?: string
      subscribedApps?: string[]
      actions?: string[]
      permissions?: string[]
    }
  }
  const me = json.data
  if (!json.success || !me || !me.tenantId) return null
  const subscribedApps = Array.isArray(me.subscribedApps) ? me.subscribedApps : []
  const superAdmin = Boolean(me.superAdmin)
  if (!superAdmin && subscribedApps.length > 0 && !subscribedApps.includes(PLATFORM_KEY)) {
    return null
  }
  const rawActions = Array.isArray(me.actions)
    ? me.actions
    : Array.isArray(me.permissions)
      ? me.permissions
      : ['liesi:campaign:write', 'liesi:redeem:write']
  return {
    tenantId: String(me.tenantId),
    tenantCode: (me.tenantCode || '').trim(),
    superAdmin,
    username: (me.username || 'admin').trim(),
    displayName: (me.realName || me.username || '运营管理员').trim(),
    subscribedApps,
    actionCodes: rawActions,
  }
}

export function getOAuthClient(): PublicOAuthClient | null {
  if (cachedOAuthClient !== undefined) return cachedOAuthClient
  const config = readRuntimeOAuthConfig()
  if (!config || !Array.isArray(config.registrations) || config.registrations.length === 0) {
    cachedOAuthClient = null
    return null
  }
  const usePortalSession = Boolean(
    config.embeddedOrigin && isEmbeddedInPortal() && window.origin === config.embeddedOrigin,
  )
  const registrations = config.registrations.map((reg) => {
    const { embeddedPopupRedirectUri, ...baseReg } = reg
    if (usePortalSession && embeddedPopupRedirectUri && config.embeddedOrigin) {
      return {
        ...baseReg,
        redirectUri: `${config.embeddedOrigin}/auth/oidc/child-callback/${PLATFORM_KEY}/${encodeURIComponent(reg.id)}`,
        popupRedirectUri: embeddedPopupRedirectUri,
      }
    }
    return baseReg
  })
  try {
    cachedOAuthClient = createPublicOAuthClient({
      activeResource: config.activeResource,
      registrations,
      fetch: (...args) => globalThis.fetch(...args),
      replaceLocation: (url) => window.history.replaceState(window.history.state, '', url),
    })
  } catch {
    cachedOAuthClient = null
  }
  return cachedOAuthClient
}

export async function restoreAuthSession(): Promise<PublicOAuthIdentity | null> {
  const client = getOAuthClient()
  if (!client) return null
  const existing = client.identity()
  if (existing) return existing
  try {
    return await client.authorizeSilently()
  } catch {
    return null
  }
}

export async function buildAuthHeaders(signal?: AbortSignal): Promise<Record<string, string>> {
  const token = await ensureTianquanAccessToken(signal)
  if (token) {
    return { Authorization: `Bearer ${token}` }
  }
  const client = getOAuthClient()
  if (!client) return {}
  try {
    const authority = client.authority()
    if (authority.beforeRequest) {
      await authority.beforeRequest(signal ?? new AbortController().signal)
    }
    if (client.identity()) {
      const authHeader = authority.authorizationHeader()
      if (authHeader) {
        return { Authorization: authHeader }
      }
    }
  } catch {
    // local dev fallback
  }
  return {}
}

export function relayPopupCallback(registrationId: string): void {
  const config = readRuntimeOAuthConfig()
  const reg = config?.registrations.find((item) => item.id === registrationId)
  const redirectUri = reg?.popupRedirectUri ?? `${window.location.origin}${window.location.pathname}`
  relayPublicOAuthPopupCode(redirectUri, window)
}

export function clearCachedLiesiAuthForTests(): void {
  memAccessToken = null
  memExpiresAtMs = null
  cachedOAuthClient = undefined
}
