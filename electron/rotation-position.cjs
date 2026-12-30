// 与 rhizome 桌面歌词一致，使用当前显示器的逻辑像素和水平、垂直中线。
function snapDistance(value) {
  if (typeof value==='string' && value.trim()) value=Number(value)
  return Number.isFinite(value) ? Math.max(0, Math.min(64, Math.round(value))) : 12
}
function position(rect, display, distance=0) {
  const cx = Math.round(display.x+(display.width-rect.width)/2)
  const cy = Math.round(display.y+(display.height-rect.height)/2)
  const offsetX = rect.x-cx
  const offsetY = rect.y-cy
  const snapX = distance>0 && Math.abs(offsetX)<=distance
  const snapY = distance>0 && Math.abs(offsetY)<=distance
  return {offsetX,offsetY,snapX,snapY,x:snapX?cx:rect.x,y:snapY?cy:rect.y}
}

// 改变行数、切换宽度和重新打开时，保留用户已经对齐的轴，避免奇偶高度转换累积误差。
function resized(rect, display, width, height) {
  const area = display.workArea
  const old = position(rect, display.bounds)
  const center = position({ ...rect,width,height },display.bounds,Infinity)
  const right = area.x+area.width
  const bottom = area.y+area.height
  const x = old.offsetX===0 ? center.x : rect.x===area.x ? area.x :
    rect.x+rect.width===right ? right-width : rect.x+Math.round((rect.width-width)/2)
  const y = old.offsetY===0 ? center.y : rect.y+rect.height===bottom ? bottom-height : rect.y
  return {width,height,x:Math.max(area.x,Math.min(x,right-width)),y:Math.max(area.y,Math.min(y,bottom-height))}
}
module.exports = { snapDistance, position, resized }
