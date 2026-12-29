# Small free tools and games

They run in your browser, with no account. Nothing you paste or open is sent anywhere.

- [Spend Scanner](https://loaitayem.github.io/fabroq-free-tools/spend-scanner/): open a bank or card CSV and see the charges that keep coming back.
- [Bank vs Books](https://loaitayem.github.io/fabroq-free-tools/bank-vs-books/): compares your bank transactions with your bookkeeping, line by line, and shows what is missing, entered twice or typed wrong, and what makes up the difference.
- [Foot & Tie](https://loaitayem.github.io/fabroq-free-tools/foot-and-tie/): a year of bank and card statement PDFs, each added up against its own printed balances, with missing months and pages named.
- [What did the total miss?](https://loaitayem.github.io/fabroq-free-tools/total-check/): which amounts an Excel total left out, and how far off it is.
- [Why can’t VLOOKUP find it?](https://loaitayem.github.io/fabroq-free-tools/lookup/): the character that stops a match, and a formula that finds the row.
- [Is it really blacked out?](https://loaitayem.github.io/fabroq-free-tools/under-the-bar/): which black bars on a PDF still have words under them, and a copy that has none.
- [Which invoices did they pay?](https://loaitayem.github.io/fabroq-free-tools/which-invoices/): every set of open invoices that adds up to one payment, and the question that rules out the most. The n8n workflow checks full payments and shows up to 20 matches.
- [Is an invoice in there twice?](https://loaitayem.github.io/fabroq-free-tools/invoice-check/): repeated invoice numbers, possible duplicate invoices and invalid dates in a pasted list, also as an n8n workflow.
- [What did Excel do to this file?](https://loaitayem.github.io/fabroq-free-tools/what-excel-did/): Checks a CSV or Excel file for suspicious barcodes, ZIP codes, sizes and names. You review the suggested repairs and save a copy. The n8n workflow reports possible changes in pasted CSV.
- [Is the overtime on your W-2 right?](https://loaitayem.github.io/fabroq-free-tools/overtime-box/): checks box 12, code TT, against the last pay stub and writes the note to payroll.
- [Why doesn’t my W-2 match my pay stub?](https://loaitayem.github.io/fabroq-free-tools/w2-vs-pay-stub/): Employees can check a W-2 against their final pay stub here before filing. Enter the stub’s year-to-date lines and the W-2 amounts. For each W-2 amount I can check, I show my estimate from your stub beside it. If I find a difference I can’t explain, I write a question for payroll that you can copy.
- [Who gets a 1099 from you?](https://loaitayem.github.io/fabroq-free-tools/who-gets-a-1099/): adds up a year of bank payments by payee and shows who looks due for a form.
- [Is the interest right?](https://loaitayem.github.io/fabroq-free-tools/loan-interest/): how a lender counts the interest on a loan, and the charges that don’t follow it.
- [Did Excel swap your dates?](https://loaitayem.github.io/fabroq-free-tools/swapped-dates/): which dates had day and month exchanged, with a repaired copy to save.
- [Subscription Calendar](https://loaitayem.github.io/fabroq-free-tools/subscription-calendar/): each charge on its day, with the month and the year added up.
- [Cash Runway](https://loaitayem.github.io/fabroq-free-tools/cash-runway/): which month cash gets tight in the next twelve, and how far sales could fall first.
- [Diff Lens](https://loaitayem.github.io/fabroq-free-tools/difflens/): what changed between two versions of a CSV, JSON or text.
- [Spreadsheet Check](https://loaitayem.github.io/fabroq-free-tools/spreadsheet-check/): the macros, outside links and web formulas in an Excel file, before you open it.
- [PDF Check](https://loaitayem.github.io/fabroq-free-tools/pdf-check/): the scripts, auto-run actions, hidden files and links in a PDF, before you open it.
- [LoopForge](https://loaitayem.github.io/fabroq-free-tools/loopforge/): make a looping 8-bit song for a game. Free demo; the full version is one payment of $9.99 and saves WAV and MIDI files.
- [ShaderForge](https://loaitayem.github.io/fabroq-free-tools/shaderforge/): see your pixel art with ten retro looks. Free demo; the full version is one payment of $9.99 and exports shaders for Godot and Unity.
- [Barrel Road](https://loaitayem.github.io/fabroq-free-tools/barrel-road/): the barrel and gate game from the zombie ads, free in the browser.
- [Mothlight](https://loaitayem.github.io/fabroq-free-tools/mothlight/): tap when the moth meets the flower, a one-button game that lasts 60 seconds, free in the browser.
- [Starhaven Tides](https://loaitayem.github.io/fabroq-free-tools/starhaven-tides/): build a harbor one building at a time and beat five rising tides, free in the browser.
- [وين الحرف المختلف؟](https://loaitayem.github.io/fabroq-free-tools/harf/): an Arabic game. Find the one different letter, 45 seconds, free in the browser.
- [أوراق حروف مجانية للطباعة](https://loaitayem.github.io/fabroq-free-tools/arabic-letters/): three free Arabic letter sheets to print, with answers. Find the one different letter in each box.
- [كمّلوا المثل](https://loaitayem.github.io/fabroq-free-tools/amthal/): an Arabic game. Finish the popular proverb, 45 seconds, free in the browser.
- [معاني الأمثال الشعبية](https://loaitayem.github.io/fabroq-free-tools/amthal-maani/): what 24 popular Arabic proverbs mean, one short line each, in Arabic.

The samples are invented. The scanner makes estimates; check them against your own statement. Cash Runway shows month-end balances and is a planning aid, not financial advice.

The two file checks are not virus scanners. They say what they found, or that they found nothing; never that a file is safe. Known limit of the PDF check: a web link that opens by itself can, in a specially built file, show up as an ordinary link.

What did the total miss? reads SUM, AVERAGE and SUBTOTAL, and totals typed by hand. It does not check SUMIF or pivot tables, and it cannot know which rows you left out on purpose.

Is it really blacked out? cannot judge what is left in plain sight, and it does not check the part of a photo outside its crop. It reads PDFs with Mozilla's pdf.js (Apache 2.0 licence, in `under-the-bar/pdf/LICENSE`).

Which invoices did they pay? finds invoices paid in full. If none fit, it tries one discount on all of them and half of one invoice; other part payments it can’t see. Is the interest right? follows loans where interest is worked out on what is still owed, not credit cards. A charge that does not fit is a question for the lender, not proof of a mistake.

Did Excel swap your dates? needs a trace to go by: dates that stayed text, none past the 12th, or a list out of order. If every date moved and no trace is left, it finds nothing.

Foot & Tie reads the PDF files you download from your bank, not scans or photos. It does not know every bank's layout: a statement that does not add up is marked. In the last blind test, on 100 made-up statements it had never seen, it read 88 completely right, marked 9, and passed 3 with the right amounts in the wrong year. That fault is repaired; a new blind test has not been run since. It reads PDFs with Mozilla's pdf.js (Apache 2.0 licence, in `foot-and-tie/LICENSE`).
