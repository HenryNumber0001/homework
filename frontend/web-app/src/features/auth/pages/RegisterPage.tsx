import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import {
  registerByEmail,
  sendEmailCode,
  verifyEmailCode,
} from '@/features/auth/api'
import { AuthLayout } from '@/features/auth/components/AuthLayout'
import { OAuthButtons } from '@/features/auth/components/OAuthButtons'
import { Turnstile } from '@/features/auth/components/Turnstile'
import { authToken } from '@/features/auth/token'
import { getErrorMessage } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { Input } from '@/shared/ui/Input'

// 发送成功后，页面用这个时长控制何时展示重新发送入口。
const RESEND_COOLDOWN_SECONDS = 60

// 每个步骤单独校验当前要提交的字段。
const emailSchema = z.object({
  email: z.email('请输入正确的邮箱地址'),
})

// 验证码保留为字符串，这样以 0 开头的六位验证码也能完整提交。
const codeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, '请输入 6 位数字验证码'),
})

const credentialsSchema = z
  .object({
    displayName: z.string().trim().min(1, '请输入昵称'),
    password: z.string().min(1, '请输入密码'),
    passwordConfirm: z.string().min(1, '请再次输入密码'), // 要求字符串长度至少为 1，否则产生指定的错误信息：'请再次输入密码'
  })
  // refine() 是 Zod 提供的自定义校验方法，接收了两个参数：用于校验的回调函数 和 错误配置对象
  .refine((values) => values.password === values.passwordConfirm, {
    path: ['passwordConfirm'], // 指定错误归属于哪个数据字段
    message: '两次输入的密码不一致', // 指定校验失败时的错误信息
  })

// 步骤从填写邮箱依次进入验证码和账号设置，每次推进都由接口成功触发。
type RegisterStep = 'email' | 'code' | 'credentials'
type EmailForm = z.infer<typeof emailSchema>
type CodeForm = z.infer<typeof codeSchema>
type CredentialsForm = z.infer<typeof credentialsSchema>

