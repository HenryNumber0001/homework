// 从 lucide-react 导入导航栏需要使用的 SVG 图标组件。
import {
  // 消息铃铛图标。
  Bell,
  // 面试题库使用的书本图标。
  BookOpen,
  // 认证题库使用的学士帽图标。
  GraduationCap,
  // Hit 社区入口使用的井号图标。
  Hash,
  // 首页入口使用的房屋图标。
  Home,
  // 退出登录图标。
  LogOut,
  // 用户头像旁边的菜单图标。
  Menu,
  // 个人中心使用的用户图标。
  UserRound,
} from 'lucide-react'
// “import * as”把 Radix 下拉菜单模块导入为 DropdownMenu 命名空间。
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
// Link 和 NavLink 用于导航；Outlet 显示子路由；useNavigate 让代码主动跳转。
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
// 全局 TanStack Query 客户端，用于退出登录时清空服务端数据缓存。
import { queryClient } from '@/app/query-client'
// authToken 是项目封装的登录令牌读写工具。
import { authToken } from '@/features/auth/token'
// cn 用于把固定 class 和条件 class 合并成最终的 className 字符串。
import { cn } from '@/shared/lib/cn'
// 这个自定义 Hook 会在用户学习期间定时向后端发送学习心跳。
import { useLearningHeartbeat } from '@/shared/hooks/useLearningHeartbeat'
// 下面三个自定义查询 Hook 分别读取用户、会员和未读消息数据。
import {
  // 获取当前登录用户资料。
  useCurrentUser,
  // 获取当前用户的会员状态。
  useMembershipCenter,
  // 获取各类消息的未读数量。
  useUnreadSummary,
} from '@/shared/queries/session'
// 项目封装的头像组件。
import { Avatar } from '@/shared/ui/Avatar'
// 项目封装的胶囊标签组件，用来显示会员等级。
import { Badge } from '@/shared/ui/Badge'

// 把桌面端和移动端共用的主导航信息集中定义成一个数组。
const navItems = [
  // to 是路由地址，label 是显示文字，icon 是移动端使用的图标组件。
  { to: '/home', label: '首页', icon: Home },
  { to: '/banks/interview', label: '面试题库', icon: BookOpen },
  { to: '/banks/certification', label: '认证题库', icon: GraduationCap },
  { to: '/hits', label: '#Hit', icon: Hash },
  { to: '/me', label: '个人中心', icon: UserRound },
  // as const 让属性保持精确的字面量类型，并把数组及其内容视为只读。
] as const

