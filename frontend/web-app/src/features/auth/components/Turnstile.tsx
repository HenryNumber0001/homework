import { useEffect, useId, useRef } from 'react'

// Cloudflare 脚本加载后会提供 window.turnstile，这里声明组件用到的 API 类型。
declare global {
  interface Window {
    turnstile?: {
      render: (
        element: HTMLElement,
        options: {
          sitekey: string
          callback: (token: string) => void
          'expired-callback': () => void
          'error-callback': () => void
          theme: 'light'
        },
      ) => string
      remove: (widgetId: string) => void
    }
  }
}

interface TurnstileProps {
  // 验证成功时回传令牌，过期或失败时回传空字符串，让页面清理旧值。
  onTokenChange: (token: string) => void
}

// 把需要直接操作 DOM 的 Turnstile 控件包装成登录和注册页可复用的 React 组件。
export function Turnstile({ onTokenChange }: TurnstileProps) {
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
  const containerRef = useRef<HTMLDivElement>(null)
  const reactId = useId()

  // DOM 容器挂载后再与外部脚本交互，并在 effect 清理时移除控件。
  useEffect(() => {
    if (!siteKey || !containerRef.current) return

    let widgetId: string | undefined
    let cancelled = false

    const renderWidget = () => {
      // 脚本可能在组件卸载后才加载完成，用 cancelled 跳过过时的回调。
      if (cancelled || !containerRef.current || !window.turnstile) return
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: onTokenChange,
        'expired-callback': () => onTokenChange(''),
        'error-callback': () => onTokenChange(''),
        theme: 'light',
      })
    }

    // 多个页面共用同一个脚本标签，例如从登录页切换到注册页时可以复用。
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-homework-turnstile]',
    )

    // API 已就绪时直接渲染，脚本加载中就等待，首次使用时才插入脚本。
    if (window.turnstile) {
      renderWidget()
    } else if (existingScript) {
      existingScript.addEventListener('load', renderWidget, { once: true })
    } else {
      const script = document.createElement('script')
      script.src =
        'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.dataset.homeworkTurnstile = 'true'
      script.addEventListener('load', renderWidget, { once: true })
      document.head.appendChild(script)
    }

    return () => {
      cancelled = true
      // widgetId 标识当前实例，卸载时借它移除对应控件。
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [onTokenChange, reactId, siteKey])

  if (!siteKey) {
    return (
      <p className="rounded-xl bg-brand-soft px-3 py-2 text-xs text-muted">
        当前环境尚未配置人机验证 Site Key。
      </p>
    )
  }

  // React 留出容器和预留高度，Cloudflare 脚本负责渲染里面的验证界面。
  return <div ref={containerRef} className="min-h-[65px]" />
}
