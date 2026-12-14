const catalog = /* CATALOG */
const $ = id => document.getElementById(id)
const byId = new Map(catalog.checks.map(item => [item.id, item]))
const featured = new Set(catalog.featured)
const firstLook = [...catalog.featured.map(id => byId.get(id)), ...catalog.checks.filter(c => !featured.has(c.id))]
const outcomes = {
  unrun: ['Not checked', '未检查'], pass: ['Confirmed', '已确认'],
  problem: ['Problem', '发现问题'], unclear: ['Needs evidence', '需要补证'],
  skip: ['Not applicable', '不适用'],
}
const examples = [
  ['Menu closes on tap', '点菜单没反应'],
  ['Late gallery image', '旧图覆盖新图'],
  ['Offline file', '离线图片不显示'],
]
const marked = new Map()
const pageSize = 12
let zh = navigator.language.toLowerCase().startsWith('zh')
let topic = ''
let page = 0
let imported = null
let sampling = false
let loadSequence = 0
// A compact snapshot of the synthetic checkout. Browser tests compare the
// viewport sizes, ordinals and signals to a fresh inspection of that page.
const sampleReport = {
  kind: 'astra-inspection', schema: 1,
  views: [[1280,800],[390,844]].map(([width,height]) => ({
    viewport: {width,height},
    findings: [
      {id:'AV-079',signal:'fragment-target',element:17},
      {id:'AV-012',signal:'empty-contact',element:19},
      {id:'AV-372',signal:'select-width',element:13},
    ],
  })),
}
let chosen = []
let current = ''
const text = pair => pair[zh ? 1 : 0]
const say = (en,cn) => zh ? cn : en
const state = id => marked.get(id) || 'unrun'
const element = (tag, label, cls) => {
  const item = document.createElement(tag)
  if (label !== undefined) item.textContent = label
  if (cls) item.className = cls
  return item
}
function options(select, values, first) {
  const previous = select.value
  const entries = Object.entries(values).map(([key,val]) => new Option(text(val),key))
  if (first) entries.unshift(new Option(text(first),''))
  select.replaceChildren(...entries)
  if (Object.hasOwn(values,previous)) select.value = previous
}
function message(value, isError = false) {
  $('notice').textContent = value
  $('notice').classList.toggle('invalid',isError)
  $('notice').hidden = !value
}
function tokens(query) {
  const terms = new Map()
  const ignore = new Set(['这个','那个','我们','就是','应该','然后','怎么','什么','一下','自己','刚刚'])
  for (const part of query.toLowerCase().slice(0,400).match(/av-\d{3}|[a-z0-9]+|[\u3400-\u9fff]+/g) || []) {
    if (catalog.stopWords.includes(part)) continue
    terms.set(part,3)
    if (part.length > 2 && /[\u3400-\u9fff]/.test(part[0])) {
      for (let i = 0; i < part.length - 1; i++) {
        const pair = part.slice(i,i+2)
        if (!ignore.has(pair) && !terms.has(pair)) terms.set(pair,1)
      }
    }
  }
  return terms
}
const wordGroups = new Map()
for (const list of Object.values(catalog.related)) {
  for (const word of list) wordGroups.set(word,list)
}
const words = new Map(catalog.checks.map(item => [item.id,[
  [item.id,item.en[0],item.zh[0],item.hints || ''].join(' ').toLowerCase(),
  [item.en[1],item.zh[1],item.signal || ''].join(' ').toLowerCase(),
]]))
function rank(item, terms) {
  const [title,body] = words.get(item.id)
  let points = 0
  let literal = false
  for (const [word,weight] of terms) {
    if (title.includes(word)) {
      points += 8 * weight
      literal = true
    } else if (body.includes(word)) {
      points += 4 * weight
      literal = true
    } else if (wordGroups.get(word)?.some(alt => title.includes(alt) || body.includes(alt))) points += weight
  }
  return !literal && terms.size > 2 ? 0 : points
}
function candidates() {
  const query = $('q').value.trim()
  const terms = tokens(query)
  const plan = catalog.playbooks[$('plan').value]
  const base = plan ? plan.ids.map(id => byId.get(id)) : query ? catalog.checks : firstLook
  const hits = []
  for (const item of base) {
    if (imported && !imported.has(item.id)) continue
    if ($('method').value && item.method !== $('method').value) continue
    if ($('status').value && state(item.id) !== $('status').value) continue
    if ($('auto').checked && !item.signal) continue
    const score = query ? rank(item,terms) : 1
    if (score > 0) hits.push({item,score})
  }
  hits.sort((a,b) => b.score - a.score)
  const cutoff = terms.size > 1 && hits.length ? hits[0].score * 0.32 : 0
  return hits.filter(hit => hit.score >= cutoff).map(o => o.item)
}
function updateProgress() {
  const seen = chosen.filter(item => marked.has(item.id)).length
  const problems = chosen.filter(item => state(item.id) === 'problem').length
  $('progress').textContent = say(seen+' marked · '+problems+' issues', '已标记 '+seen+' · 问题 '+problems)
}
function renderTopics(items) {
  const topics = [['',['All topics','全部分类']], ...Object.entries(catalog.topics)]
  const nav = []
  const menu = []
  for (const [key,labels] of topics) {
    const count = key ? items.filter(item => item.topic === key).length : items.length
    const button = element('button')
    button.append(element('span',text(labels)), element('small',count))
    button.setAttribute('aria-pressed',String(topic===key))
    button.dataset.topic = key
    button.addEventListener('click', () => {
      topic = key
      restart()
      document.querySelector('[data-topic="'+key+'"]').focus({ preventScroll: true })
    })
    nav.push(button)
    menu.push(new Option(text(labels)+' ('+count+')',key))
  }
  $('topics').replaceChildren(...nav)
  $('topic').replaceChildren(...menu)
  $('topic').value = topic
}
function locations(id) {
  if (!imported?.has(id)) return ''
  return imported.get(id).map(hit => {
    const label = hit.size || say('View ','视图 ')+hit.view
    const target = hit.element ? ' · DOM '+hit.element : ''
    return label+target
  }).join(' / ')
}
function makeCheck(item) {
  const [headline,explanation] = zh ? item.zh : item.en
  const details = element('details')
  details.id = item.id
  details.open = item.id === current
  const summary = element('summary')
  const info = element('div',undefined,'info')
  const tags = element('div',undefined,'tags')
  tags.append(element('span',text(catalog.topics[item.topic])),element('span',text(catalog.methods[item.method])))
  if (item.signal) tags.append(element('span',say('Signal','检测信号'),'signal'))
  const tag = element('span',undefined,'marked')
  function setMark() {
    tag.hidden = !marked.has(item.id)
    tag.textContent = text(outcomes[state(item.id)])
  }
  setMark()
  tags.append(tag)
  info.append(element('div',headline,'headline'),tags)
  summary.append(element('span',item.id,'code'),info)
  const body = element('div',undefined,'body')
  body.append(element('p',explanation))
  if (item.signal) {
    const note = element('p',undefined,'evidence')
    note.append(element('strong',item.signal+' · '),document.createTextNode(text(catalog.signals[item.signal])))
    if (imported?.has(item.id)) {
      note.append(element('span',locations(item.id),'positions'))
    }
    body.append(note)
  }
  if (item.recipe) {
    const recipe = text(catalog.recipes[item.recipe-1])
    const note = element('p',undefined,'evidence')
    const link = element('a',say('Example ','示例 ')+item.recipe+' · '+recipe)
    link.href = 'https://github.com/AstraVanX/astra-verify/blob/v0.2.0/test/recipes.test.js'
    link.target = '_blank'
    link.rel = 'noreferrer'
    note.append(link)
    body.append(note)
  }
  const action = element('div',undefined,'result')
  const label = element('label',say('Your observation','实测结果'))
  const picker = element('select')
  picker.id = 'state-'+item.id
  label.htmlFor = picker.id
  options(picker,outcomes)
  picker.value = state(item.id)
  picker.addEventListener('change', () => {
    if (picker.value==='unrun') marked.delete(item.id)
    else marked.set(item.id,picker.value)
    setMark()
    $('trySample').hidden = Boolean(imported || marked.size)
    updateProgress()
    if ($('status').value) {
      render()
      $('status').focus({ preventScroll:true })
    }
  })
  const permalink = element('a',say('Direct link','单条链接'))
  permalink.rel = 'bookmark'
  permalink.href = '#'+item.id
  action.append(label,picker,permalink)
  body.append(action)
  details.append(summary,body)
  details.addEventListener('toggle', () => {
    if (details.open) current = item.id
    else if (current === item.id) current = ''
  })
  return details
}
function render() {
  const items = candidates()
  renderTopics(items)
  chosen = items.filter(item => !topic || item.topic === topic)
  const count = chosen.length
  const pages = Math.ceil(count/pageSize)
  page = Math.min(page,Math.max(0,pages-1))
  $('summary').textContent = say(count+' '+(count===1?'check':'checks'),count+' 条检查')
  $('trySample').hidden = Boolean(imported || marked.size)
  $('scope').textContent = sampling
    ? say('Try marking a result and exporting the list.','试着标记结果，再导出清单。')
    : say('Mark only what you verified.', '只标记实际核对过的结果。')
  $('active').hidden = !imported
  if (imported) $('picked').textContent = sampling
    ? say('Sample checkout · Leaving the sample clears practice marks.','虚构订单页样例 · 退出样例会清除练习标记。')
    : say('Report · '+imported.size+' related checks','报告关联 '+imported.size+' 项检查')
  $('clearReport').textContent = sampling ? say('Exit sample','退出样例') : say('Clear report','退出报告')
  const result = chosen.slice(page*pageSize,page*pageSize+pageSize)
  if (!current && result.length) current = result[0].id
  $('items').replaceChildren(...result.map(makeCheck))
  if (!count) $('items').append(element('p',say('No matches. Reset filters or try “menu tap”.','没有匹配项。重置筛选或试试“菜单 图标”。'),'empty'))
  $('save').disabled = !count
  $('where').textContent = pages ? say('Page ','第 ')+(page+1)+' / '+pages+say('',' 页') : '0 / 0'
  $('previous').disabled = page===0
  $('next').disabled = page+1>=pages
  updateProgress()
}
function restart() {
  current = ''
  page = 0
  message('')
  render()
}
function leaveReport() {
  loadSequence++
  if (sampling) marked.clear()
  sampling = false
  imported = null
}
function clearFilters() {
  $('q').value = ''
  for (const field of ['method','plan','status']) $(field).value = ''
  $('auto').checked = false
  topic = ''
  leaveReport()
}
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  document.title = say('Catch website bugs before launch · Astra Verify','网站上线前，别让访客先发现问题 · Astra Verify')
  $('language').textContent = say('中文','English')
  for (const el of document.querySelectorAll('[data-zh]')) {
    if (!el.dataset.en) el.dataset.en = el.textContent
    el.textContent = zh ? el.dataset.zh : el.dataset.en
  }
  $('countline').textContent = say('Website QA · ','网站上线前检查 · ')+catalog.checks.length+say(' checks · ',' 条检查 · ')+Object.keys(catalog.topics).length+say(' topics',' 类')
  const hint = say('Describe a symptom or enter an ID','描述现象，或输入检查编号')
  $('q').placeholder = say('Symptom or ID','描述现象或输入编号')
  $('q').setAttribute('aria-label',hint)
  $('plan').setAttribute('aria-label',say('Review plan','选择复测清单'))
  $('topic').setAttribute('aria-label',say('Topic','分类'))
  $('finder').setAttribute('aria-label',say('Find checks','查找检查'))
  $('results').setAttribute('aria-label',say('Results','检查结果'))
  $('status').setAttribute('aria-label',say('Filter outcomes','按结果筛选'))
  const plans = Object.fromEntries(Object.entries(catalog.playbooks).map(([k,p])=>[k,p.name]))
  options($('plan'),plans,['All review plans','所有检查清单'])
  options($('method'),catalog.methods,['All methods','全部复测方式'])
  options($('status'),outcomes,['All outcomes','全部结果'])
  for (const b of document.querySelectorAll('[data-example]')) b.textContent = text(examples[b.dataset.example])
  message('')
  render()
}
function openPlan(key) {
  clearFilters()
  $('plan').value = key
  restart()
  $('finder').scrollIntoView({block:'start'})
  $('plan').focus({preventScroll:true})
}
for (const button of document.querySelectorAll('[data-plan]')) {
  button.onclick = () => openPlan(button.dataset.plan)
}
function direct() {
  const key = location.hash.slice(1).toUpperCase()
  if (Object.hasOwn(catalog.playbooks,key.toLowerCase())) {
    openPlan(key.toLowerCase())
    return
  }
  if (key === 'SAMPLE') {
    trySample()
    return
  }
  if (!byId.has(key)) {
    if (!key && /^AV-\d{3}$/i.test($('q').value)) { clearFilters(); restart() }
    return
  }
  clearFilters()
  $('q').value = key
  restart()
  $(key).scrollIntoView({block:'center'})
}
function exportList() {
  const title = sampling ? say('Sample checkout · Practice only','虚构订单页 · 仅供练习') : say('Website checks','网站检查清单')
  const lines = ['# '+title+' · '+catalog.version,'',say('Build and test environment','版本与环境')+' ______','',
    say('Each outcome is a manual entry. No independent verification is implied.','以下状态由使用者手动选择，不表示已经过独立核验。'),'']
  const plan = catalog.playbooks[$('plan').value]
  if (plan && !sampling) {
    const counts = Object.keys(outcomes).map(k => text(outcomes[k])+' '+chosen.filter(i=>state(i.id)===k).length)
    lines.push('**'+text(plan.name)+'** · '+chosen.length+'/'+plan.ids.length,'',counts.join(' · '),'')
    if (['live','launch'].includes($('plan').value)) {
      lines.push('- '+say('Visitor path and actual result','访客路径与实际结果')+' ______',
        '- '+say('Release blockers','阻止上线或需要立即处理的问题')+' ______',
        '- '+say('Missing evidence','还缺哪些证据')+' ______',
        '- '+say('Remaining risks and recovery steps','剩余风险与恢复步骤')+' ______','')
    }
  }
  for (const item of chosen) {
    const [heading,description] = zh ? item.zh : item.en
    lines.push('## '+item.id+' · '+heading,'',description,'',
      '- '+text(catalog.methods[item.method])+' · '+text(outcomes[state(item.id)]))
    if (item.signal) lines.push('- '+item.signal+' · '+text(catalog.signals[item.signal]))
    if (imported?.has(item.id)) lines.push('- '+locations(item.id))
    lines.push('- '+say('Observed result and evidence','实测结果和依据')+' ______','')
  }
  const link = element('a')
  const url = URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/markdown;charset=utf-8'}))
  link.href = url
  link.download = (sampling?'astra-sample-':'astra-checks-')+(zh?'zh':'en')+'.md'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
  message(say('Prepared '+chosen.length+' checks with their current marks.','已生成含当前标记的 '+chosen.length+' 条检查。'))
}
function trySample() {
  if (sampling || imported || marked.size) return
  const raw = JSON.stringify(sampleReport)
  return loadReport({size:raw.length,text:async () => raw},true)
}
$('trySample').onclick = trySample
async function loadReport(file, isSample = false) {
  if (!file) return
  const sequence = ++loadSequence
  if (!sampling && marked.size) {
    message(say('Export your marked list before reviewing a new build. Reload or open another tab to start fresh.',
      '本页已有标记。请先导出清单，刷新或另开一页后再检查新版本。'),true)
    return
  }
  try {
    if (file.size > 8*1024*1024) throw new Error()
    const raw = await file.text()
    if (sequence !== loadSequence) return
    if (!sampling && marked.size) {
      message(say('Export your new marks before changing reports.','请先导出刚才的标记，再更换报告。'),true)
      return
    }
    const report = JSON.parse(raw.replace(/^\uFEFF/,''))
    if (report?.kind !== 'astra-inspection' || report.schema !== 1 ||
        !Array.isArray(report.views) || !report.views.length) throw new Error()
    const ids = new Map()
    let truncated = false
    let offlineIssue = false
    for (const [i,view] of report.views.entries()) {
      if (!Array.isArray(view?.findings)) throw new Error()
      if (view.truncated) truncated = true
      if (view.offline?.ok===false) offlineIssue = true
      for (const hit of view.findings) {
        const check = byId.get(hit?.id)
        if (!check?.signal || check.signal !== hit.signal) throw new Error()
        const {width,height} = view.viewport || {}
        const size = [width,height].every(v => Number.isSafeInteger(v) && v > 0) ? width+' × '+height : ''
        const element = Number.isSafeInteger(hit.element) && hit.element>0 ? hit.element : 0
        if (!ids.has(check.id)) ids.set(check.id,[])
        ids.get(check.id).push({ size, element, view: i+1 })
      }
    }
    togglePaste(false)
    clearFilters()
    sampling = isSample
    if (ids.size) imported = ids
    restart()
    const extra = []
    if (truncated) extra.push(say('Some results were truncated.','部分结果被截断。'))
    if (offlineIssue) extra.push(say('Review the offline result as well.','还需要查看离线检查结果。'))
    if (!ids.size) extra.push(say('No mapped signals. This does not verify the full site.','没有关联到检测信号，仍需实际复测。'))

    if (extra.length) message(extra.join(' '))
  } catch (error) {
    if (sequence !== loadSequence) return
    if (error?.name === 'NotReadableError' || error?.name === 'NotFoundError') {
      togglePaste(true)
      message(say('The browser could not read this file. Paste the JSON instead.',
        '浏览器无法读取这个文件。可以直接粘贴 JSON 报告。'),true)
    } else {
      message(say('Choose an Astra Verify inspection JSON up to 8 MiB.','请选择不超过 8 MiB 的 Astra Verify 检查报告 JSON。'),true)
    }
  }
}
$('language').onclick = () => { zh = !zh; translate() }
$('q').oninput = restart
$('reset').onclick = () => { clearFilters(); restart() }
$('topic').onchange = () => { topic = $('topic').value; restart() }
for (const id of ['plan','method','status','auto']) $(id).onchange = restart
for (const button of document.querySelectorAll('[data-example]')) button.onclick = () => {
  clearFilters()
  $('q').value = button.textContent
  restart()
}
function turn(step) {
  page += step
  current = ''
  render()
  $('results').scrollIntoView({block:'start'})
  $('items').querySelector('summary')?.focus({preventScroll:true})
}
$('previous').onclick = () => turn(-1)
$('next').onclick = () => turn(1)
$('save').onclick = exportList
function togglePaste(open) {
  $('pasteBox').hidden = !open
  $('paste').setAttribute('aria-expanded',String(open))
  if (open) $('json').focus()
  else $('json').value = ''
}
$('paste').onclick = () => togglePaste($('pasteBox').hidden)
$('cancel').onclick = () => { togglePaste(false); $('paste').focus() }
$('read').onclick = async () => {
  const raw = $('json').value
  await loadReport({ size: new TextEncoder().encode(raw).length, text: async () => raw })
}
$('import').onclick = () => $('upload').click()
$('upload').onchange = async () => {
  await loadReport($('upload').files[0])
  $('upload').value = ''
}
$('clearReport').onclick = () => {
  if (sampling) clearFilters()
  else leaveReport()
  restart()
  if (location.hash.toLowerCase()==='#sample') location.hash = ''
}
if (location.protocol === 'file:') $('lab').href = 'https://astravanx.github.io/astra-verify/'
translate()
direct()
window.addEventListener('hashchange',direct)
