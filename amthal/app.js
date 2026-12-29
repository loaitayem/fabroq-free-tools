// © 2026 FABROQ LLC. Finish the proverb. No network, no account; only the best score stays on the device.
'use strict'
const PAGE = 'https://loaitayem.github.io/fabroq-free-tools/amthal/', SECONDS = 45, COST = 3
// The beginning of a proverb, its true ending, then two wrong endings that are only there for the laugh.
const DATA = [
  ['القرد بعين أمه', 'غزال', 'عريس', 'بدو حلاق'],
  ['اللي بيته من زجاج', 'ما يرمي الناس بالحجارة', 'بيلمّعه كل يوم', 'بينام بنظارات شمس'],
  ['عصفور باليد ولا', 'عشرة على الشجرة', 'دجاجة بالفرن', 'بطة بالحمّام'],
  ['طنجرة', 'ولقت غطاها', 'واحترقت فيها الطبخة', 'وضاع غطاها'],
  ['على قد لحافك', 'مد رجليك', 'اشتري سرير', 'غطّي أخوك'],
  ['حبل الكذب', 'قصير', 'للغسيل', 'متعقّد'],
  ['إذا كان الكلام من فضة', 'فالسكوت من ذهب', 'فالنوم من ألماس', 'بيعوه بسرعة'],
  ['اللي ما بيعرف الصقر', 'بيشويه', 'بيسأل عنه', 'بيفكره ببغاء'],
  ['من برا رخام ومن جوا', 'سخام', 'مكيّف', 'كراكيب'],
  ['الجار قبل', 'الدار', 'القهوة', 'الإنترنت'],
  ['في التأني السلامة وفي العجلة', 'الندامة', 'مخالفة سرعة', 'نسيان المفتاح'],
  ['درهم وقاية خير من', 'قنطار علاج', 'موعد عند الدكتور', 'كيلو ليمون'],
  ['رجعت حليمة', 'لعادتها القديمة', 'للحمية من جديد', 'من السوق بدون خبز'],
  ['لسانك حصانك', 'إن صنته صانك', 'لا تنسى تطعميه', 'بس وين السرج؟'],
  ['ضربني وبكى', 'سبقني واشتكى', 'وطلب عصير', 'ونام على الكنبة'],
  ['يا جبل ما', 'يهزك ريح', 'أعلاك', 'بدنا نطلعك مشي'],
  ['الباب اللي بيجيك منه الريح', 'سده واستريح', 'ركّب عليه جرس', 'افتحه بالصيف'],
  ['اسأل مجرّب', 'ولا تسأل حكيم', 'ولا تسأل حماتك', 'واسأله كمان مرة'],
  ['باب النجار', 'مخلّع', 'عليه خصم', 'بيفتح لحاله'],
  ['كل تأخيرة', 'وفيها خيرة', 'وراها أزمة سير', 'بدها عذر'],
  ['غاب القط', 'العب يا فار', 'مين أكل السمكة؟', 'وارتاحت الكنبة'],
  ['امشي شهر', 'ولا تقطع نهر', 'وبينزل وزنك', 'وارتاح سنة'],
  ['بعيد عن العين', 'بعيد عن القلب', 'يعني بدك نظارات', 'قريب من المطبخ'],
  ['فاقد الشيء', 'لا يعطيه', 'بيدوّر تحت الكنبة', 'أكيد نسيه بالسيارة']
]
const $ = id => document.getElementById(id)
const query = new URLSearchParams(location.search)
const whole = (name, most) => { const v = query.get(name); return /^\d{1,6}$/.test(v || '') && +v >= 1 && +v <= most ? +v : 0 }
const goal = whole('s', 24)
let boards = whole('b', 99999), fresh = !boards // a friend's board stays for a rematch, until a new round is asked for
let next, score, round, endAt, timer, locked, odd, missed

