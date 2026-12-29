// useQuery 用来读取并缓存服务端数据；useMutation 用来执行会改变服务端数据的操作。
import { useMutation, useQuery } from '@tanstack/react-query'
// 下面这些名字都是 lucide-react 提供的 SVG 图标组件，可以像普通 React 组件一样使用。
import {
  // 向右箭头图标。
  ArrowRight,
  // 书本图标。
  BookOpen,
  // 圆形勾选图标。
  CheckCircle2,
  // 学士帽图标。
  GraduationCap,
  // 闪光图标。
  Sparkles,
  // 用户群组图标。
  Users,
} from 'lucide-react'
// useState 用来保存只属于当前页面、会随交互变化的本地状态。
import { useState } from 'react'
// Link 在不刷新整个网页的情况下切换路由；useNavigate 让代码主动跳转路由。
import { Link, useNavigate } from 'react-router-dom'
// 这是项目自己封装的首页 API 请求函数。
import { getHomePage } from '@/features/home/api'
// import type 表示这里只导入 TypeScript 类型，编译后的 JavaScript 不会包含它。
import type { HotQuestionBank } from '@/features/home/types'
// HitCard 是展示一条社区动态（Hit）的业务组件。
import { HitCard } from '@/features/hit/components/HitCard'
// startCertificateExam 会向后端请求创建一场认证考试。
import { startCertificateExam } from '@/features/question/api'
// cn 用来把多个 className 字符串安全地组合在一起。
import { cn } from '@/shared/lib/cn'
// 这两个工具函数分别负责格式化较大的数量和正确率。
import { formatCount, formatRate } from '@/shared/lib/format'
// 这是自定义 Hook，用 TanStack Query 获取当前登录用户的信息。
import { useCurrentUser } from '@/shared/queries/session'
// 以下是项目封装的通用 UI 组件。
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Dialog } from '@/shared/ui/Dialog'
// 这三个组件分别展示空数据、请求错误和加载骨架屏。
import { EmptyState, ErrorState, PageSkeleton } from '@/shared/ui/AsyncState'

// 这个对象集中保存两类题库区域的配色，避免在 JSX 中重复写大量样式。
const bankSectionTones = {
  // interview 对应“热门面试题库”区域。
  interview: {
    // Card 外边框的 Tailwind class。
    card: 'border-[#bfd0e4]',
    // 下面两个值用于 Card 的行内背景色和边框色。
    background: '#e6eef1',
    border: '#bfd0e4',
    // divide-* 给列表中相邻的行添加分隔线颜色。
    divider: 'divide-[#cad8e8]',
    // 一行题库在鼠标悬停、键盘聚焦、按下时的背景色。
    row: 'hover:bg-[#81b29a] focus-visible:bg-[#d8e5f3] active:bg-[#cadbee]',
    // 每行左侧图标容器的背景、文字和阴影颜色。
    icon: 'bg-[#2f69a4] text-white shadow-[#173f73]/20',
    // 当父元素 group 被悬停或聚焦时，题库标题改变颜色。
    title: 'group-hover:text-white group-focus-visible:text-[#153b68]',
    // 正确率胶囊标签在默认和交互状态下的完整配色。
    accuracy:
      'border-[#abc3dc] bg-white/75 text-[#234f7d] group-hover:border-[#245d96] group-hover:bg-[#245d96] group-hover:text-white group-focus-visible:border-[#245d96] group-focus-visible:bg-[#245d96] group-focus-visible:text-white',
    // 鼠标悬停时，题库行左侧出现的小竖条颜色。
    rail: 'bg-[#245d96]',
    // 区域标题前面小圆点的颜色。
    heading: 'bg-[#2f69a4]',
  },
  // certification 对应“热门认证题库”，字段含义与 interview 完全相同，只是配色不同。
  certification: {
    card: 'border-[#cbd5e8]',
    background: '#edf1fa',
    border: '#cbd5e8',
    divider: 'divide-[#d5ddec]',
    row: 'hover:bg-[#2a9d8f] focus-visible:bg-[#dce4f2] active:bg-[#ced9e9]',
    icon: 'bg-[#536fa4] text-white shadow-[#314b7c]/20',
    title: 'group-hover:text-white group-focus-visible:text-[#2d4777]',
    accuracy:
      'border-[#b8c8e0] bg-white/75 text-[#405985] group-hover:border-[#405d91] group-hover:bg-[#405d91] group-hover:text-white group-focus-visible:border-[#405d91] group-focus-visible:bg-[#405d91] group-focus-visible:text-white',
    rail: 'bg-[#405d91]',
    heading: 'bg-[#536fa4]',
  },
  // as const 让 TypeScript 保留每个字符串的精确字面量类型，并把属性视为只读。
} as const

