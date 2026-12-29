# Check the file before you trust it

Thirteen free checks for bank statements, spreadsheets, PDFs and payments. They run in your browser. No account needed. Your files stay on your device.

**[Open the checks](https://loaitayem.github.io/fabroq-free-tools/)** · [Browse all 13 checks](#what-do-you-want-to-check)

[![A year of bank statements as twelve boxes with their balances. June is missing, and September has lost a page.](share/see-foot-and-tie.png)](https://loaitayem.github.io/fabroq-free-tools/foot-and-tie/)

**[Find a missing bank statement](https://loaitayem.github.io/fabroq-free-tools/foot-and-tie/)**

[<img src="share/see-lookup.png" width="400" alt="Two part codes that look the same. The T and the P of the first are marked, because they are Cyrillic letters.">](https://loaitayem.github.io/fabroq-free-tools/lookup/)

**[See why two identical-looking codes don’t match](https://loaitayem.github.io/fabroq-free-tools/lookup/)**

[<img src="share/see-under-the-bar.png" width="400" alt="A letter with a black bar lifted. The name under it can still be read.">](https://loaitayem.github.io/fabroq-free-tools/under-the-bar/)

**[Check whether someone can copy the text under a black bar](https://loaitayem.github.io/fabroq-free-tools/under-the-bar/)**

## What do you want to check?

| What you’re checking | The check | What you get |
| --- | --- | --- |
| Bank statements, PDF | [Foot & Tie](https://loaitayem.github.io/fabroq-free-tools/foot-and-tie/) | Each statement added up against its own balances, the missing months and pages, and the request to your client |
| Bank statement and books | [Bank vs Books](https://loaitayem.github.io/fabroq-free-tools/bank-vs-books/) | What is missing, entered twice or typed wrong |
| A payment without a note | [Which invoices did they pay?](https://loaitayem.github.io/fabroq-free-tools/which-invoices/) | Sets of open invoices that add up to it |
| A loan history | [Is the interest right?](https://loaitayem.github.io/fabroq-free-tools/loan-interest/) | The charges that don’t follow the lender’s own way of counting |
| Card or bank charges | [Spend Scanner](https://loaitayem.github.io/fabroq-free-tools/spend-scanner/) | The charges that keep coming back, and what they cost in a year |
| The next twelve months | [Cash Runway](https://loaitayem.github.io/fabroq-free-tools/cash-runway/) | The month when cash gets tight |
| A lookup that fails | [Why can’t VLOOKUP find it?](https://loaitayem.github.io/fabroq-free-tools/lookup/) | The characters that differ, and a formula to try |
| A total in Excel | [What did the total miss?](https://loaitayem.github.io/fabroq-free-tools/total-check/) | The amounts it left out, and how far off it is |
| Dates in Excel | [Did Excel swap your dates?](https://loaitayem.github.io/fabroq-free-tools/swapped-dates/) | The dates with day and month exchanged, and a repaired copy |
| A list Excel has changed | [What did Excel do to this file?](https://loaitayem.github.io/fabroq-free-tools/what-excel-did/) | Review possible changes to barcodes, ZIP codes and sizes, then save a corrected copy |
| A workbook from somebody else | [Spreadsheet Check](https://loaitayem.github.io/fabroq-free-tools/spreadsheet-check/) | Its macros, outside links and web formulas |
| A blacked out PDF | [Is it really blacked out?](https://loaitayem.github.io/fabroq-free-tools/under-the-bar/) | The words still under the bars, and a copy without them |
| A W-2 | [Why doesn’t my W-2 match my pay stub?](https://loaitayem.github.io/fabroq-free-tools/w2-vs-pay-stub/) | An estimate from your final pay stub beside each W-2 amount we can check |

Done for today? Play [Barrel Road](https://loaitayem.github.io/fabroq-free-tools/barrel-road/), a free barrel-and-gate game in your browser.

## What the checks can’t do

The samples are invented. Spend Scanner makes estimates; check them against your own statement. Cash Runway shows month-end balances and is a planning aid, not financial advice.

Spreadsheet Check is not a virus scanner. It says what it found, or that it found nothing; never that a file is safe.

The Excel total check reads SUM, AVERAGE, SUBTOTAL and totals you typed yourself. It skips SUMIF and pivot tables. It can’t tell which rows you meant to leave out.

The redaction check can’t tell which visible details you meant to hide. It doesn’t check what’s outside the crop of a photo. It reads PDFs with Mozilla’s pdf.js (Apache 2.0 licence, in `under-the-bar/pdf/LICENSE`).

The invoice check looks for invoices paid in full. If none match, it tries applying the same discount to all of them and looks for a half payment on one invoice. It can’t spot other partial payments.

Use the interest check for loans that charge interest on the remaining balance. It doesn’t cover credit cards. If a charge looks odd, ask your lender how they calculated it.

The date check looks for dates stored as text, a list out of order or dates that all fall on or before the 12th. If Excel swapped every date and left no clues, the check won’t spot it.

Download the PDF from your bank. Foot & Tie can’t read scans or photos. Some bank layouts are hard to read. Even when the amounts balance, compare a few dates and descriptions with the original. In a blind test of 100 made-up statements, Foot & Tie read 88 correctly and flagged 9 for review. It got the amounts right on the other 3 but put the payments in the wrong year. We fixed that error and haven’t run a new blind test yet. It reads PDFs with Mozilla’s pdf.js (Apache 2.0 licence, in `foot-and-tie/LICENSE`).
