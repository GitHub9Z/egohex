/** 仅用于页面跳转时传递的 UI 状态。浏览器拒绝会话存储时，临时值只保留到刷新。 */
export function createUiSession(getStorage: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  const fallback = new Map<string, string | null>()

  function write(key: string, value: string | null) {
    try {
      const storage = getStorage()
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
      fallback.delete(key)
    } catch {
      // 删除失败也要记住该值已被消费，避免重复打开登录框。
      fallback.set(key, value)
    }
  }

  return {
    getItem(key: string) {
      if (fallback.has(key)) return fallback.get(key) ?? null
      try {
        return getStorage().getItem(key)
      } catch {
        return null
      }
    },
    setItem: (key: string, value: string) => write(key, value),
    removeItem: (key: string) => write(key, null),
  }
}

export const uiSession = createUiSession(() => window.sessionStorage)
