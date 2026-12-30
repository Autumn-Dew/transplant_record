const { ipcRenderer } = require('electron')
function distance(n,before,after) {
  return (n===0 ? '' : n<0 ? before+' ' : after+' ')+Math.abs(n)+' px'
}
ipcRenderer.on('rotation:guides', (_, {offsetX,offsetY,snapX,snapY}) => {
  document.getElementById('offsetX').textContent = distance(offsetX,'左','右')
  document.getElementById('offsetY').textContent = distance(offsetY,'上','下')
  document.body.classList.toggle('x',snapX)
  document.body.classList.toggle('y',snapY)
})
