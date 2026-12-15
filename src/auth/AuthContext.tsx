import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  getOAuthClient,
  isEmbeddedInPortal,
  loadLiesiSessionProfile,
  readTianquanAccessToken,
  restoreAuthSession,
  TIANQUAN_TOKEN_KEY,
} from './liesiAuth'

export interface LiesiAuthValue {
  readonly loading: boolean
  readonly authorized: boolean
  readonly identity: string
  readonly username: string
  readonly tenantId: string
  readonly tenantCode: string
  readonly superAdmin: boolean
  readonly canWriteCampaigns: boolean
  readonly canWriteRedeem: boolean
  readonly error?: string
  readonly login: () => Promise<void>
  readonly logout: () => void
  readonly refresh: () => Promise<void>
}

const AuthContext = createContext<LiesiAuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [identity, setIdentity] = useState('运营管理员')
  const [username, setUsername] = useState('admin')
  const [tenantId, setTenantId] = useState('1')
  const [tenantCode, setTenantCode] = useState('control')
  const [superAdmin, setSuperAdmin] = useState(false)
  const [actionCodes, setActionCodes] = useState<readonly string[]>([])
  const [error, setError] = useState<string | undefined>(undefined)

  const bootstrap = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError(undefined)
    try {
      const profile = await loadLiesiSessionProfile(signal)
      if (profile) {
        if (signal?.aborted) return
        setIdentity(profile.displayName)
        setUsername(profile.username)
        setTenantId(profile.tenantId)
        setTenantCode(profile.tenantCode || (profile.tenantId === '1' ? 'control' : ''))
        setSuperAdmin(profile.superAdmin)
        setActionCodes(profile.actionCodes)
        setAuthorized(true)
        return
      }

      const oauthClient = getOAuthClient()
      if (oauthClient) {
        const oauthIdentity = await restoreAuthSession()
        if (signal?.aborted) return
        if (oauthIdentity) {
          setIdentity(oauthIdentity.subject)
          setUsername(oauthIdentity.subject)
          setTenantId(oauthIdentity.tenantId)
          setTenantCode(oauthIdentity.tenantId === '1' ? 'control' : '')
          setSuperAdmin(oauthIdentity.tenantId === '1')
          setActionCodes(['liesi:campaign:write', 'liesi:redeem:write'])
          setAuthorized(true)
          return
        }
      }

      if (!readTianquanAccessToken() && !oauthClient && !isEmbeddedInPortal()) {
        setIdentity('本地增长运营')
        setUsername('local-ops')
        setTenantId('1')
        setTenantCode('control')
        setSuperAdmin(true)
        setActionCodes(['liesi:campaign:write', 'liesi:redeem:write'])
        setAuthorized(true)
        return
      }

      setAuthorized(false)
    } catch (err) {
      if (signal?.aborted) return
      setAuthorized(false)
      setError(err instanceof Error ? err.message : '身份认证状态校验失败')
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        void bootstrap(controller.signal)
      }
    })
    return () => controller.abort()
  }, [bootstrap])

  const login = useCallback(async () => {
    setError(undefined)
    if (window.location.pathname.startsWith('/liesi')) {
      window.location.assign('/portal/')
      return
    }
    const client = getOAuthClient()
    if (client) {
      try {
        await client.login('/')
        return
      } catch (err) {
        setError(err instanceof Error ? err.message : '无法发起统一身份登录')
      }
    }
    window.location.assign('/portal/')
  }, [])

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TIANQUAN_TOKEN_KEY)
    } catch {
      // ignore
    }
    getOAuthClient()?.logout({ sso: false })
    setAuthorized(false)
    if (!isEmbeddedInPortal()) {
      window.location.assign('/portal/')
    }
  }, [])

  const refresh = useCallback(async () => {
    await bootstrap()
  }, [bootstrap])

  const canWriteCampaigns =
    authorized && (superAdmin || actionCodes.includes('liesi:campaign:write'))
  const canWriteRedeem =
    authorized && (superAdmin || actionCodes.includes('liesi:redeem:write'))

  const value = useMemo<LiesiAuthValue>(
    () => ({
      loading,
      authorized,
      identity,
      username,
      tenantId,
      tenantCode,
      superAdmin,
      canWriteCampaigns,
      canWriteRedeem,
      error,
      login,
      logout,
      refresh,
    }),
    [
      authorized,
      canWriteCampaigns,
      canWriteRedeem,
      error,
      identity,
      loading,
      login,
      logout,
      refresh,
      superAdmin,
      tenantCode,
      tenantId,
      username,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): LiesiAuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
