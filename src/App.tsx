import {
  EmbeddedWorkbench,
  useEmbeddedWorkbench,
  useT,
  type AppCatalogStatus,
  type BridgeResult,
  type Presentation,
  type RouteTarget,
  type WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Button, ConfigProvider, Result, Spin } from 'antd'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  createBrowserRouter,
  createMemoryRouter,
  Navigate,
  RouterProvider,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import {
  getOAuthClient,
  LOGIN_CALLBACK,
  POPUP_CALLBACK,
  relayPopupCallback,
} from './auth/liesiAuth'
import { useLiesiLocale } from './i18n/locale'
import { LiesiLayout } from './layouts/LiesiLayout'
import { CampaignsPage } from './pages/CampaignsPage'
import { OverviewPage } from './pages/OverviewPage'
import { RedeemBatchesPage } from './pages/RedeemBatchesPage'
import { ReferralsPage } from './pages/ReferralsPage'
import {
  buildLiesiCatalogPages,
  LIESI_APP_ID,
  matchLiesiRoute,
  normalizeLiesiTargetPath,
} from './workbench/routes'

const configuredBase: string = import.meta.env.VITE_BASE_PATH ?? import.meta.env.BASE_URL ?? '/liesi/'
const basePath = configuredBase === '/' ? '/' : configuredBase.replace(/\/?$/, '/')

function OidcCallbackView() {
  const navigate = useNavigate()
  const [errMsg, setErrMsg] = useState('')

  useEffect(() => {
    const client = getOAuthClient()
    if (!client) {
      void navigate('/overview', { replace: true })
      return
    }
    client
      .completeRedirect(window.location.href)
      .then((res) => {
        client.enableSilentRenewal()
        void navigate(res.returnTo || '/overview', { replace: true })
      })
      .catch((err: unknown) =>
        setErrMsg(err instanceof Error ? err.message : 'OIDC callback failed'),
      )
  }, [navigate])

  if (errMsg) {
    return (
      <Result
        status="error"
        title="OIDC Error"
        subTitle={errMsg}
        extra={
          <Button type="primary" onClick={() => void navigate('/overview', { replace: true })}>
            Back
          </Button>
        }
      />
    )
  }
  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 120 }}>
      <Spin />
    </div>
  )
}

function OidcPopupView() {
  const { registrationId = '' } = useParams()
  useEffect(() => {
    relayPopupCallback(registrationId)
  }, [registrationId])
  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 80 }}>
      <Spin />
    </div>
  )
}

function RequireLiesiAuth({ children }: { children: ReactNode }) {
  const { loading, authorized, error, login } = useAuth()
  const tc = useT('common')

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 120 }}>
        <Spin description={tc('loadingWorkbench')} />
      </div>
    )
  }
  if (!authorized) {
    return (
      <Result
        status="info"
        title={tc('signInTitle')}
        subTitle={error || tc('signInDesc')}
        extra={
          <Button type="primary" size="large" onClick={() => void login()}>
            {tc('signInAction')}
          </Button>
        }
      />
    )
  }
  return <>{children}</>
}

const businessChildren = [
  { path: 'overview', element: <OverviewPage /> },
  { path: 'campaigns', element: <CampaignsPage /> },
  { path: 'redeem-batches', element: <RedeemBatchesPage /> },
  { path: 'referrals', element: <ReferralsPage /> },
]

const standaloneRoutes = [
  { path: LOGIN_CALLBACK, element: <OidcCallbackView /> },
  { path: POPUP_CALLBACK, element: <OidcPopupView /> },
  {
    path: '/',
    element: (
      <AuthProvider>
        <RequireLiesiAuth>
          <LiesiLayout />
        </RequireLiesiAuth>
      </AuthProvider>
    ),
    children: [
      { index: true, element: <Navigate to="/overview" replace /> },
      { path: 'workbench', element: <Navigate to="/overview" replace /> },
      ...businessChildren,
      { path: '*', element: <Navigate to="/overview" replace /> },
    ],
  },
]

type NavigationRequestFn = (
  mode: 'push' | 'replace',
  target: { readonly path: string; readonly search?: string },
) => BridgeResult

function WorkbenchNavigationSync({
  requestNavRef,
}: {
  requestNavRef: { current: NavigationRequestFn | null }
}) {
  const { requestNavigation } = useEmbeddedWorkbench()
  useEffect(() => {
    requestNavRef.current = requestNavigation
    return () => {
      if (requestNavRef.current === requestNavigation) {
        requestNavRef.current = null
      }
    }
  }, [requestNavRef, requestNavigation])
  return null
}

function LiesiWorkbenchBridge({
  workbenchHost,
  onPresent,
  requestNavRef,
  children,
}: {
  workbenchHost: WorkbenchHost
  onPresent: (
    presentation: Presentation,
    authorized: boolean,
  ) => Promise<BridgeResult> | BridgeResult
  requestNavRef: { current: NavigationRequestFn | null }
  children: ReactNode
}) {
  const { loading, authorized, error } = useAuth()
  const { isEn } = useLiesiLocale()

  const status: AppCatalogStatus = loading
    ? 'authorizing'
    : error
      ? 'failed'
      : authorized
        ? 'ready'
        : 'denied'

  const pages = useMemo(() => {
    if (status !== 'ready') return []
    return buildLiesiCatalogPages(isEn)
  }, [isEn, status])

  const handlePresent = useCallback(
    (presentation: Presentation) => onPresent(presentation, authorized),
    [authorized, onPresent],
  )

  return (
    <div data-workbench-app-id={LIESI_APP_ID} style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <EmbeddedWorkbench
        host={workbenchHost}
        status={status}
        pages={pages}
        onPresent={handlePresent}
      >
        <WorkbenchNavigationSync requestNavRef={requestNavRef} />
        {children}
      </EmbeddedWorkbench>
    </div>
  )
}

