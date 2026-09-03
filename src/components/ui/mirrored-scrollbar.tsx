import type { Ref } from 'react'
import { cn } from '@/lib/utils'

interface MirroredScrollbarProps {
  scrollRef: Ref<HTMLDivElement>
  scrollWidth: number
  onScroll: () => void
  className?: string
}

// Barrinha fina de scroll horizontal, pra usar em cima de uma tabela e
// espelhar o scroll dela (ver useMirroredScroll).
export function MirroredScrollbar({ scrollRef, scrollWidth, onScroll, className }: MirroredScrollbarProps) {
  return (
    <div ref={scrollRef} onScroll={onScroll} className={cn('overflow-x-auto overflow-y-hidden h-2.5', className)}>
      <div style={{ width: scrollWidth, height: 1 }} />
    </div>
  )
}