export function RegisterPage() {
  const navigate = useNavigate()

  //页面的变化，实际上就是根据这个useState的 step属性值 进行的组件渲染
  const [step, setStep] = useState<RegisterStep>('email')

  //useState 用于保存成功发送验证码的邮箱
  //后面的步骤统一使用这个已记录的地址，包括展示收件邮箱、验证验证码、重新发送邮件，以及最终创建账号。
  const [email, setEmail] = useState('')

  const [secureTicket, setSecureTicket] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')

  const [turnstileKey, setTurnstileKey] = useState(0)
  const [turnstileError, setTurnstileError] = useState('')
  const [resendSeconds, setResendSeconds] = useState(0)

  // useCallback 没有保存令牌。它保存的是这个回调函数本身，让函数在多次渲染之间保持同一个引用
  // 即，负责保持 handleTurnstile 函数引用稳定，避免 Turnstile effect 无故重新执行
  // 这个参数 token 是 Cloudflare Turnstile 的浏览器脚本，在用户完成人机验证后传给回调函数的
  const handleTurnstile = useCallback((token: string) => {
    setTurnstileToken(token)
    if (token) setTurnstileError('') //清空turnstileError
  }, [])

  const emailForm = useForm<EmailForm>({
    resolver: zodResolver(emailSchema),
  })
  const codeForm = useForm<CodeForm>({
    resolver: zodResolver(codeSchema),
  })
  const credentialsForm = useForm<CredentialsForm>({
    resolver: zodResolver(credentialsSchema),
  })

  useEffect(() => {
    if (resendSeconds <= 0) return
    const timer = window.setTimeout(
      () => setResendSeconds((seconds) => seconds - 1),
      1000,
    )
    return () => window.clearTimeout(timer)
  }, [resendSeconds])

  // 首次发送和重发共用同一个请求，只需传入目标邮箱。
  const sendMutation = useMutation({
    mutationFn: (targetEmail: string) =>
      sendEmailCode({
        email: targetEmail,
        turnstileToken,
      }),
    onSuccess: (_, targetEmail) => {
      setEmail(targetEmail)
      setStep('code')
      setResendSeconds(RESEND_COOLDOWN_SECONDS)
      // 这次的人机验证令牌已用于发送。重发时要先获取新令牌，并填写新收到的验证码。
      setTurnstileToken('')
      setTurnstileKey((key) => key + 1)
      setTurnstileError('')
      codeForm.reset()
    },
  })

  // 提交邮箱和验证码，成功后用后端返回的票据衔接下一步。
  const verifyMutation = useMutation({
    mutationFn: (code: string) => verifyEmailCode({ email, code }),
    onSuccess: (ticket) => {
      setSecureTicket(ticket)
      setStep('credentials')
    },
  })

  // 带上票据和账号资料创建用户。后端返回 JWT 后，注册页直接进入登录后的首页。
  const registerMutation = useMutation({
    mutationFn: (values: CredentialsForm) =>
      registerByEmail({
        ...values,
        email,
        secureTicket,
      }),
    onSuccess: (token) => {
      authToken.set(token)
      navigate('/home', { replace: true })
    },
  })

  // 发送验证码前确认页面已经拿到人机验证令牌，并在缺少令牌时给出提示。
  function requireTurnstile() {
    if (turnstileToken) return true
    setTurnstileError('请先完成人机验证')
    return false
  }

  function handleInitialSend(values: EmailForm) {
    if (!requireTurnstile()) return
    // 首次发送时统一邮箱格式，后续重发和验证使用这次记录下来的地址。
    sendMutation.mutate(values.email.trim().toLowerCase())
  }

  function handleResend() {
    if (!requireTurnstile()) return
    sendMutation.mutate(email)
  }

  // 更换邮箱要从头验证，旧地址对应的票据、倒计时和后续表单也一起重置。
  function changeEmail() {
    setStep('email')
    setEmail('')
    setSecureTicket('')
    setResendSeconds(0)
    setTurnstileToken('')
    setTurnstileError('')
    setTurnstileKey((key) => key + 1)
    codeForm.reset()
    credentialsForm.reset()
    sendMutation.reset()
    verifyMutation.reset()
    registerMutation.reset()
  }

  return (
    <AuthLayout
      title="创建 HomeWork 账号"
      description="验证邮箱后，再设置你的昵称和密码。"
      footer={
        <>
          已有账号？
          <Link className="ml-1 font-semibold text-brand" to="/login">
            返回登录
          </Link>
        </>
      }
    >
      <StepIndicator step={step} />

      {/* 第一步。校验邮箱和人机验证后，发送邮件验证码。 */}
      {step === 'email' ? (
        <form
          className="mt-6 space-y-4"
          onSubmit={emailForm.handleSubmit(handleInitialSend)} /*注册表单提交处理函数*/
        >
          <Field
            label="邮箱"
            error={emailForm.formState.errors.email?.message} /*邮箱格式错误信息*/
            input={
              <Input
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                {...emailForm.register('email')}   /* 把邮箱输入框注册给 emailForm */
              />
            }
          />
          {/* key 是 React 的特殊属性。它不会作为普通参数传进 Turnstile */}
          {/* React 自己使用 key 判断组件身份 */}
          <Turnstile key={turnstileKey} onTokenChange={handleTurnstile} />  {/* 渲染 Turnstile 组件 */}

          <InlineError /*人机验证或接口错误提示*/
            message={
              turnstileError ||
              (sendMutation.isError
                ? getErrorMessage(sendMutation.error)
                : undefined)
            }
          />
          <Button /*发送验证码按钮*/
            className="w-full"
            size="lg"
            type="submit"
            disabled={sendMutation.isPending}
          >
            {sendMutation.isPending ? '正在发送…' : '发送验证码'}
            <ArrowRight className="size-4" />
          </Button>
        </form>
      ) : null}

      {/* 第二步。验证当前邮箱收到的六位验证码，重发入口由倒计时控制。 */}
      {step === 'code' ? (
        <form
          className="mt-6 space-y-4"
          onSubmit={codeForm.handleSubmit((values) =>
            verifyMutation.mutate(values.code),
          )}
        >
          <VerifiedEmail email={email} onChange={changeEmail} />
          <Field
            label="邮箱验证码"
            error={codeForm.formState.errors.code?.message}
            input={
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="请输入 6 位验证码"
                {...codeForm.register('code')}
              />
            }
          />
          <InlineError
            message={
              verifyMutation.isError
                ? getErrorMessage(verifyMutation.error)
                : undefined
            }
          />
          <Button
            className="w-full"
            size="lg"
            type="submit"
            disabled={verifyMutation.isPending}
          >
            {verifyMutation.isPending ? '正在验证…' : '验证邮箱'}
            <ArrowRight className="size-4" />
          </Button>

          {/* 冷却结束后展示新的验证控件，完成验证即可再次发送邮件。 */}
          {resendSeconds > 0 ? (
            <p className="text-center text-xs text-muted">
              {resendSeconds} 秒后可重新发送
            </p>
          ) : (
            <div className="space-y-3 rounded-xl border border-line bg-surface-muted p-3">
              <Turnstile key={turnstileKey} onTokenChange={handleTurnstile} />
              <InlineError
                message={
                  turnstileError ||
                  (sendMutation.isError
                    ? getErrorMessage(sendMutation.error)
                    : undefined)
                }
              />
              <Button
                className="w-full"
                variant="secondary"
                type="button"
                disabled={sendMutation.isPending}
                onClick={handleResend}
              >
                {sendMutation.isPending ? '正在重发…' : '重新发送验证码'}
              </Button>
            </div>
          )}
        </form>
      ) : null}

      {/* 第三步。设置昵称和密码，提交时附带已保存的邮箱验证票据。 */}
      {step === 'credentials' ? (
        <form
          className="mt-6 space-y-4"
          onSubmit={credentialsForm.handleSubmit((values) =>
            registerMutation.mutate(values),
          )}
        >
          <VerifiedEmail email={email} onChange={changeEmail} verified />
          <Field
            label="昵称"
            error={credentialsForm.formState.errors.displayName?.message}
            input={
              <Input
                autoComplete="nickname"
                placeholder="你的展示名称"
                {...credentialsForm.register('displayName')}
              />
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="密码"
              error={credentialsForm.formState.errors.password?.message}
              input={
                <Input
                  type="password"
                  autoComplete="new-password"
                  placeholder="请输入密码"
                  {...credentialsForm.register('password')}
                />
              }
            />
            <Field
              label="确认密码"
              error={credentialsForm.formState.errors.passwordConfirm?.message}
              input={
                <Input
                  type="password"
                  autoComplete="new-password"
                  placeholder="再次输入"
                  {...credentialsForm.register('passwordConfirm')}
                />
              }
            />
          </div>
          <InlineError
            message={
              registerMutation.isError
                ? getErrorMessage(registerMutation.error)
                : undefined
            }
          />
          <Button
            className="w-full"
            size="lg"
            type="submit"
            disabled={registerMutation.isPending}
          >
            {registerMutation.isPending ? '正在创建…' : '创建账号'}
            <ArrowRight className="size-4" />
          </Button>
        </form>
      ) : null}

      {/* 第三方入口只在第一步展示，复用当前页面的人机验证结果。 */}
      {step === 'email' ? (
        <OAuthButtons turnstileToken={turnstileToken} />
      ) : null}
    </AuthLayout>
  )
}

// 把步骤值转成显示序号，用当前序号区分已完成、进行中和待完成的步骤。
function StepIndicator({ step }: { step: RegisterStep }) {
  const currentStep = step === 'email' ? 1 : step === 'code' ? 2 : 3

  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="注册进度">
      {['填写邮箱', '验证邮箱', '设置密码'].map((label, index) => {
        const stepNumber = index + 1
        const active = stepNumber === currentStep
        const complete = stepNumber < currentStep
        return (
          <li
            key={label}
            className={`rounded-xl border px-2 py-2 text-center text-xs font-semibold ${
              active
                ? 'border-brand bg-brand-soft text-brand-dark'
                : complete
                  ? 'border-[#add0c3] bg-success-soft text-success'
                  : 'border-line text-white'
            }`}
          >
            {complete ? '✓ ' : `${stepNumber}. `}
            {label}
          </li>
        )
      })}
    </ol>
  )
}

// 后两步共用的邮箱摘要，邮箱验证通过后才显示对勾。
function VerifiedEmail({
  email,
  onChange,
  verified = false,
}: {
  email: string
  onChange: () => void
  verified?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-soft px-3.5 py-3 text-sm">
      <span className="min-w-0 truncate text-ink">
        {verified ? (
          <CheckCircle2 className="mr-2 inline size-4 text-success" />
        ) : null}
        {email}
      </span>
      <button
        className="shrink-0 font-semibold text-brand-dark hover:text-brand"
        type="button"
        onClick={onChange}
      >
        更换邮箱
      </button>
    </div>
  )
}

// 有请求错误或人机验证提示时，才渲染表单级提示。
function InlineError({ message }: { message?: string }) {
  return message ? (
    <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
      {message}
    </p>
  ) : null
}

interface FieldProps {
  label: string
  error?: string
  input: React.ReactNode
}

// 统一字段标签和错误提示的样式，具体输入控件由各步骤传入。
function Field({ label, error, input }: FieldProps) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      <span className="mt-2 block">{input}</span>
      {error ? (
        <span className="mt-1.5 block text-xs text-danger">{error}</span>
      ) : null}
    </label>
  )
}
