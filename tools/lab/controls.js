const byId = id => document.getElementById(id)
const langButton = byId('locale')
if (location.protocol === 'file:') byId('guideLink').href = 'https://astravanx.github.io/astra-verify/checks.html'
const choice = byId('mode')
const run = byId('run')
const fix = byId('fix')
const cursor = byId('cursor')
const field = byId('field')
const result = byId('result')
const sheet = byId('sheet')
const nodes = [...document.querySelectorAll('[data-zh]')]
nodes.forEach(el => { el.dataset.en = el.textContent })
let zh = navigator.language.toLowerCase().startsWith('zh')
let points = []
let active = false
let last = null
const say = (en, cn) => zh ? cn : en
const put = (id, text) => { byId(id).textContent = text }
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  langButton.textContent = zh ? 'English' : '中文'
  nodes.forEach(el => { el.textContent = zh ? el.dataset.zh : el.dataset.en })
  choice.setAttribute('aria-label', say('Select a fault','选择要复现的故障'))
  cursor.setAttribute('aria-label',say('Inspect a sample','查看单帧取样'))
  document.title = say('Astra Verify · The missing jump','Astra Verify · 消失的跳动')
  if (last) {
    result.textContent = say('Saved row 02', '已保存第 02 行')
    describe(last)
  } else reset()
}
function reset() {
  last = null
  result.style.opacity = ''
  result.textContent = say('Reading row 02','正在阅读第 02 行')
  put('peak','–')
  put('end','–')
  put('state',say('Ready','准备就绪'))
  put('count','')
  put('point','')
  put('elapsed','900 ms')
  put('finding',say('Run either version to record the position of row 02.','任选一个版本，记录第 02 行在切换过程中的位置。'))
  byId('curve').setAttribute('d','M0 120H500')
  byId('guide').setAttribute('d','')
  byId('dot').setAttribute('visibility','hidden')
  cursor.disabled = true
  cursor.value = '0'
}
function inspect() {
  const p = points[Number(cursor.value)]
  if (!p) return
  byId('guide').setAttribute('d', 'M' + p.x + ' 0 V120')
  byId('dot').setAttribute('cx',p.x)
  byId('dot').setAttribute('cy',p.y)
  byId('dot').setAttribute('visibility','visible')
  put('point', Math.round(p.ms) + ' ms · ' + p.value + ' px')
  cursor.setAttribute('aria-valuetext', byId('point').textContent)
}
function describe(state) {
  const { frames, result: ending, issues, maxGapMs, tracks, fixed, side } = state
  const peak = side ? tracks.anchor.x.peak : tracks.anchor.y.peak
  put('count',frames + say(' frames',' 帧'))
  if (issues.length || frames < 4 || maxGapMs > 170 || (!fixed && choice.value !== 'hidden' && !peak)) {
    put('state',say('Inconclusive','取样不足'))
    put('finding',say('Some samples were missed. Keep this tab in view and repeat the run.','未采到足够的画面，请保持当前页面可见并重试。'))
  } else if (!ending.visible || !ending.matches) {
    put('state',say('Result hidden','结果不可见'))
    put('finding',say('The text changed, but it is transparent. A position check alone would pass.','文字变了，却是全透明的。只检查位置就会漏掉这个问题。'))
  } else if (peak > 3) {
    put('state',say('Jump detected','发现跳动'))
    put('finding',say('Row 02 moved ' + peak + ' px and returned. Drag the slider to inspect each sample.','第 02 行移动了 ' + peak + ' 像素又回到原处。拖动滑块可以查看每一帧。'))
  } else {
    put('state',say('Stable','位置稳定'))
    put('finding',say('Row 02 stayed in place. The new text is visible.','第 02 行留在原处，更新后的文字也能看到。'))
  }
}
function draw(data) {
  const key = data.side ? 'x' : 'y'
  const { peak, end } = data.tracks.anchor[key]
  const max = Math.max(peak, 20)
  put('peak',Math.round(peak))
  put('end',Math.round(Math.abs(end)))
  put('elapsed',Math.round(data.elapsedMs) + ' ms')
  points = data.samples.map(sample => {
    const value = Math.abs(sample.anchor[data.side ? 0 : 1])
    return { ms:sample.ms, x:500 * sample.ms / data.elapsedMs, y:120 - 108 * value / max, value:Math.round(value) }
  })
  byId('curve').setAttribute('d',points.map((p,i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' '))
  cursor.max = String(points.length - 1)
  cursor.disabled = false
  cursor.value = String(peak ? Math.max(0,points.findIndex(p => p.value === Math.round(peak))) : points.length - 1)
  inspect()
  describe(data)
}
const pause = ms => new Promise(resolve => setTimeout(resolve,ms))
async function replay(fixed) {
  if (active) return
  active = true
  reset()
  const controls = [run,fix,choice,langButton]
  controls.forEach(el => { el.disabled = true })
  const side = choice.value === 'side'
  const hidden = choice.value === 'hidden'
  const wait = choice.value === 'late' ? 525 : 140
  let observer
  try {
    const box = byId('bird').getBoundingClientRect()
    if (box.bottom > innerHeight || box.top < 0 || result.getBoundingClientRect().bottom > innerHeight) {
      byId('bird').scrollIntoView({ block:'center',behavior:'instant' })
      await pause(70)
    }
    const expectedText = say('Saved row 02','已保存第 02 行')
    observer = startMonitor({ anchor:'#bird',container:'#field',result:'#result',expectedText,trace:true })
    put('state',say('Recording','记录中'))
    put('finding',say('Watching row 02…','正在观察第 02 行…'))
    result.textContent = expectedText
    await pause(wait)
    if (!fixed) {
      if (hidden) result.style.opacity = '0'
      else if (side) sheet.style.transform = 'translateX(90px)'
      else field.scrollTop = 210
    }
    await pause(205)
    field.scrollTop = 0
    sheet.style.transform = ''
    await pause(900 - wait - 205)
    last = { ...observer.finish(), fixed, side }
    draw(last)
  } catch {
    put('state',say('Inconclusive','取样不足'))
    put('finding',say('Bring the reading row and result into view, then run again.','请让第 02 行和保存结果进入视野后重试。'))
  } finally {
    observer?.stop()
    sheet.style.transform = ''
    field.scrollTop = 0
    active = false
    controls.forEach(el => { el.disabled = false })
  }
}
langButton.onclick = () => { zh = !zh; translate() }
choice.onchange = reset
run.onclick = () => replay(false)
fix.onclick = () => replay(true)
cursor.oninput = inspect
translate()
