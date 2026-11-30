import { ref } from 'vue'

export interface NyDragSortOptions {
  /** 当前顺序 (每个条目的 id) */
  ids: () => string[]
  /** 把 from 挪到 to 所在的位置 */
  move: (from: string, to: string) => void
  /** 松手后顺序有变化才调用, 用来保存 */
  save: () => void
}

// 原生拖拽排序: 拖动经过别的条目时立刻把被拖的条目挪过去, 松手后顺序有变化才调用 save.
// 条目上绑定 draggable + dragstart / dragover / dragend; 从拖动手柄开始拖时, 拖动预览用整行
// (最近的 [data-drag-row] 或 tr).
export function useDragSort(options: NyDragSortOptions) {
  const dragging = ref('')
  let before = ''

  function start(id: string, event: DragEvent) {
    dragging.value = id
    before = options.ids().join(',')

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', id)

      const handle = event.currentTarget as HTMLElement | null
      const row = handle?.closest<HTMLElement>('[data-drag-row], tr')

      if (row && row !== handle) {
        event.dataTransfer.setDragImage(row, 16, 16)
      }
    }
  }

  function over(id: string, event: DragEvent) {
    if (!dragging.value) {
      return
    }

    event.preventDefault()

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move'
    }

    if (id && id !== dragging.value) {
      options.move(dragging.value, id)
    }
  }

  function end() {
    if (!dragging.value) {
      return
    }

    dragging.value = ''

    if (options.ids().join(',') !== before) {
      options.save()
    }
  }

  return { dragging, start, over, end }
}

/** 返回把 from 挪到 to 所在位置后的新列表; 找不到时原样返回 */
export function moveItem<T>(list: T[], key: (item: T) => string, from: string, to: string): T[] {
  const next = [...list]
  const source = next.findIndex((item) => key(item) === from)
  const target = next.findIndex((item) => key(item) === to)

  if (source < 0 || target < 0) {
    return list
  }

  const [item] = next.splice(source, 1)
  next.splice(target, 0, item!)

  return next
}
