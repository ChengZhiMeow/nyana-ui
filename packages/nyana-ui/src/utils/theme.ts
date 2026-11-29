export type NyThemeName = 'light' | 'dark'

export interface NySetThemeOptions {
  // false 时直接换色, 不做淡入淡出 (首次加载页面时用)
  animate?: boolean
}

const SWITCHING_CLASS = 'ny-theme-switching'

let switchId = 0

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> }
}

// 把主题写到 <html data-theme>. 不给每个元素各自做颜色过渡: 各组件自带的过渡时长不同,
// 继承来的文字颜色还会层层追赶父元素, 越深的元素变得越慢. 这里关掉切换期间的所有过渡,
// 用 View Transitions 把旧页面截图整体淡出成新页面, 整页同一速度; 浏览器不支持时直接换色.
export function setDocumentTheme(next: NyThemeName, options: NySetThemeOptions = {}): void {
  if (typeof document === 'undefined') {
    return
  }

  const root = document.documentElement

  if (root.getAttribute('data-theme') === next) {
    return
  }

  const id = ++switchId
  const finish = () => {
    if (id === switchId) {
      root.classList.remove(SWITCHING_CLASS)
    }
  }

  root.classList.add(SWITCHING_CLASS)

  const doc = document as ViewTransitionDocument
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const commit = () => root.setAttribute('data-theme', next)

  if (options.animate !== false && !reduceMotion && typeof doc.startViewTransition === 'function') {
    doc.startViewTransition(commit).finished.finally(finish)
    return
  }

  commit()
  // 先让浏览器按新颜色算一遍样式, 再恢复过渡, 否则各组件还会从旧颜色慢慢过渡过来
  void root.offsetWidth
  requestAnimationFrame(() => requestAnimationFrame(finish))
}
