import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { loginByOAuth } from '@/features/auth/api'
import {
  consumeOAuthContext,
  getOAuthIdentityProvider,
} from '@/features/auth/oauth'
import { authToken } from '@/features/auth/token'
import type { OAuthProvider } from '@/features/auth/types'
import { getErrorMessage } from '@/shared/api/errors'

// 路由参数是外部输入，用集合判断运行时拿到的平台名称是否受支持。
const providerNames = new Set<OAuthProvider>([
  'google',
  'apple',
  'wechat',
  'qq',
])

// 第三方授权完成后进入此页，由本站后端处理授权码并签发本站 JWT。
export function OAuthCallbackPage() {
  const navigate = useNavigate()
  const { provider: rawProvider } = useParams()
  const [searchParams] = useSearchParams()
  const [invalidRequest, setInvalidRequest] = useState(false)
  const mutation = useMutation({
    mutationFn: loginByOAuth,
    onSuccess: (token) => {
      authToken.set(token)
      navigate('/home', { replace: true })
    },
  })

  useEffect(() => {
    // code 由第三方平台返回，state 用来关联发起授权时保存在当前标签页的数据。
    const provider = rawProvider as OAuthProvider
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    // consumeOAuthContext 读取并清除暂存的数据，同时判断 state 是否匹配。
    const context = consumeOAuthContext(state)

    // 参数读完后原地清理地址栏，避免授权码继续留在当前历史条目中。
    window.history.replaceState({}, '', `/oauth/callback/${rawProvider}`)

    if (
      !providerNames.has(provider) ||
      !code ||
      !context.valid ||
      Boolean(searchParams.get('error'))
    ) {
      setInvalidRequest(true)
      return
    }

    // 把路由里的平台名称转为后端接口需要的编号，再提交授权码和人机验证令牌。
    mutation.mutate({
      identityProvider: getOAuthIdentityProvider(provider),
      authCode: code,
      turnstileToken: context.turnstileToken,
    })
    // 此 effect 处理进入页面时的回调参数，后续请求状态变化无需重新读取授权信息。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const provider = rawProvider as OAuthProvider
  const unsupportedProvider = !providerNames.has(provider)

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <section className="surface-card w-full max-w-md p-8 text-center">
        {/* 按当前阶段显示校验提示、请求进度，或失败原因和返回登录的入口。 */}
        {mutation.isPending ? (
          <>
            <div className="mx-auto size-9 animate-spin rounded-full border-2 border-line border-t-brand" />
            <h1 className="mt-5 text-lg font-bold">正在完成登录</h1>
            <p className="mt-2 text-sm text-muted">请稍候，不要关闭页面。</p>
          </>
        ) : mutation.isError || invalidRequest || unsupportedProvider ? (
          <>
            <h1 className="text-lg font-bold">第三方登录未完成</h1>
            <p className="mt-2 text-sm text-danger">
              {mutation.isError
                ? getErrorMessage(mutation.error)
                : '授权信息无效或已过期，请重新登录。'}
            </p>
            <Link
              className="mt-6 inline-block font-semibold text-brand"
              to="/login"
            >
              返回登录
            </Link>
          </>
        ) : (
          <p className="text-sm text-muted">正在验证授权信息…</p>
        )}
      </section>
    </main>
  )
}
