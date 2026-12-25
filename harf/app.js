// © 2026 FABROQ LLC. Find the one different letter. No network, no account; only the best score stays on the device.
'use strict'
const PAGE = 'https://loaitayem.github.io/fabroq-free-tools/harf/', SECONDS = 45, COST = 3
// Pairs differ only in their dots. The later ones are harder to tell apart.
const PAIRS = [['س', 'ش'], ['ح', 'خ'], ['ع', 'غ'], ['ص', 'ض'], ['ر', 'ز'], ['د', 'ذ'], ['ط', 'ظ'], ['ح', 'ج'], ['ب', 'ت'], ['ف', 'ق'], ['ج', 'خ'], ['ت', 'ث']]
const $ = id => document.getElementById(id)
const query = new URLSearchParams(location.search)
const whole = (name, most) => { const v = query.get(name); return /^\d{1,6}$/.test(v || '') && +v >= 1 && +v <= most ? +v : 0 }
const goal = whole('s', 99)
let boards = whole('b', 99999), first = boards > 0
let next, score, round, endAt, timer, locked, odd

const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// Round n of a board number is always the same, so a friend gets the same letters.
function board (number, n) {
  const r = random(number * 1000 + n), side = Math.min(7, 3 + Math.floor(n / 2))
  const from = Math.min(8, Math.floor(n / 2)), pair = PAIRS[from + Math.floor(r() * 4)], turn = r() < 0.5
  return { side, common: pair[turn ? 0 : 1], other: pair[turn ? 1 : 0], place: Math.floor(r() * side * side) }
}
function show (name) { for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name; scrollTo(0, 0) }
function draw (box, b, tag) {
  box.style.gridTemplateColumns = `repeat(${b.side},1fr)`
  box.replaceChildren(...Array.from({ length: b.side * b.side }, (_, i) => {
    const e = document.createElement(tag); e.textContent = i === b.place ? b.other : b.common
    if (tag === 'button') { e.type = 'button'; e.onclick = () => press(e, i) }
    return e
  }))
}
function deal () { const b = board(boards, round); odd = b.place; draw($('grid'), b, 'button'); locked = false }
function press (e, i) {
  if (locked || Date.now() >= endAt) return
  if (i !== odd) { if (e.disabled) return; e.disabled = true; e.className = 'bad'; endAt -= COST * 1000; $('say').textContent = 'مش هذا. ناقص 3 ثواني'; tick(); return }
  locked = true; e.className = 'good'; score++; round++; $('score').textContent = score; $('say').textContent = ''
  next = setTimeout(deal, 160)
}
function tick () {
  const left = Math.max(0, endAt - Date.now())
  $('time').textContent = Math.ceil(left / 1000); $('left').style.width = left / SECONDS / 10 + '%'
  $('left').parentNode.classList.toggle('low', left < 10000)
  if (!left) finish()
}
function start () {
  if (!first) boards = 1 + Math.floor(Math.random() * 99999)
  first = false; score = 0; round = 0; $('score').textContent = 0; $('say').textContent = ''; $('told').textContent = ''
  endAt = Date.now() + SECONDS * 1000; hideShot(); show('play'); deal(); tick(); timer = setInterval(tick, 100)
}
function finish () {
  clearInterval(timer); clearTimeout(next); locked = true
  let best = 0; try { best = +localStorage.getItem('harf-best') || 0; if (score > best) localStorage.setItem('harf-best', score) } catch { /* private window: no best score */ }
  $('final').textContent = score
  $('note').textContent = goal && score > goal ? `فزتوا بالتحدي! نتيجة صاحبكم كانت ${goal}` : goal && score === goal ? 'تعادل! كمان جولة؟' : goal ? `نتيجة صاحبكم ${goal}. جربوا مرة ثانية.` : best && score > best ? 'أحسن نتيجة لكم لحد الآن!' : best ? `أحسن نتيجة لكم: ${best}` : ''
  show('end')
}
const link = () => `${PAGE}?s=${score}&b=${boards}`
const words = () => score ? `وين الحرف المختلف؟ 👀 نتيجتي ${score} في 45 ثانية. مين بيجيب أكثر؟` : 'وين الحرف المختلف؟ 👀 مين بيلاقي الحرف أسرع؟'
async function send () {
  const url = score ? link() : PAGE
  if (navigator.share) { try { await navigator.share({ text: words(), url }); return } catch (e) { if (e.name === 'AbortError') return } }
  await copy(`${words()}\n${url}`)
}
async function copy (text) {
  let ok = false
  try { await navigator.clipboard.writeText(text); ok = true } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select()
    try { ok = document.execCommand('copy') } catch { ok = false } t.remove()
  }
  $('told').textContent = ok ? 'نسخنا التحدي. افتحوا محادثة مع أصحابكم والصقوه فيها.' : 'ما قدرنا ننسخ رابط التحدي. افتحوا اللعبة بكروم أو سفاري وجربوا مرة ثانية.'
}
function picture () {
  const c = document.createElement('canvas'), g = c.getContext('2d'), b = board(boards, Math.max(0, Math.min(2, round))), family = '-apple-system,"Segoe UI","Noto Sans Arabic",Tahoma,sans-serif'
  c.width = 1080; c.height = 1920; g.fillStyle = '#123f36'; g.fillRect(0, 0, 1080, 1920); g.textAlign = 'center'; g.direction = 'rtl'; g.textBaseline = 'middle'
  const line = (text, y, size, color, weight = 800) => { g.font = `${weight} ${size}px ${family}`; g.fillStyle = color; g.fillText(text, 540, y, 960) }
  line('وين الحرف المختلف؟', 330, 104, '#fffef9')
  const gap = 16, cell = (720 - gap * (b.side - 1)) / b.side
  for (let i = 0; i < b.side * b.side; i++) {
    const x = 900 - cell - (i % b.side) * (cell + gap), y = 460 + Math.floor(i / b.side) * (cell + gap)
    g.fillStyle = '#fffef9'; g.beginPath(); g.roundRect ? g.roundRect(x, y, cell, cell, 26) : g.rect(x, y, cell, cell); g.fill()
    g.font = `600 ${cell * 0.5}px "Geeza Pro","Noto Naskh Arabic","Noto Sans Arabic",Tahoma,sans-serif`; g.fillStyle = '#142b28'; g.fillText(i === b.place ? b.other : b.common, x + cell / 2, y + cell / 2)
  }
  line('عدد الحروف اللي لقيتها في 45 ثانية', 1270, 52, '#cfe3db', 600); line(String(score), 1410, 210, '#c6f78a'); line('مين بيجيب أكثر؟', 1555, 72, '#fffef9')
  g.direction = 'ltr'; line('@fabroq.arabic', 1680, 56, '#c6f78a', 700); line(PAGE.slice(8, -1), 1760, 34, '#cfe3db', 500)
  return new Promise(resolve => c.toBlob(resolve, 'image/png'))
}
function hideShot () { const i = $('shot'); if (i.src) URL.revokeObjectURL(i.src); i.removeAttribute('src'); i.hidden = true }
async function save () {
  const blob = await picture(); if (!blob) { $('told').textContent = 'ما قدرنا نجهز صورة النتيجة. صوروا الشاشة بدالها.'; return }
  const file = new File([blob], 'harf.png', { type: 'image/png' })
  if (matchMedia('(pointer: coarse)').matches) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return } catch (e) { if (e.name === 'AbortError') return } }
    // A browser inside another app may drop a download without a word, so the picture itself is shown.
    hideShot(); $('shot').src = URL.createObjectURL(blob); $('shot').hidden = false; $('told').textContent = 'اضغطوا مطولًا على الصورة لتحفظوها، أو صوروا الشاشة.'; $('told').scrollIntoView({ block: 'start' }); return
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'harf.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  $('told').textContent = 'انحفظت الصورة بمجلد التنزيلات على جهازكم.'
}
draw($('demo'), { side: 3, common: 'ح', other: 'خ', place: 4 }, 'span')
if (goal) { $('dare').hidden = false; $('dare').textContent = `وصلكم تحدي بنتيجة ${goal}. بتقدروا تجيبوا أكثر؟` }
$('go').onclick = start; $('demo').onclick = start; $('again').onclick = start; $('send').onclick = send; $('pic').onclick = save
