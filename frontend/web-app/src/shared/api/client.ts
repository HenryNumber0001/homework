// axios 负责发送 HTTP 请求，AxiosError 用于识别它抛出的错误。
import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import { queryClient } from '@/app/query-client'
import { authToken } from '@/features/auth/token'
import { ApiError } from '@/shared/api/errors'
import type { ApiResult } from '@/shared/api/result'

// 创建 Axios 对象
const apiClient = axios.create({
  // 接口函数只需传相对路径。基础路径优先读取环境变量，默认使用 /api。
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  // 请求等待超过 15 秒时，Axios 会结束等待并抛出超时错误。
  timeout: 15_000,
})

// 注册请求拦截器
apiClient.interceptors.request.use((config) => {
  const token = authToken.get()
  if (token) {
    // 后端从 Authorization 请求头读取 Bearer 令牌来验证用户身份。
    config.headers.Authorization = `Bearer ${token}`
  }
  // 返回配置，让 Axios 继续发送请求。
  return config
})

// 定义会话过期处理方法
// 后端返回认证类业务错误时，清理旧会话并引导用户重新登录。
function expireSession() {
  //如果 token 已经不存在，直接结束掉 expireSession() 方法
  if (!authToken.get()) return

  // 清理用户的登录凭证
  authToken.clear()
  // 清理用户的查询缓存，避免换账号后读到上一位用户的数据
  queryClient.clear()

  const currentUrl = `${window.location.pathname}${window.location.search}`

  //这是 JavaScript 提供的 URL 编码方法。之所以需要编码，是因为你需要将一个包含查询参数的 URL，作为另一个 URL 的查询参数。
  //比如，currentUrl = /questions?page=2&size=10，编码之后：%2Fquestions%3Fpage%3D2%26size%3D10
  //最终跳转地址：/login?redirect=%2Fquestions%3Fpage%3D2%26size%3D10
  const redirect = encodeURIComponent(currentUrl)
  window.location.replace(`/login?redirect=${redirect}`)
}

// 定义统一的请求方法
// T 表示响应体 data 字段的类型。因为函数用 async 声明，调用者得到的是 Promise<T>。
export async function apiRequest<T>(config: AxiosRequestConfig) {
  try {
    // 等待 Axios 完成请求。它默认接受 HTTP 2xx，HTTP 错误、网络失败和超时会进入 catch。
    // 这里正常应该返回 Promise<AxiosResponse<ApiResult<T>>>
    // 因为request的泛型全称应该是 <ApiResult<T>,AxiosResponse<ApiResult<T>>,any>
    // 注意：当await apiClient.request<ApiResult<T>>(config)抛出 error时，await 不会把 error 赋值给 response，而是在这一行抛出它，然后立即进入下面的catch
    const response = await apiClient.request<ApiResult<T>>(config)
    // response.data 是整个 JSON 响应体，包含业务码 code、提示 message 和业务数据 data。
    const result = response.data

    // HTTP 请求成功后，再用响应体里的业务码判断操作是否成功。
    if (result.code !== 200) {
      const error = new ApiError(result.message || '请求失败', result.code)
      // 未登录或令牌过期、无效时清理会话。其他业务错误交给调用者展示。
      if (error.isAuthenticationError) expireSession()
      // 这里的 throw 先进入本函数下方的 catch。
      throw error
    }
    // 业务成功时只返回内层 data。Promise 以这个值完成，验证码接口返回的就是票据字符串。
    return result.data
  } catch (error) {
    // 已封装成 ApiError 时保留原有提示和业务码
    // 再次抛出后，错误离开 async 函数，返回到 接收函数的返回值 Promise对象，比如 mutationFn 的返回值 Promise对象
    if (error instanceof ApiError) throw error

    if (error instanceof AxiosError) {
      // Axios 报错时仍可能收到后端响应，例如 HTTP 4xx。断网时 response 可能为空
      // 这行判断后端错误响应中是否包含有效的业务码
      const result = error.response?.data as ApiResult<unknown> | undefined

      // 如果 result === undefined，表示 result 不存在，result?.code === false
      // 如果 result !== undefined, 表示 result 存在，那么 result?.code === true
      if (result?.code) {
        // 最终还是把 Axios 错误和后端返回的数据统一包装成项目自己的 ApiError
        const apiError = new ApiError(
          result.message || '请求失败',
          result.code,
          error.response?.status,
        )
        if (apiError.isAuthenticationError) expireSession()
        //并最终还是抛出项目自定义的 apiError
        throw apiError
      }

      // 当 result?.code === false，走这里
      // 注意：没有业务码，response 和 response.status 和 response.data 仍然可能存在
      throw new ApiError(
        error.code === 'ECONNABORTED'
          ? '请求超时，请稍后重试'
          : '网络连接失败，请检查后端服务',
        undefined,
        error.response?.status,
      )
    }

    // 其余异常统一转成 ApiError，让页面可以用相同的方式读取错误提示。
    throw new ApiError('请求失败，请稍后重试')
  }
}
