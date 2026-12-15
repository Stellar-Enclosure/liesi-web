import type {
  PublicOAuthRegistration,
  WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'

export interface LiesiRegistration extends PublicOAuthRegistration {
  readonly embeddedPopupRedirectUri?: string
}

export interface LiesiOAuthConfig {
  readonly webOrigin: string
  readonly embeddedOrigin?: string
  readonly resource: string
  readonly apiBaseUrl: string
  readonly activeResource: string
  readonly registrations: readonly LiesiRegistration[]
}

export interface TianshuLocaleHost {
  readonly getPreferredLocale: () => string | undefined
  readonly connect: (options: {
    readonly locale: string
    readonly locales: readonly string[]
    readonly changeLocale: (locale: string) => Promise<boolean>
  }) => () => void
}

declare global {
  interface Window {
    __STELLAR_CONFIG__?: {
      readonly oauthConfig?: LiesiOAuthConfig | string
      readonly apiBaseUrl?: string
    }
    __POWERED_BY_WUJIE__?: boolean
    $wujie?: {
      props?: {
        embedded?: boolean
        workbenchHost?: WorkbenchHost
        tianshuLocaleHost?: TianshuLocaleHost
      }
    }
  }
}

export function readRuntimeOAuthConfig(): LiesiOAuthConfig | undefined {
  const configured = window.__STELLAR_CONFIG__?.oauthConfig
  if (!configured) return undefined
  if (typeof configured === 'string') {
    const trimmed = configured.trim()
    if (!trimmed) return undefined
    return JSON.parse(trimmed) as LiesiOAuthConfig
  }
  return configured
}

export function readLiesiApiPrefix(): string {
  const explicit = window.__STELLAR_CONFIG__?.apiBaseUrl
  if (explicit && explicit.trim()) {
    return explicit.trim().replace(/\/$/, '')
  }
  return '/liesi'
}
