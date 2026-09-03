import { useEffect, useRef, useState } from 'react'

// Espelha o scroll horizontal de uma tabela numa barrinha fina acima dela —
// evita ter que rolar a tabela inteira pra baixo só pra mover os lados
// quando ela tem muita linha. `tableElRef` vai no `ref` do componente
// Table (o <table> em si, pra medir a largura real do conteúdo);
// `bodyScrollRef` vai no `containerRef` do Table (o container que rola de
// verdade); `topScrollRef` vai na barrinha de cima.
export function useMirroredScroll() {
  const tableElRef = useRef<HTMLTableElement>(null)
  const bodyScrollRef = useRef<HTMLDivElement>(null)
  const topScrollRef = useRef<HTMLDivElement>(null)
  const [scrollWidth, setScrollWidth] = useState(0)
  const activeScroller = useRef<'top' | 'body' | null>(null)

  useEffect(() => {
    const tableEl = tableElRef.current
    if (!tableEl) return
    const observer = new ResizeObserver(() => {
      setScrollWidth(bodyScrollRef.current?.scrollWidth ?? 0)
    })
    observer.observe(tableEl)
    return () => observer.disconnect()
  }, [])

  function handleTopScroll() {
    if (activeScroller.current === 'body') { activeScroller.current = null; return }
    if (!bodyScrollRef.current || !topScrollRef.current) return
    activeScroller.current = 'top'
    bodyScrollRef.current.scrollLeft = topScrollRef.current.scrollLeft
  }

  function handleBodyScroll() {
    if (activeScroller.current === 'top') { activeScroller.current = null; return }
    if (!bodyScrollRef.current || !topScrollRef.current) return
    activeScroller.current = 'body'
    topScrollRef.current.scrollLeft = bodyScrollRef.current.scrollLeft
  }

  return { tableElRef, bodyScrollRef, topScrollRef, scrollWidth, handleTopScroll, handleBodyScroll }
}
