import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { authToken } from '@/features/auth/token'

// 路由表把它放在 AppShell 外层。本地令牌的存在决定页面是否放行，令牌有效性由后端检查。
export function ProtectedRoute() {
  const location = useLocation()

  if (!authToken.get()) {
    // 编码完整的路径和查询参数，登录成功后可以回到用户原本访问的地址。
    const redirect = encodeURIComponent(
      `${location.pathname}${location.search}`,
    )
    // replace 用登录页替换当前历史条目，避免用户后退时立刻再次触发守卫。
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }

  // Outlet 渲染路由表中匹配的子路由，这里先进入 AppShell，再显示对应业务页面。
  return <Outlet />
}