const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// A board number always gives the same proverbs in the same order, so a friend gets the same ones.
function mix (list, seed) { const r = random(seed), l = [...list]; for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [l[i], l[k]] = [l[k], l[i]] } return l }
function board (number, n) {
  const [ask, right, ...wrong] = mix(DATA, number * 1000)[n], list = mix([right, ...wrong], number * 1000 + n + 1)
  return { ask, list, place: list.indexOf(right) }
}
function show (name) { for (const id of ['start', 'play', 'end']) $(id).hidden = id !== name; scrollTo(0, 0) }
function draw (box, b, tag) {
  box.replaceChildren(...b.list.map((text, i) => {
    const e = document.createElement(tag); e.textContent = text
    if (tag === 'button') { e.type = 'button'; e.onclick = () => press(e, i) }
    return e
  }))
}
function deal () { if (round === DATA.length) return finish(); const b = board(boards, round); odd = b.place; $('ask').textContent = b.ask + '...'; draw($('grid'), b, 'button'); locked = false }
function press (e, i) {
  if (locked || Date.now() >= endAt) return
  if (i !== odd) { if (e.disabled) return; e.disabled = true; if (missed < 0) missed = round; e.className = 'bad'; endAt -= COST * 1000; $('say').textContent = 'مش هيك المثل. ناقص 3 ثواني'; tick(); return }
  locked = true; e.className = 'good'; score++; round++; $('score').textContent = score; $('say').textContent = ''
  next = setTimeout(deal, 350)
}
function tick () {
  const left = Math.max(0, endAt - Date.now())
  $('time').textContent = Math.ceil(left / 1000); $('left').style.width = left / SECONDS / 10 + '%'
  $('left').parentNode.classList.toggle('low', left < 10000)
  if (!left) finish()
}
function start () {
  if (fresh) boards = 1 + Math.floor(Math.random() * 99999)
  score = 0; round = 0; missed = -1; $('score').textContent = 0; $('say').textContent = ''; $('told').textContent = ''
  endAt = Date.now() + SECONDS * 1000; hideShot(); show('play'); deal(); tick(); timer = setInterval(tick, 100)
}
function finish () {
  clearInterval(timer); clearTimeout(next); locked = true
  let best = 0; try { best = +localStorage.getItem('amthal-best') || 0; if (score > best) localStorage.setItem('amthal-best', score) } catch { /* private window: no best score */ }
  const rival = fresh ? 0 : goal; $('fresh').hidden = fresh
  $('final').textContent = score
  $('note').textContent = rival && score > rival ? `فزتوا بالتحدي! نتيجة صاحبكم كانت ${rival}` : rival && score === rival ? 'تعادل! كمان جولة؟' : rival ? `نتيجة صاحبكم ${rival}. جربوا مرة ثانية.` : best && score > best ? 'أحسن نتيجة جبتوها لحد الآن!' : best ? `أحسن نتيجة جبتوها: ${best}` : ''
  show('end')
  // Time ran out while a finger was still tapping: for a moment that tap opens nothing here.
  const screen = $('end').style; screen.pointerEvents = 'none'; setTimeout(() => { screen.pointerEvents = '' }, 700)
}
const link = () => `${PAGE}?s=${score}&b=${boards}`
const words = () => score === DATA.length ? `كمّلوا المثل 😄 جبت ${score} من ${score}. مين بقدر يجيب زيّي؟` : score ? `كمّلوا المثل 😄 نتيجتي ${score} في 45 ثانية. مين بيجيب أكثر؟` : 'كمّلوا المثل 😄 مين بيعرف أمثال أكثر؟'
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
  const c = document.createElement('canvas'), g = c.getContext('2d'), b = board(boards, missed < 0 ? 0 : missed), family = '-apple-system,"Segoe UI","Noto Sans Arabic",Tahoma,sans-serif'
  c.width = 1080; c.height = 1920; g.fillStyle = '#123f36'; g.fillRect(0, 0, 1080, 1920); g.textAlign = 'center'; g.direction = 'rtl'; g.textBaseline = 'middle'
  const line = (text, y, size, color, weight = 800) => { g.font = `${weight} ${size}px ${family}`; g.fillStyle = color; g.fillText(text, 540, y, 960) }
  line('كمّلوا المثل', 330, 120, '#fffef9')
  line(b.ask + '...', 530, 68, '#c6f78a')
  b.list.forEach((text, i) => { const y = 640 + i * 176; g.fillStyle = '#fffef9'; g.beginPath(); g.roundRect ? g.roundRect(120, y, 840, 150, 40) : g.rect(120, y, 840, 150); g.fill(); line(text, y + 78, 58, '#142b28', 700) })
  line('عدد الأمثال اللي كمّلتها في 45 ثانية', 1270, 52, '#cfe3db', 600); line(String(score), 1410, 210, '#c6f78a'); line(score === DATA.length ? 'مين بقدر يجيب زيّي؟' : 'مين بيجيب أكثر؟', 1555, 72, '#fffef9')
  g.direction = 'ltr'; line('@fabroq.arabic', 1680, 56, '#c6f78a', 700); line(PAGE.slice(8, -1), 1760, 34, '#cfe3db', 500)
  return new Promise(resolve => c.toBlob(resolve, 'image/png'))
}
function hideShot () { const i = $('shot'); if (i.src) URL.revokeObjectURL(i.src); i.removeAttribute('src'); i.hidden = true }
async function save () {
  const blob = await picture(); if (!blob) { $('told').textContent = 'ما قدرنا نجهز صورة النتيجة. صوروا الشاشة بدالها.'; return }
  const file = new File([blob], 'amthal.png', { type: 'image/png' })
  if (matchMedia('(pointer: coarse)').matches) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return } catch (e) { if (e.name === 'AbortError') return } }
    // A browser inside another app may drop a download without a word, so the picture itself is shown.
    hideShot(); $('shot').src = URL.createObjectURL(blob); $('shot').hidden = false; $('told').textContent = 'اضغطوا مطولًا على الصورة لتحفظوها، أو صوروا الشاشة.'; $('told').scrollIntoView({ block: 'start' }); return
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'amthal.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  $('told').textContent = 'انحفظت الصورة بمجلد التنزيلات على جهازكم.'
}
draw($('demo'), { list: ['وارتاحت الكنبة', 'العب يا فار', 'مين أكل السمكة؟'] }, 'span')
if (goal) { $('dare').hidden = false; $('dare').textContent = `وصلكم تحدي بنتيجة ${goal}. بتقدروا تجيبوا ${goal < DATA.length ? 'أكثر' : 'زيّه'}؟` }
$('go').onclick = start; $('demo').onclick = start; $('again').onclick = start; $('fresh').onclick = () => { fresh = true; start() }; $('send').onclick = send; $('pic').onclick = save
