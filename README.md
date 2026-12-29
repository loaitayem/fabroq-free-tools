# Check the file before you trust it

Thirteen small checks for the files that cost you money when they are wrong: bank statements, Excel lists, PDFs, a payment without a note. Each one runs in your browser. No account, and your file isn’t uploaded.

**[Open the checks](https://loaitayem.github.io/fabroq-free-tools/)**

[![A year of bank statements as twelve boxes with their balances. June is missing, and September has lost a page.](share/see-foot-and-tie.png)](https://loaitayem.github.io/fabroq-free-tools/foot-and-tie/)

| [![Two part codes that look the same. The T and the P of the first are marked, because they are Cyrillic letters.](share/see-lookup.png)](https://loaitayem.github.io/fabroq-free-tools/lookup/) | [![A letter with a black bar lifted. The name under it can still be read.](share/see-under-the-bar.png)](https://loaitayem.github.io/fabroq-free-tools/under-the-bar/) |
| --- | --- |

## What do you want to check?

| Your file | The check | What you get |
| --- | --- | --- |
| Bank statements, PDF | [Foot & Tie](https://loaitayem.github.io/fabroq-free-tools/foot-and-tie/) | Each statement added up against its own balances, the missing months and pages, and the request to your client |
| Bank statement and books | [Bank vs Books](https://loaitayem.github.io/fabroq-free-tools/bank-vs-books/) | What is missing, entered twice or typed wrong |
| A payment without a note | [Which invoices did they pay?](https://loaitayem.github.io/fabroq-free-tools/which-invoices/) | Every set of open invoices that adds up to the sum |
| A loan history | [Is the interest right?](https://loaitayem.github.io/fabroq-free-tools/loan-interest/) | The charges that don’t follow the lender’s own way of counting |
| Card or bank charges | [Spend Scanner](https://loaitayem.github.io/fabroq-free-tools/spend-scanner/) | The charges that keep coming back, and what they cost in a year |
| The next twelve months | [Cash Runway](https://loaitayem.github.io/fabroq-free-tools/cash-runway/) | The month when cash gets tight |
| A lookup that fails | [Why can’t VLOOKUP find it?](https://loaitayem.github.io/fabroq-free-tools/lookup/) | The character that stops the match, and a formula that finds the row |
| A total in Excel | [What did the total miss?](https://loaitayem.github.io/fabroq-free-tools/total-check/) | The amounts it left out, and how far off it is |
| Dates in Excel | [Did Excel swap your dates?](https://loaitayem.github.io/fabroq-free-tools/swapped-dates/) | The dates with day and month exchanged, and a repaired copy |
| A list Excel has changed | [What did Excel do to this file?](https://loaitayem.github.io/fabroq-free-tools/what-excel-did/) | Damaged barcodes, ZIP codes and sizes, and a repaired copy |
| A workbook from somebody else | [Spreadsheet Check](https://loaitayem.github.io/fabroq-free-tools/spreadsheet-check/) | Its macros, outside links and web formulas |
| A blacked out PDF | [Is it really blacked out?](https://loaitayem.github.io/fabroq-free-tools/under-the-bar/) | The words still under the bars, and a copy without them |
| A W-2 | [Why doesn’t my W-2 match my pay stub?](https://loaitayem.github.io/fabroq-free-tools/w2-vs-pay-stub/) | Each box beside an estimate from your last stub, before you file |

Finished? [Barrel Road](https://loaitayem.github.io/fabroq-free-tools/barrel-road/) is the game from the zombie ads, and this one you can really play.

## What the checks can’t do

The samples are invented. Spend Scanner makes estimates; check them against your own statement. Cash Runway shows month-end balances and is a planning aid, not financial advice.

Spreadsheet Check is not a virus scanner. It says what it found, or that it found nothing; never that a file is safe.

What did the total miss? reads SUM, AVERAGE and SUBTOTAL, and totals typed by hand. It does not check SUMIF or pivot tables, and it cannot know which rows you left out on purpose.

Is it really blacked out? cannot judge what is left in plain sight, and it does not check the part of a photo outside its crop. It reads PDFs with Mozilla's pdf.js (Apache 2.0 licence, in `under-the-bar/pdf/LICENSE`).

Which invoices did they pay? finds invoices paid in full. If none fit, it tries one discount on all of them and half of one invoice; other part payments it can’t see. Is the interest right? follows loans where interest is worked out on what is still owed, not credit cards. A charge that does not fit is a question for the lender, not proof of a mistake.

Did Excel swap your dates? needs a trace to go by: dates that stayed text, none past the 12th, or a list out of order. If every date moved and no trace is left, it finds nothing.

Foot & Tie reads the PDF files you download from your bank, not scans or photos. It does not know every bank's layout: a statement that does not add up is marked. In the last blind test, on 100 made-up statements it had never seen, it read 88 completely right, marked 9, and passed 3 with the right amounts in the wrong year. That fault is repaired; a new blind test has not been run since. It reads PDFs with Mozilla's pdf.js (Apache 2.0 licence, in `foot-and-tie/LICENSE`).
