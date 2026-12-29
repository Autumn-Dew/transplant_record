// SVG foreignObject 在高倍导出时可能将字形宽度向上取整，导致原本单行的标题最后一个字换行。
// 只在复制出来的节点上保留已确定的单行，原来需要折行的长文本仍按原布局渲染。
export function keepSingleLines(source, selector) {
  const single = Array.from(source.querySelectorAll(selector), el => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const lines = [...range.getClientRects()].filter(r => r.width && r.height)
    return lines.length === 1
  })
  return clone => {
    clone.querySelectorAll(selector).forEach((el, index) => {
      if (single[index]) el.style.setProperty('white-space', 'nowrap', 'important')
    })
  }
}
