// © 2026 FABROQ LLC. A button under each proverb: the phone's own way to send, or a copy. Nothing is stored or sent by this page.
'use strict'
const PAGE = 'https://loaitayem.github.io/fabroq-free-tools/amthal-maani/', SEND = 'ابعتوا المثل لأصحابكم'
async function copy (text) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select()
    let ok = false; try { ok = document.execCommand('copy') } catch { ok = false } t.remove(); return ok
  }
}
for (const dt of document.querySelectorAll('dt[id]')) {
  const dd = dt.nextElementSibling, text = `${dt.textContent.trim()}\n${dd.textContent.trim()}`, url = `${PAGE}#${dt.id}`, b = document.createElement('button')
  const say = words => { b.textContent = words; words === SEND ? b.setAttribute('aria-label', `${SEND}: ${dt.textContent.trim()}`) : b.removeAttribute('aria-label') }
  let back; b.type = 'button'; b.className = 'send'; b.setAttribute('aria-live', 'polite'); say(SEND)
  b.addEventListener('click', async () => {
    if (navigator.share) { try { await navigator.share({ text, url }); return } catch (e) { if (e.name === 'AbortError') return } }
    say(await copy(`${text}\n${url}`) ? 'نسخنا المثل. افتحوا محادثة مع أصحابكم، اضغطوا في مكان الكتابة واعملوا لصق.' : 'ما قدرنا ننسخ المثل. جربوا مرة ثانية.')
    b.focus({ preventScroll: true }); clearTimeout(back); back = setTimeout(say, 6000, SEND)
  })
  dd.append(b)
}
