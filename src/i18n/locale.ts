import { changeLanguage, initI18n } from '@stellar-enclosure/stellar-enclosure-web-shared'
import i18next from 'i18next'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { TianshuLocaleHost } from '../runtimeConfig'
import { LIESI_I18N_RESOURCES } from './catalogs'

export type LiesiLocale = 'zh-CN' | 'en-US'

export const LOCALE_STORAGE_KEY = 'stellar.portal.tianshu.locale'
export const LOCALE_CHANGE_EVENT = 'stellar:locale-change'
const SUPPORTED_LOCALES: readonly LiesiLocale[] = ['zh-CN', 'en-US']

export function normalizeLiesiLocale(raw: unknown): LiesiLocale {
  return typeof raw === 'string' && raw.trim().toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

export function getPortalTianshuLocaleHost(): TianshuLocaleHost | undefined {
  if (typeof window === 'undefined') return undefined
  return window.$wujie?.props?.tianshuLocaleHost
}

export function readStoredLocale(): LiesiLocale {
  try {
    const own = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (own) return normalizeLiesiLocale(own)
  } catch {
    // ignore storage restrictions
  }
  const hostPreferred = getPortalTianshuLocaleHost()?.getPreferredLocale()
  if (hostPreferred) {
    return normalizeLiesiLocale(hostPreferred)
  }
  try {
    if (window.parent && window.parent !== window) {
      const parentVal = window.parent.localStorage.getItem(LOCALE_STORAGE_KEY)
      if (parentVal) return normalizeLiesiLocale(parentVal)
    }
  } catch {
    // ignore cross-origin parent
  }
  return 'zh-CN'
}

let activeLocale: LiesiLocale = 'zh-CN'
const subscribers = new Set<() => void>()

function setActiveLocaleInternal(next: LiesiLocale): void {
  const normalized = normalizeLiesiLocale(next)
  const changed = activeLocale !== normalized
  activeLocale = normalized
  void changeLanguage(normalized)
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized
  }
  if (changed) {
    for (const fn of subscribers) {
      fn()
    }
  }
}

function subscribeLocale(listener: () => void): () => void {
  subscribers.add(listener)
  return () => {
    subscribers.delete(listener)
  }
}

function getLocaleSnapshot(): LiesiLocale {
  return activeLocale
}

export function setupLiesiI18n(): Promise<void> {
  activeLocale = readStoredLocale()
  return initI18n({
    defaultNS: 'common',
    lng: activeLocale,
    resources: LIESI_I18N_RESOURCES,
  })
}

const mergedRemoteLocales = new Set<string>()

