// 「望海」双联海报。把矢量图直接放进皮肤包，离线导入和导出 PNG 都不需要额外素材。
function seascape(night) {
  const sky = night ? '#0b2236' : '#f8f1df'
  const glow = night ? '#346477' : '#ffdbad'
  const far = night ? '#305363' : '#c9bfa4'
  const near = night ? '#15384b' : '#72908c'
  const ink = night ? '#081b2c' : '#173c46'
  const light = night ? '#ffe3a3' : '#fff3cd'
  const orange = night ? '#f8ca77' : '#ee572c'
  const sun = night ? 454 : 619
  const stars = night ? Array.from({ length: 34 }, (_, i) =>
    `<circle cx="${(i * 83 + 277) % 900}" cy="${(i * 31 + 12) % 53}" r="${i % 3 ? '.6' : '1'}" fill="${light}" opacity=".68"/>`
  ).join('') : ''
  const ripples = Array.from({ length: 46 }, (_, i) => {
    const x = (i * 143 % 540) + 360
    const y = 62 + i * 13 % 18
    return `M${x} ${y}h${i % 9 + 4}`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="80" viewBox="0 0 900 80" preserveAspectRatio="none">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${glow}"/></linearGradient>
      <linearGradient id="mist"><stop offset=".26" stop-color="${sky}"/><stop offset=".49" stop-color="${sky}" stop-opacity="0"/></linearGradient>
      <linearGradient id="sea" x2="0" y2="1"><stop stop-color="${near}"/><stop offset="1" stop-color="${ink}"/></linearGradient>
    </defs>
    <path fill="url(#sky)" d="M0 0H900V80H0z"/>
    ${stars}
    <circle cx="${sun}" cy="37" r="30" fill="${orange}"/>
    <circle cx="${sun}" cy="37" r="34" stroke="${orange}" stroke-opacity=".55" fill="none"/>
    <path fill="${light}" opacity=".65" d="M287 22h108l-57 2zM481 32h82l-31 2zM650 18h123l-82 2zM551 43h86l-35 2z"/>
    <path fill="${far}" d="M207 63l62-20 18 2 41-13 37 9 18-2 32 11 38-12 16 4 17-2 30 10 44-5 32 9 64-14 19 4 51-17 29 10 66-14 95 35v16H207z"/>
    <path fill="${near}" d="M221 69l94-21 38 3 34-9 46 11 39-3 12 4 78 6 101-9 37-11 33 4 35-13 31 12 101-21v50z"/>
    <path fill="url(#sea)" d="M200 60H900V80H200z"/>
    <path fill="none" stroke="${light}" stroke-width=".7" opacity=".55" d="${ripples}"/>
    <path fill="${orange}" opacity=".87" transform="translate(${sun} 0)" d="M-32 60h64l-29 2h-16zM-18 64h45l-40 1zM-27 67h40l-30 1zM-6 70h27l-21 1zM-17 74H9l-21 1zM-10 78h26v1h-26z"/>
    <path fill="${ink}" d="M900 36l-30 8-9 5-36-2-12 4-23-1-37 8-21 1-11 6-34 3-37 12h250zM200 35l111 17 22-2 28 8 31 1 24 5 29 2 34 14H200z"/>
    <path fill="url(#mist)" d="M0 0H900V80H0z"/>
    <g transform="translate(${night ? 564 : 798} ${night ? 3 : 0})">
      <path fill="${ink}" d="M-32 62l16-7 11-1 8-5 25 7 10 6zM-6 55l3-28h6l3 28zM-5 26h10v3H-5zM-4 25v-6l4-4 4 4v6z"/>
      <path fill="${light}" d="M-2 30h3l1 20h-6zM-3 20h6v5h-6z"/>
      <path fill="${orange}" d="M-3 35h5v5h-6zM-6 19l6-5 6 5z"/>
      <path stroke="${ink}" d="M0 15V9M-5 25H5"/>
      ${night ? '<path fill="#ffda93" opacity=".23" d="M-3 22L-130 4v16L-3 24z"/>' : ''}
    </g>
    <path stroke="${night ? light : ink}" fill="none" stroke-width="1.4" d="M498 17q5-1 9 3 2-5 8-6M523 23q4-2 7 1 2-4 6-4M484 27q4-1 6 2 2-4 6-5"/>
  </svg>`
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg.replace(/>\s+</g, '><')) + '")'
}

export function posterBackground(night) {
  return `:scope {
  background-color: ${night ? '#0b2236' : 'var(--pr-canvas)'};
  background-image: ${seascape(night)};
  background-position: ${night ? 'center top' : 'right -10px'};
  background-size: ${night ? '100% 76px' : '690px 61px'};
  background-repeat: no-repeat;
}`
}

export const posterGuide = {
  编辑: '直接导入后打开自定义。点击预览选取部件，修改配色、字形、固定文案和装饰。导出外观会把编辑结果写回 theme.appearance。',
  覆盖规则: 'theme.css 提供基础样式。theme.appearance 中的 color/变量名、text/文案名 和 part/部件名/装饰层/属性 优先于基础样式。空装饰层代表部件本身，before 和 after 代表前后装饰。',
  插画: '海岸插画内嵌在 background.css 中，无需联网。换图前可先导出一份自己的版本。布局由原画布决定。',
}