// 为最新 Hit 卡片准备四组交替使用的颜色。
const hitTones = [
  // 每项都包含背景色和边框色。
  { background: '#f6f9fd', border: '#d5e1ef' },
  { background: '#f2f7fc', border: '#ccdcec' },
  { background: '#f5f8fc', border: '#d8e2ef' },
  { background: '#723d46', border: '#ced9ec' },
  // 同样用 as const 保留只读且精确的颜色值类型。
] as const

// export 让路由文件可以导入这个组件；函数返回的 JSX 就是首页界面。
export function HomePage() {
  // navigate 是一个函数，调用 navigate('/路径') 就能在代码中跳转页面。
  const navigate = useNavigate()
  // 发起“当前用户”查询，返回 data、isLoading、isError 等查询状态。
  const currentUser = useCurrentUser()
  // certificateBank 保存用户当前选中的认证题库；null 表示没有选中，弹窗关闭。
  // 泛型表示状态只能是 HotQuestionBank 对象或 null，初始值是 null。
  const [certificateBank, setCertificateBank] = useState<HotQuestionBank | null>(null)
  // useMutation 管理“创建认证考试”这个写操作的等待、成功和失败状态。
  // mutate(bankId) 被调用时，TanStack Query 会执行 startCertificateExam(bankId)。
  const examMutation = useMutation({
    mutationFn: startCertificateExam,
    // 后端成功创建考试后，exam 是后端返回的考试信息。
    onSuccess: (exam) => {
      // 清除已选题库，从而关闭选择模式的弹窗。
      setCertificateBank(null)
      // 使用返回的 sessionId 跳转到新创建的考试页面。
      navigate(`/banks/certification/exams/${exam.sessionId}`)
    },
  })
  // useQuery 管理首页主数据的请求、缓存、加载和错误状态。
  const homeQuery = useQuery({
    // queryKey 是这份缓存的唯一标识，其他代码可通过它查找或使缓存失效。
    queryKey: ['home'],
    // queryFn 是实际请求数据的异步函数。
    queryFn: getHomePage,
  })

  // 请求尚未完成时提前 return，只显示加载骨架屏，不继续执行后面的正常页面 JSX。
  if (homeQuery.isLoading) {
    return (
      // app-container 控制页面最大宽度，py-8 添加上下内边距。
      <div className="app-container py-8">
        {/* PageSkeleton 是项目统一的页面加载占位组件。 */}
        <PageSkeleton />
      </div>
    )
  }

  // 请求失败或没有拿到 data 时，也提前 return 错误界面。
  if (homeQuery.isError || !homeQuery.data) {
    return (
      <div className="app-container py-8">
        {/* 点击 ErrorState 的重试按钮时，重新执行首页查询。 */}
        <ErrorState onRetry={() => void homeQuery.refetch()} />
      </div>
    )
  }

  // 前面已经排除了没有 data 的情况，所以这里 data 一定存在，并且类型会被自动收窄。
  const data = homeQuery.data

  // 以下是首页正常状态下返回的完整 JSX。
  return (
    // 最外层容器负责页面宽度、定位上下文、横向溢出裁切和响应式上下间距。
    <div className="app-container relative isolate overflow-x-clip py-7 sm:py-9">
      {/* 这个空 span 只负责绘制右侧模糊的圆形背景装饰。 */}
      <span
        // absolute 绝对定位；hidden sm:block 表示小屏隐藏、sm 及以上显示。
        className="pointer-events-none absolute -right-28 top-72 -z-10 hidden size-72 rounded-full bg-[#cbdcf1]/55 blur-3xl sm:block"
        // aria-hidden 告诉读屏软件忽略纯装饰元素。
        aria-hidden="true"
      />
      {/* 第二个模糊圆形装饰位于页面左侧。 */}
      <span
        className="pointer-events-none absolute -left-32 top-[38rem] -z-10 hidden size-64 rounded-full bg-[#d9e7f6]/55 blur-3xl sm:block"
        aria-hidden="true"
      />

      {/* 首页顶部欢迎区域；group 让内部元素能通过 group-hover 响应父级悬停。 */}
      <section className="group relative overflow-hidden rounded-3xl border border-[#284f7c] bg-[linear-gradient(125deg,#102f59_0%,#174878_55%,#276b9e_100%)] px-6 py-7 text-white shadow-[0_18px_46px_rgba(13,45,86,0.18)] transition-[transform,box-shadow] duration-300 ease-[var(--ease-out-ui)] hover:-translate-y-0.5 hover:shadow-[0_24px_58px_rgba(13,45,86,0.24)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:px-8 sm:py-9">
        {/* 右上角的装饰圆环，悬停欢迎区域时会旋转并放大。 */}
        <div className="absolute -right-10 -top-20 size-64 rounded-full border-[34px] border-white/25 transition-transform duration-700 group-hover:rotate-30 group-hover:scale-210 motion-reduce:transition-none" />
        {/* 大屏幕下显示的第二个模糊装饰圆。 */}
        <div className="absolute -bottom-20 right-44 hidden size-44 rounded-full bg-[#72b7e8]/20 blur-sm transition-transform duration-300 group-hover:-translate-x-4 group-hover:-translate-y-2 lg:block" />
        {/* relative 让文字显示在绝对定位的装饰之上；max-w-2xl 限制文字宽度。 */}
        <div className="relative max-w-2xl">
          {/* 欢迎区域上方的小标签。 */}
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-[#dbeafe] shadow-sm backdrop-blur">
            {/* size-3.5 同时设置图标的宽和高。 */}
            <Sparkles className="size-3.5 text-[#7ec8ff]" />
            今天也向前一点
          </p>
          {/* 首页主标题。 */}
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {/* 可选链 ?. 避免 currentUser.data 不存在时报错；三元表达式根据昵称决定文案。 */}
            {currentUser.data?.displayName
              ? // 有昵称时用模板字符串插入昵称。
                `${currentUser.data.displayName}，欢迎回来`
              : // 没有昵称或用户数据仍在加载时使用通用文案。
                '欢迎回到 HomeWork'}
          </h1>
          {/* 主标题下面的说明文字。 */}
          <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100/80 sm:text-base">
            从一道题开始，或者看看大家最近在讨论什么。
          </p>
          {/* flex-wrap 允许两个入口按钮在窄屏幕上换行。 */}
          <div className="mt-5 flex flex-wrap gap-3">
            {/* Link 会在 SPA 内导航到面试题库，不会让浏览器整页刷新。 */}
            <Link
              // to 指定目标路由。
              to="/banks/interview"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-brand-dark shadow-sm transition-[background-color,transform,box-shadow] duration-150 ease-[var(--ease-out-ui)] hover:-translate-y-0.5 hover:bg-[#eef6ff] hover:shadow-lg active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none"
            >
              {/* 链接左侧的书本图标。 */}
              <BookOpen className="size-4 transition-transform duration-300 group-hover:-rotate-3" />
              开始面试练习
            </Link>
            {/* 第二个 Link 导航到认证题库列表。 */}
            <Link
              to="/banks/certification"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-bold text-white backdrop-blur transition-[background-color,border-color,transform,box-shadow] duration-150 ease-[var(--ease-out-ui)] hover:-translate-y-0.5 hover:border-white/45 hover:bg-white/18 hover:shadow-lg active:translate-y-0 active:scale-[0.97] motion-reduce:transition-none"
            >
              {/* 链接左侧的学士帽图标。 */}
              <GraduationCap className="size-4" />
              浏览认证题库
            </Link>
          </div>
        </div>
      </section>

      {/* 题库区域使用 Grid：默认一列，lg 大屏幕时变成两列。 */}
      <div className="mt-7 grid gap-8 lg:grid-cols-2">
        {/* BankSection 是文件下方定义的可复用题库列表组件。 */}
        <BankSection
          // 传给子组件的区域标题。
          title="热门面试题库"
          // 把 BookOpen 组件本身作为 prop 传递，而不是传 <BookOpen /> 元素。
          icon={BookOpen}
          // slice(0, 5) 取数组前五项，并且不会修改原数组。
          banks={data.interviewQuestionBankVOList.slice(0, 5)}
          // “查看更多”链接的目标地址。
          moreTo="/banks/interview"
          // tone 决定子组件从 bankSectionTones 中使用哪一套配色。
          tone="interview"
          // 子组件把被点击的 bank 传回来，然后跳转到该题库的练习页。
          onSelect={(bank) =>
            navigate(`/banks/interview/${bank.bankId}/practice`)
          }
        />
        {/* 第二个题库区域展示认证题库。 */}
        <BankSection
          title="热门认证题库"
          icon={GraduationCap}
          banks={data.certificateQuestionBankVOList.slice(0, 5)}
          moreTo="/banks/certification"
          tone="certification"
          // setCertificateBank 本身就是接收 bank 并更新状态的函数，所以可以直接作为回调传递。
          onSelect={setCertificateBank}
        />
      </div>

      {/* 最新 Hit 区域。 */}
      <section className="relative mt-8 overflow-hidden rounded-3xl border border-[#c6d8ea] bg-[#eaf2fa]/85 p-4 shadow-[0_14px_38px_rgba(15,47,82,0.07)] sm:p-5">
        {/* 纯视觉用途的右上角圆环。 */}
        <span
          className="pointer-events-none absolute -right-12 -top-16 size-44 rounded-full border-[28px] border-b-teal-200/30"
          aria-hidden="true"
        />
        {/* relative 让真实内容位于装饰元素上方。 */}
        <div className="relative">
          {/* 复用区域标题组件。 */}
          <SectionHeading
            title="最新 Hit"
            moreTo="/hits"
            headingTone="bg-[#2b6097]"
          />
          {/* 数字 0 是假值；所以数组有数据时进入 ? 分支，没有数据时进入 : 分支。 */}
          {data.hotPostList.length ? (
            // 有动态时，用响应式 Grid 显示卡片。
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              {/* 先取前十条，再用 map 把每条数据转换成一个 HitCard。 */}
              {data.hotPostList.slice(0, 10).map((post, index) => (
                // 圆括号表示箭头函数直接返回这段 JSX。
                <HitCard
                  // key 帮助 React 在列表更新时识别每一项，必须稳定且唯一。
                  key={post.postId}
                  // 把当前动态对象交给 HitCard 渲染。
                  post={post}
                  // compact 等价于 compact={true}，表示使用紧凑样式。
                  compact
                  className="transition-all duration-300 hover:-translate-y-1 hover:shadow-xl motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  // style 接收 JavaScript 对象，用于设置需要动态计算的行内样式。
                  style={{
                    // % 是取余运算，可让任意数量的卡片循环使用四组颜色。
                    backgroundColor:
                      hitTones[index % hitTones.length].background,
                    borderColor: hitTones[index % hitTones.length].border,
                  }}
                />
              ))}
            </div>
          ) : (
            // 没有任何 Hit 时显示空状态卡片。
            <Card className="mt-4 border-[#ccdceb] bg-white/70">
              <EmptyState
                title="还没有 Hit"
                description="第一条学习动态，或许就从你开始。"
              />
            </Card>
          )}
        </div>
      </section>

      {/* 点击认证题库后显示的“练习模式/考试模式”选择弹窗。 */}
      <Dialog
        // Boolean(value) 把对象或 null 转成布尔值：有选中题库时打开弹窗。
        open={Boolean(certificateBank)}
        // Dialog 请求改变开关状态时调用；关闭时把选中题库清空。
        onOpenChange={(open) => {
          if (!open) setCertificateBank(null)
        }}
        // ?. 安全读取题库名；|| 在左边是假值时使用默认标题。
        title={certificateBank?.bankName || '选择答题模式'}
      >
        {/* 弹窗内容在 sm 以上使用两列。 */}
        <div className="grid gap-3 sm:grid-cols-2">
          {/* 练习模式按钮。 */}
          <button
            // 明确写 type="button"，避免按钮在表单环境中意外提交表单。
            type="button"
            className="group rounded-xl border border-line p-4 text-left transition-colors hover:border-brand hover:bg-stone-500"
            // 点击后跳转到当前认证题库的练习页面。
            onClick={() =>
              navigate(
                `/banks/certification/${certificateBank?.bankId}/practice`,
              )
            }
          >
            <BookOpen className="size-5 text-accent" />
            <span className="mt-3 block font-bold">练习模式</span>
            <span className="mt-1 block text-xs leading-5 text-muted group-hover:text-white">
              逐题作答，提交后立即查看答案。
            </span>
          </button>
          {/* 考试模式按钮。 */}
          <button
            type="button"
            // 正在创建考试时禁用按钮，防止重复提交。
            disabled={examMutation.isPending}
            className=" group rounded-xl border border-line p-4 text-left transition-colors hover:border-brand hover:bg-cyan-700 "
            // 确保题库存在后，调用 mutate(bankId) 创建考试。
            onClick={() => {
              if (certificateBank) examMutation.mutate(certificateBank.bankId)
            }}
          >
            <CheckCircle2 className="size-5 text-brand" />
            <span className="mt-3 block font-bold">考试模式</span>
            <span className="mt-1 block text-xs leading-5 text-muted group-hover:text-white ">
              限时作答，统一交卷后查看成绩。
            </span>
          </button>
        </div>
        {/* mutation 失败时显示错误文案；成功或未执行时渲染 null，即什么都不显示。 */}
        {examMutation.isError ? (
          <p className="mt-3 text-sm text-danger">
            考试场次创建失败，请稍后重试。
          </p>
        ) : null}
      </Dialog>
    </div>
  )
}


// interface 用来描述 BankSection 组件接收的 props 对象必须具有哪些属性。
interface BankSectionProps {
  // title 必须是字符串。
  title: string
  // typeof BookOpen 取得 BookOpen 组件的类型，表示 icon 必须是同类图标组件。
  icon: typeof BookOpen
  // banks 必须是由 HotQuestionBank 对象组成的数组。
  banks: HotQuestionBank[]
  // moreTo 是“查看更多”链接的路由地址。
  moreTo: string
  // keyof 取得 bankSectionTones 的键，因此 tone 只能是 interview 或 certification。
  tone: keyof typeof bankSectionTones
  // onSelect 是函数类型：接收一个题库对象，不要求返回值。
  onSelect: (bank: HotQuestionBank) => void
}

// BankSection 是首页中“热门面试题库”和“热门认证题库”共用的展示组件。
function BankSection({
  // 这里是在函数参数中直接解构 props.title。
  title,
  // 把 props.icon 重命名为首字母大写的 Icon，之后才能写成 <Icon />。
  icon: Icon,
  // 取出题库数组。
  banks,
  // 取出“查看更多”的地址。
  moreTo,
  // 取出当前区域的配色名称。
  tone,
  // 取出点击题库时要调用的回调函数。
  onSelect,
  // BankSectionProps 约束整个参数对象的类型。
}: BankSectionProps) {
  // 用 interview 或 certification 作为对象键，取出对应的配色对象。
  const theme = bankSectionTones[tone]

  // 返回一个完整的题库区域。
  return (
    // section 是有独立主题的一组页面内容，语义比普通 div 更清晰。
    <section>
      {/* 渲染题库区域的标题和“查看更多”链接。 */}
      <SectionHeading
        title={title}
        moreTo={moreTo}
        // 标题圆点的颜色来自当前 theme。
        headingTone={theme.heading}
      />
      {/* Card 包裹题库列表或空状态。 */}
      <Card
        // cn 接收多个 class 字符串，并把它们组合成最终的 className。
        className={cn(
          // 所有题库卡片共同拥有的间距、裁切和阴影样式。
          'mt-4 overflow-hidden shadow-[0_12px_30px_rgba(15,31,61,0.08)]',
          // 根据题库类型动态加入不同的边框 class。
          theme.card,
        )}
        // style 适合传入由 JavaScript 数据动态决定的 CSS 属性。
        style={{
          // 使用当前主题的背景色。
          backgroundColor: theme.background,
          // 使用当前主题的边框色。
          borderColor: theme.border,
        }}
      >
        {/* banks.length 大于 0 时显示列表，等于 0 时显示空状态。 */}
        {banks.length ? (
          // divide-y 给相邻的列表行添加横向分隔线。
          <div className={cn('divide-y', theme.divider)}>
            {/* map 依次读取每个 bank，并为每一个 bank 返回一个按钮。 */}
            {banks.map((bank) => (
              // 每一行用 button 实现，因此整行都可以点击，也支持键盘操作。
              <button
                // React 使用 key 区分列表中的不同题库。
                key={bank.bankId}
                type="button"
                // cn 合并共用布局样式和当前主题的交互样式。
                className={cn(
                  'home-bank-row group relative flex w-full items-center gap-3 overflow-hidden px-4 py-4 text-left transition-all duration-300 active:scale-[0.99] motion-reduce:transition-none',
                  theme.row,
                )}
                // 箭头函数捕获当前 bank；点击后把它传给父组件提供的 onSelect。
                onClick={() => onSelect(bank)}
              >
                {/* 这是题库行最左侧的悬停提示竖条。 */}
                <span
                  className={cn(
                    // 默认 scale-y-0 隐藏；父 button 悬停或键盘聚焦时变为 scale-y-100。
                    'absolute inset-y-2 left-0 w-1 origin-center scale-y-0 rounded-r-full transition-transform duration-300 group-hover:scale-y-100 group-focus-visible:scale-y-100 motion-reduce:transition-none',
                    theme.rail,
                  )}
                  // 这个 span 是装饰元素，不应该被读屏软件朗读。
                  aria-hidden="true"
                />
                {/* 题库类型图标的有色方形容器。 */}
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl shadow-sm transition-all duration-300 group-hover:-rotate-6 group-hover:scale-110 motion-reduce:transition-none',
                    // 图标容器颜色由 theme 决定。
                    theme.icon,
                  )}
                >
                  {/* Icon 实际上是父组件传入的 BookOpen 或 GraduationCap。 */}
                  <Icon className="size-5" />
                </span>
                {/* min-w-0 允许这个 flex 子项缩小；flex-1 让它占据剩余空间。 */}
                <span className="min-w-0 flex-1">
                  {/* 题库名称。 */}
                  <span
                    className={cn(
                      // truncate 会在文字过长时显示省略号。
                      'block truncate text-sm font-bold transition-colors duration-300',
                      theme.title,
                    )}
                  >
                    {/* 花括号表示在 JSX 中插入 JavaScript 表达式的结果。 */}
                    {bank.bankName}
                  </span>
                  {/* 第二行展示所属模块和完成人数，空间不足时可以换行。 */}
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {/* 当前题库所属模块名称。 */}
                    <span>{bank.moduleName}</span>
                    {/* inline-flex 让用户图标和人数文字在同一行对齐。 */}
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" />
                      {/* formatCount 会把人数转换成适合显示的文本。 */}
                      {formatCount(bank.completeCount)} 人完成
                    </span>
                  </span>
                </span>
                {/* 题库行最右侧的正确率胶囊标签。 */}
                <span
                  className={cn(
                    'home-bank-accuracy shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-all duration-300 group-hover:scale-105 motion-reduce:transition-none',
                    // 根据区域类型设置正确率标签的颜色。
                    theme.accuracy,
                  )}
                >
                  {/* {' '} 是在 JSX 中明确插入一个空格，避免格式化后文字粘连。 */}
                  正确率{' '}
                  {/* strong 表示重要文本；formatRate 把小数正确率转换成百分比。 */}
                  <strong className="font-extrabold">
                    {formatRate(bank.avgCorrectRate)}
                  </strong>
                </span>
              </button>
              // map 的回调到此结束。
            ))}
          </div>
        ) : (
          // 题库数组为空时显示统一空状态。
          <EmptyState title="暂无题库" />
        )}
      </Card>
    </section>
  )
}