// AppShell 是所有登录后页面共用的外壳：顶部导航、页面内容和移动端底部导航。
export function AppShell() {
  // 调用学习心跳 Hook；它没有可供当前组件读取的返回值，只负责产生副作用。
  useLearningHeartbeat()
  // navigate('/path') 可以在事件处理函数中主动切换路由。
  const navigate = useNavigate()
  // 查询当前用户；结果包含 data、isLoading、isError 等状态。
  const userQuery = useCurrentUser()
  // 查询会员中心数据，用于显示 Free、Premium 或 Premium Plus。
  const membershipQuery = useMembershipCenter()
  // 查询四类消息各自的未读数量。
  const unreadQuery = useUnreadSummary()
  // 如果查询已有数据，就把四类未读数相加；否则未读总数暂时为 0。
  const unreadTotal = unreadQuery.data
    ? // 三元表达式的真分支：data 存在时执行加法。
      unreadQuery.data.commentsAndMentions +
      unreadQuery.data.interactions +
      unreadQuery.data.system +
      unreadQuery.data.privateMessages
    : // 三元表达式的假分支：首次渲染、数据尚未返回时使用 0。
      0

  // logout 是点击“退出登录”菜单项时执行的箭头函数。
  const logout = () => {
    // 删除本地保存的访问令牌。
    authToken.clear()
    // 清空当前账号在 TanStack Query 中留下的所有缓存，避免下个账号看到旧数据。
    queryClient.clear()
    // 跳转登录页；replace: true 会替换浏览器当前历史记录，避免后退回受保护页面。
    navigate('/login', { replace: true })
  }

  // 返回共享布局的 JSX。
  return (
    // min-h-screen 确保整个布局至少和浏览器视口一样高。
    <div className="min-h-screen">
      {/* fixed 使顶部栏固定在窗口顶部；h-16 表示高度为 4rem。 */}
      <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-[#fb8500] bg-brand-dark/95 text-white shadow-[0_8px_24px_rgba(9,31,61,0.14)] backdrop-blur">
        {/* app-container 控制最大内容宽度；flex 让 Logo、导航和账号区横向排列。 */}
        <div className="app-container flex h-full items-center">
          {/* 点击品牌 Logo 回到首页；NavLink 在目标路由激活时还能提供激活状态。 */}
          <NavLink to="/home" className="flex shrink-0 items-center gap-2">
            {/* 用带背景色的 H 作为文字 Logo。 */}
            <span className="flex size-9 items-center justify-center rounded-xl bg-yellow-300 text-lg font-black text-cyan-950 shadow-sm">
              H
            </span>
            {/* 小屏隐藏完整品牌名，sm 及以上屏幕显示。 */}
            <span className="hidden text-lg font-extrabold tracking-tight sm:block">
              HomeWork
            </span>
          </NavLink>

          {/* 桌面端主导航；默认隐藏，到 md 断点时才使用 flex 显示。 */}
          <nav
            className="ml-10 hidden h-full items-center gap-1 md:flex"
            // aria-label 给读屏软件说明这个 nav 的用途。
            aria-label="主导航"
          >
            {/* map 把 navItems 中每个配置对象转换成一个 NavLink。 */}
            {navItems.map((item) => (
              // 圆括号表示 map 的箭头函数直接返回这段 JSX。
              <NavLink
                // key 帮助 React 稳定识别列表里的每个导航项。
                key={item.to}
                // to 决定点击后前往哪个路由。
                to={item.to}
                // NavLink 允许 className 接收函数，并把当前是否激活传入 isActive。
                className={({ isActive }) =>
                  // cn 合并基础样式和仅在激活时出现的样式。
                  cn(
                    // 所有桌面导航链接都拥有的布局、字号和悬停样式。
                    'relative flex h-full items-center px-3 text-sm font-semibold text-white/45 transition-colors hover:text-white',
                    // && 是条件表达式：只有 isActive 为 true 时才返回后面的样式字符串。
                    isActive &&
                      // 激活项使用白色文字，并通过 after 伪元素绘制底部蓝色短线。
                      'text-white after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[#78b8f2]',
                  )
                }
              >
                {/* 显示当前配置对象的中文标题。 */}
                {item.label}
              </NavLink>
              // map 回调和列表渲染到此结束。
            ))}
          </nav>

          {/* ml-auto 把消息、会员和用户菜单推到顶部栏最右侧。 */}
          <div className="ml-auto flex items-center gap-2">
            {/* 消息入口。 */}
            <NavLink
              to="/messages"
              // 有未读消息时，读屏软件会同时朗读未读数量。
              aria-label={
                unreadTotal ? `我的消息，${unreadTotal}条未读` : '我的消息'
              }
              className="relative flex size-10 items-center justify-center rounded-xl text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              {/* 铃铛图标。 */}
              <Bell className="size-5" />
              {/* 未读数大于 0 时显示红色角标，否则渲染 null，即什么都不显示。 */}
              {unreadTotal ? (
                <span className="absolute right-1 top-1 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-4 text-white">
                  {/* 超过 99 时显示 99+，否则显示实际数字。 */}
                  {unreadTotal > 99 ? '99+' : unreadTotal}
                </span>
              ) : null}
            </NavLink>

            {/* 把会员查询结果交给下方定义的 MembershipBadge 子组件。 */}
            <MembershipBadge
              // 可选链 ?. 避免 data 尚未返回时访问属性报错。
              status={membershipQuery.data?.memberStatus}
              // 加载状态用于显示脉冲占位条。
              isLoading={membershipQuery.isLoading}
            />

            {/* Root 管理 Radix 下拉菜单的开关状态和上下文。 */}
            <DropdownMenu.Root>
              {/* Trigger 是用户点击后打开/关闭菜单的触发器。 */}
              <DropdownMenu.Trigger className="flex items-center gap-2 rounded-xl p-1.5 text-left transition-colors hover:bg-white/10">
                {/* 展示当前用户头像。 */}
                <Avatar
                  // 用户有头像时传入图片地址。
                  src={userQuery.data?.avatarUrl}
                  // 没有图片时，Avatar 可以根据用户名生成文字占位。
                  name={userQuery.data?.displayName}
                  className="size-8"
                />
                {/* 用户名只在 lg 及以上显示，过长时用 truncate 省略。 */}
                <span className="hidden max-w-28 truncate text-sm font-semibold lg:block">
                  {/* 有用户数据就显示昵称，否则显示加载提示。 */}
                  {userQuery.data?.displayName || '加载中…'}
                </span>
                {/* 菜单图标同样只在 lg 及以上显示。 */}
                <Menu className="hidden size-4 text-white/60 lg:block" />
              </DropdownMenu.Trigger>
              {/* Portal 把菜单内容挂载到页面顶层，避免被父元素 overflow 裁切。 */}
              <DropdownMenu.Portal>
                {/* Content 是弹出的菜单面板。 */}
                <DropdownMenu.Content
                  // align="end" 让菜单右边缘与触发器右边缘对齐。
                  align="end"
                  // 菜单与触发器之间保留 8px 距离。
                  sideOffset={8}
                  className="z-50 min-w-48 rounded-xl border border-line bg-surface p-1.5 text-ink shadow-xl"
                >
                  {/* MenuLink 是文件下方封装的可跳转菜单项。 */}
                  <MenuLink to="/me">个人中心</MenuLink>
                  <MenuLink to="/me/edit">修改资料</MenuLink>
                  <MenuLink to="/messages">我的消息</MenuLink>
                  <MenuLink to="/membership/orders">全部订单</MenuLink>
                  {/* Separator 在普通菜单项和退出操作之间绘制分隔线。 */}
                  <DropdownMenu.Separator className="my-1 h-px bg-line" />
                  {/* 退出登录使用原生的 Radix Item，因为它执行函数而不是路由跳转。 */}
                  <DropdownMenu.Item
                    // 用户选择该项时执行上面定义的 logout。
                    onSelect={logout}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger outline-none hover:bg-danger-soft"
                  >
                    {/* 退出图标和文字。 */}
                    <LogOut className="size-4" />
                    退出登录
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>
      </header>

      {/* pt-16 给固定顶部栏留出空间；移动端额外留出底部导航空间。 */}
      <main className="pb-24 pt-16 md:pb-10">
        {/* Outlet 是子路由占位符：HomePage、题库页等会被 React Router 渲染在这里。 */}
        <Outlet />
      </main>

      {/* 移动端底部主导航；md:hidden 表示 md 及以上隐藏。 */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid h-[4.5rem] grid-cols-5 border-t border-line bg-surface/97 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,31,61,0.06)] backdrop-blur md:hidden"
        // 为读屏软件说明这是移动端主导航。
        aria-label="移动端主导航"
      >
        {/* 移动端复用同一个 navItems 数组，避免维护两份菜单数据。 */}
        {navItems.map((item) => {
          // 把配置中的图标组件重命名为大写 Icon，才能写成 <Icon />。
          const Icon = item.icon
          // 每个配置对象返回一个带图标和文字的导航链接。
          return (
            <NavLink
              key={item.to}
              to={item.to}
              // 根据 isActive 动态切换普通颜色和品牌色。
              className={({ isActive }) =>
                cn(
                  // 移动导航项纵向排列图标和文字。
                  'flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted',
                  // 当前路由对应的链接使用品牌色。
                  isActive && 'text-brand',
                )
              }
            >
              {/* 动态渲染当前导航项配置的图标。 */}
              <Icon className="size-5" />
              {/* 显示当前导航项文字。 */}
              {item.label}
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}

// MenuLink 封装用户下拉菜单中重复出现的“选择后跳转”行为。
function MenuLink({ to, children }: { to: string; children: React.ReactNode }) {
  // 获取命令式导航函数。
  const navigate = useNavigate()
  // 返回一个 Radix 下拉菜单项。
  return (
    <DropdownMenu.Item
      // 选择菜单项时跳转到父组件传入的 to 地址。
      onSelect={() => navigate(to)}
      className="cursor-pointer rounded-lg px-3 py-2 text-sm text-ink outline-none hover:bg-brand-soft"
    >
      {/* children 是写在 <MenuLink>开始与结束标签之间的内容。 */}
      {children}
    </DropdownMenu.Item>
  )
}

// MembershipBadge 根据加载状态和会员数字状态显示不同标签。
function MembershipBadge({
  // status 是后端返回的会员状态数字。
  status,
  // isLoading 表示会员信息是否仍在请求中。
  isLoading,
  // 冒号后面的对象是这两个 props 的 TypeScript 类型定义。
}: {
  // ? 表示 status 可选，因为第一次渲染时查询数据可能还不存在。
  status?: number
  // isLoading 必须是布尔值。
  isLoading: boolean
}) {
  // 请求尚未完成时提前返回一个带脉冲动画的占位条。
  if (isLoading) {
    return (
      // animate-pulse 让占位条明暗变化，提示用户内容正在加载。
      <span className="h-7 w-16 animate-pulse rounded-full bg-white/15 sm:w-20" />
    )
  }

  // 后端状态 2 代表 Premium Plus。
  if (status === 2) {
    return (
      // 点击会员标签进入会员中心。
      <Link to="/membership/center" aria-label="进入会员中心">
        {/* 使用 Premium Plus 对应的金色标签样式。 */}
        <Badge className="border-[#d4b46d] bg-amber-100 text-[#77500d] transition hover:-translate-y-0.5">
          Premium Plus
        </Badge>
      </Link>
    )
  }

  // 后端状态 1 代表 Premium。
  if (status === 1) {
    return (
      // Premium 用户同样点击后进入会员中心。
      <Link to="/membership/center" aria-label="进入会员中心">
        {/* 普通 Premium 使用略浅的金色边框和主题文字颜色。 */}
        <Badge className="border-[#dfc98f] bg-premium-soft text-premium transition hover:-translate-y-0.5">
          Premium
        </Badge>
      </Link>
    )
  }

  // 非加载状态且不是 1 或 2 时，按免费用户处理。
  return (
    // 免费用户点击标签前往会员购买介绍页。
    <Link to="/membership" aria-label="了解 Premium 会员">
      {/* Free 使用 Badge 的默认样式。 */}
      <Badge className="transition hover:-translate-y-0.5">Free</Badge>
    </Link>
  )
}
