import {
  AdminThemeProvider,
  I18nProvider,
  injectTokens,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App as AntdApp, ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import 'antd/dist/reset.css'
import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import App from './App'
import { setupLiesiI18n } from './i18n/locale'
import './index.css'

injectTokens()
void setupLiesiI18n()

interface WujieLifecycleWindow extends Window {
  __POWERED_BY_WUJIE__?: boolean
  __WUJIE_MOUNT?: () => void
  __WUJIE_UNMOUNT?: () => void
  __WUJIE?: { mount?: () => void }
}

const runtimeWindow = window as WujieLifecycleWindow
let root: Root | undefined
let queryClient: QueryClient | undefined

const mount = (): void => {
  if (root) return
  queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  })
  root = createRoot(document.getElementById('root')!)
  root.render(
    <StrictMode>
      <I18nProvider>
        <AdminThemeProvider>
          <ConfigProvider locale={zhCN}>
            <AntdApp
              style={{
                height: '100%',
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <QueryClientProvider client={queryClient}>
                <App />
              </QueryClientProvider>
            </AntdApp>
          </ConfigProvider>
        </AdminThemeProvider>
      </I18nProvider>
    </StrictMode>,
  )
}

const unmount = (): void => {
  try {
    root?.unmount()
  } finally {
    queryClient?.clear()
    queryClient = undefined
    root = undefined
  }
}

if (runtimeWindow.__POWERED_BY_WUJIE__) {
  runtimeWindow.__WUJIE_MOUNT = mount
  runtimeWindow.__WUJIE_UNMOUNT = unmount
  runtimeWindow.__WUJIE?.mount?.()
} else {
  mount()
}