export function App() {
  const { isEn } = useLiesiLocale()
  const [router, setRouter] = useState<
    ReturnType<typeof createBrowserRouter> | ReturnType<typeof createMemoryRouter> | null
  >(null)
  const hostNavDepthRef = useRef(0)
  const hostNavSeqRef = useRef(0)
  const lastHostUrlRef = useRef('/__workbench/idle')
  const activeTabKeyRef = useRef<string | undefined>(undefined)
  const requestNavRef = useRef<NavigationRequestFn | null>(null)

  useEffect(() => {
    let currentRouter:
      | ReturnType<typeof createBrowserRouter>
      | ReturnType<typeof createMemoryRouter>
      | undefined
    let unsubscribe: (() => void) | undefined
    let active = true

    queueMicrotask(() => {
      if (!active) return
      const workbenchHost = window.$wujie?.props?.workbenchHost
      if (!workbenchHost) {
        currentRouter = createBrowserRouter(standaloneRoutes, {
          basename: basePath === '/' ? '/' : basePath.replace(/\/$/, ''),
        })
        setRouter(currentRouter)
        return
      }

      const navigateFromHost = async (nextUrl: string) => {
        if (!currentRouter) return
        const seq = ++hostNavSeqRef.current
        lastHostUrlRef.current = nextUrl
        hostNavDepthRef.current += 1
        try {
          await currentRouter.navigate(nextUrl, { replace: true })
          if (hostNavSeqRef.current === seq) {
            lastHostUrlRef.current = nextUrl
          }
        } finally {
          hostNavDepthRef.current = Math.max(0, hostNavDepthRef.current - 1)
        }
      }

      const memRouter = createMemoryRouter(
        [
          { path: LOGIN_CALLBACK, element: <OidcCallbackView /> },
          { path: POPUP_CALLBACK, element: <OidcPopupView /> },
          {
            path: '/',
            element: (
              <AuthProvider>
                <LiesiWorkbenchBridge
                  workbenchHost={workbenchHost}
                  requestNavRef={requestNavRef}
                  onPresent={async (presentation, authorized): Promise<BridgeResult> => {
                    if (presentation.signal.aborted) {
                      return { ok: false, code: 'SUPERSEDED' }
                    }
                    if (presentation.mode === 'suspend') {
                      return { ok: true }
                    }
                    if (presentation.mode === 'close') {
                      if (activeTabKeyRef.current === presentation.tabKey) {
                        activeTabKeyRef.current = undefined
                        const cur = currentRouter?.state.location.pathname ?? '/__workbench/idle'
                        if (cur !== '/__workbench/idle') {
                          await navigateFromHost('/__workbench/idle')
                        }
                      }
                      return { ok: true }
                    }
                    const targetPath = normalizeLiesiTargetPath(presentation.target.path)
                    if (!matchLiesiRoute(targetPath)) {
                      return { ok: false, code: 'NOT_FOUND' }
                    }
                    if (!authorized) {
                      return { ok: false, code: 'DENIED' }
                    }
                    activeTabKeyRef.current = presentation.tabKey
                    await navigateFromHost(`${targetPath}${presentation.target.search}`)
                    return { ok: true }
                  }}
                >
                  <RequireLiesiAuth>
                    <LiesiLayout />
                  </RequireLiesiAuth>
                </LiesiWorkbenchBridge>
              </AuthProvider>
            ),
            children: [
              { path: '__workbench/idle', element: null },
              ...businessChildren,
            ],
          },
        ],
        { initialEntries: ['/__workbench/idle'] },
      )

      unsubscribe = memRouter.subscribe((state) => {
        if (hostNavDepthRef.current > 0) return
        if (state.location.pathname === '/__workbench/idle') return
        if (!matchLiesiRoute(state.location.pathname)) return
        const mode = state.historyAction === 'REPLACE' ? 'replace' : 'push'
        const target: RouteTarget = {
          path: state.location.pathname,
          search: state.location.search,
        }
        hostNavDepthRef.current += 1
        void memRouter.navigate(lastHostUrlRef.current, { replace: true }).finally(() => {
          hostNavDepthRef.current = Math.max(0, hostNavDepthRef.current - 1)
          requestNavRef.current?.(mode, target)
        })
      })

      currentRouter = memRouter
      setRouter(memRouter)
    })

    return () => {
      active = false
      unsubscribe?.()
      currentRouter?.dispose()
    }
  }, [])

  if (!router) return null
  return (
    <ConfigProvider locale={isEn ? enUS : zhCN}>
      <RouterProvider router={router} />
    </ConfigProvider>
  )
}

export default App