// SectionHeading 是首页各区域共用的“小圆点 + 标题 + 查看更多”标题栏。
function SectionHeading({
  // 标题文本。
  title,
  // “查看更多”要前往的路由地址。
  moreTo,
  // 如果调用者不传 headingTone，就默认使用项目品牌背景色。
  headingTone = 'bg-brand',
  // 这里直接用对象类型描述 props；? 表示 headingTone 是可选属性。
}: {
  title: string
  moreTo: string
  headingTone?: string
}) {
  // 返回标题栏 JSX。
  return (
    // flex 把标题和按钮排在一行；justify-between 把它们推向两端。
    <div className="flex items-center justify-between">
      {/* 左侧二级标题。 */}
      <h2 className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
        {/* 标题前的小圆点。 */}
        <span
          // cn 把固定的圆点样式和调用者传入的颜色合并。
          className={cn('size-2.5 rounded-full shadow-sm', headingTone)}
          aria-hidden="true"
        />
        {/* 插入调用者传入的标题文本。 */}
        {title}
      </h2>
      {/* asChild 让 Button 不额外渲染 button，而是把按钮样式和行为交给内部 Link。 */}
      <Button asChild variant="ghost" size="sm">
        {/* 实际渲染出来的是可导航的 Link，因此不会出现 button 嵌套链接的问题。 */}
        <Link
          // 目标地址由调用者决定。
          to={moreTo}
          className="transition-all duration-300 hover:-translate-y-0.5"
        >
          查看更多
          {/* 文字右侧的小箭头。 */}
          <ArrowRight className="size-3.5" />
        </Link>
      </Button>
    </div>
  )
}
