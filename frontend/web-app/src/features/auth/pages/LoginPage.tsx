import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { loginByEmail } from '@/features/auth/api'
import { AuthLayout } from '@/features/auth/components/AuthLayout'
import { OAuthButtons } from '@/features/auth/components/OAuthButtons'
import { Turnstile } from '@/features/auth/components/Turnstile'
import { authToken } from '@/features/auth/token'
import { getErrorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { Input } from '@/shared/ui/Input'

// Zod 负责提交前的字段校验，后端负责验证账号、密码和人机验证令牌。
const loginSchema = z.object({
  email: z.email('请输入正确的邮箱地址'),
  password: z.string().min(1, '请输入密码'),
})

// 从校验规则推导表单类型，修改字段时类型会随 schema 一起更新。
type LoginForm = z.infer<typeof loginSchema>

// /login 的页面入口，负责把表单、人机验证和登录请求连起来。
export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  // Turnstile 通过回调把令牌交给页面，邮箱登录和第三方入口都会用到它。
  const [turnstileToken, setTurnstileToken] = useState('')
  // 保持回调引用稳定，避免每次页面重渲染时都重新挂载 Turnstile 控件。
  const handleTurnstile = useCallback((token: string) => {
    setTurnstileToken(token)
  }, [])
  // register 绑定输入框，handleSubmit 通过 Zod 校验后再提交，errors 提供字段提示。
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })

  // useMutation 执行登录请求，并提供 isPending、isError 等状态给界面。
  const loginMutation = useMutation({
    mutationFn: (values: LoginForm) =>
      loginByEmail({ ...values, turnstileToken }),
    onSuccess: (token) => {
      // 先保存本站 JWT，随后渲染的受保护路由和接口请求才能读到它。
      authToken.set(token)
      // redirect 通常由 ProtectedRoute 写入。没有适用的回跳地址时进入首页。
      const redirect = searchParams.get('redirect')
      navigate(redirect?.startsWith('/') ? redirect : '/home', {
        replace: true,
      })
    },
  })

  return (
    <AuthLayout
      title="欢迎回来"
      description="继续你的面试准备、认证练习和学习交流。"
      footer={
        <>
          <span>还没有账号？</span>
          <Link className="ml-1 font-semibold text-amber-300" to="/register">
            创建账号
          </Link>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={handleSubmit((values) => loginMutation.mutate(values))}
      >
        <label className="block text-sm font-semibold text-white">
          邮箱
          <Input
            className="mt-2"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            {...register('email')}
          />
          {errors.email ? (
            <span className="mt-1.5 block text-xs text-danger">
              {errors.email.message}
            </span>
          ) : null}
        </label>
        <label className="block text-sm font-semibold text-white">
          密码
          <Input
            className="mt-2"
            type="password"
            autoComplete="current-password"
            placeholder="请输入密码"
            {...register('password')}
          />
          {errors.password ? (
            <span className="mt-1.5 block text-xs text-danger">
              {errors.password.message}
            </span>
          ) : null}
        </label>
        <Turnstile onTokenChange={handleTurnstile} />
        {/* 字段校验提示显示在输入框下方，登录请求的失败提示显示在提交按钮上方。 */}
        {loginMutation.isError ? (
          <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
            {getErrorMessage(loginMutation.error)}
          </p>
        ) : null}
        <Button
          className="w-full"
          size="lg"
          type="submit"
          disabled={loginMutation.isPending}
        >
          {loginMutation.isPending ? '正在登录…' : '登录'}
          <ArrowRight className="size-4" />
        </Button>
      </form>
      <OAuthButtons turnstileToken={turnstileToken} />
    </AuthLayout>
  )
}