export async function tryMergeRemoteTianshuBundle(
  locale: LiesiLocale,
  signal?: AbortSignal,
): Promise<void> {
  if (mergedRemoteLocales.has(locale)) return
  try {
    const resp = await globalThis.fetch(
      `/tianshu/api/v1/tianshu/i18n/public/bundle?locale=${encodeURIComponent(locale)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Accept-Language': locale,
        },
        credentials: 'same-origin',
        signal,
      },
    )
    if (!resp.ok) return
    const payload: unknown = await resp.json()
    if (!payload || typeof payload !== 'object') return
    const record = payload as Record<string, unknown>
    const bundleRoot =
      record.data && typeof record.data === 'object'
        ? (record.data as Record<string, unknown>)
        : record
    const targetNs =
      typeof bundleRoot.pageCode === 'string' && bundleRoot.pageCode.trim()
        ? bundleRoot.pageCode.trim()
        : typeof bundleRoot.namespace === 'string' && bundleRoot.namespace.trim()
          ? bundleRoot.namespace.trim()
          : undefined
    const entries =
      bundleRoot.entries && typeof bundleRoot.entries === 'object'
        ? (bundleRoot.entries as Record<string, unknown>)
        : bundleRoot.messages && typeof bundleRoot.messages === 'object'
          ? (bundleRoot.messages as Record<string, unknown>)
          : undefined

    if (!entries) return
    for (const [key, val] of Object.entries(entries)) {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        i18next.addResourceBundle(locale, key, val, true, true)
      } else if (typeof val === 'string' && targetNs && targetNs.startsWith('liesi')) {
        i18next.addResource(locale, targetNs, key, val)
      }
    }
    mergedRemoteLocales.add(locale)
  } catch {
    // Non-blocking fallback when Tianshu public bundle is unreachable
  }
}

export function applyStoredLocale(next: LiesiLocale): void {
  const normalized = normalizeLiesiLocale(next)
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, normalized)
  } catch {
    // ignore storage errors
  }
  setActiveLocaleInternal(normalized)
  try {
    window.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: normalized }))
  } catch {
    // ignore
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.localStorage.setItem(LOCALE_STORAGE_KEY, normalized)
      window.parent.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: normalized }))
    }
  } catch {
    // ignore cross-origin parent
  }
}

export function resetMergedRemoteLocaleCacheForTests(): void {
  mergedRemoteLocales.clear()
}

let activeBridgeConsumers = 0
let cleanupGlobalBridge: (() => void) | undefined

function attachGlobalLocaleListeners(): () => void {
  activeBridgeConsumers += 1
  if (activeBridgeConsumers === 1) {
    setActiveLocaleInternal(readStoredLocale())

    const syncFromStorage = () => {
      setActiveLocaleInternal(readStoredLocale())
    }
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail
      setActiveLocaleInternal(detail ? normalizeLiesiLocale(detail) : readStoredLocale())
    }

    window.addEventListener('storage', syncFromStorage)
    window.addEventListener(LOCALE_CHANGE_EVENT, handleCustom)

    let removeParentListener: (() => void) | undefined
    try {
      if (window.parent && window.parent !== window) {
        const parentWin = window.parent
        parentWin.addEventListener(LOCALE_CHANGE_EVENT, handleCustom)
        removeParentListener = () => parentWin.removeEventListener(LOCALE_CHANGE_EVENT, handleCustom)
      }
    } catch {
      // ignore cross-origin parent
    }

    const localeHost = getPortalTianshuLocaleHost()
    let disconnectHost: (() => void) | undefined
    if (localeHost) {
      const preferred = localeHost.getPreferredLocale()
      if (preferred) {
        setActiveLocaleInternal(normalizeLiesiLocale(preferred))
      }
      disconnectHost = localeHost.connect({
        locale: activeLocale,
        locales: SUPPORTED_LOCALES,
        changeLocale: async (incoming: string) => {
          const next = normalizeLiesiLocale(incoming)
          try {
            window.localStorage.setItem(LOCALE_STORAGE_KEY, next)
          } catch {
            // ignore
          }
          setActiveLocaleInternal(next)
          return true
        },
      })
    }

    cleanupGlobalBridge = () => {
      window.removeEventListener('storage', syncFromStorage)
      window.removeEventListener(LOCALE_CHANGE_EVENT, handleCustom)
      removeParentListener?.()
      disconnectHost?.()
    }
  }

  return () => {
    activeBridgeConsumers = Math.max(0, activeBridgeConsumers - 1)
    if (activeBridgeConsumers === 0) {
      cleanupGlobalBridge?.()
      cleanupGlobalBridge = undefined
    }
  }
}

export function useLiesiLocale() {
  const locale = useSyncExternalStore(subscribeLocale, getLocaleSnapshot, getLocaleSnapshot)

  useEffect(() => attachGlobalLocaleListeners(), [])

  useEffect(() => {
    const controller = new AbortController()
    void tryMergeRemoteTianshuBundle(locale, controller.signal)
    return () => controller.abort()
  }, [locale])

  const setLocale = useCallback((next: LiesiLocale) => {
    applyStoredLocale(next)
  }, [])

  const toggleLocale = useCallback(() => {
    applyStoredLocale(locale === 'en-US' ? 'zh-CN' : 'en-US')
  }, [locale])

  return {
    locale,
    isEn: locale === 'en-US',
    setLocale,
    toggleLocale,
  }
}
