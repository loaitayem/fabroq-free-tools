"use strict";

(function () {
  const LEVEL_SECONDS = 90;
  const POINTS_FIX = 150;
  const POINTS_STREAK_STEP = 25;
  const POINTS_WRONG = 25;
  const POINTS_HINT = 20;
  const POINTS_PER_SEC = 5;
  const POINTS_PERFECT = 100;

  // One complete 10-row Q4 export containing 6 realistic data-cleaning issues:
  // - 2 duplicate pairs (clicking either row in a pair removes the duplicate copy)
  // - 2 mixed-format dates to standardize to ISO (YYYY-MM-DD)
  // - 2 junk rows (1 test placeholder, 1 embedded page subtotal)
  const INITIAL_ROWS = [
    {
      id: "r1",
      num: 1,
      date: "2026-10-02",
      merchant: "Harbor Coffee Roasters",
      category: "Meals",
      amount: 18.40,
      issue: null,
      cleanNote: "Row #1 is already clean: ISO date, unique merchant, and a valid meal charge."
    },
    {
      id: "r2",
      num: 2,
      date: "2026-10-04",
      merchant: "CloudHost Billing",
      category: "Software",
      amount: 49.00,
      issue: {
        id: "dup-cloud",
        type: "duplicate",
        pairId: "r5",
        removeId: "r5",
        lesson: "Duplicate removed! Keeping both CloudHost rows would double-count $49.00."
      },
      cleanNote: "Row #2 is the kept CloudHost charge now that its duplicate is gone."
    },
    {
      id: "r3",
      num: 3,
      date: "10/09/26",
      merchant: "Oakwood Office Supply",
      category: "Supplies",
      amount: 86.20,
      issue: {
        id: "date-oak",
        type: "date",
        fixedDate: "2026-10-09",
        lesson: "Date standardized: 10/09/26 -> 2026-10-09. ISO dates sort reliably in every tool."
      },
      cleanNote: "Row #3 is already clean now that its date uses YYYY-MM-DD."
    },
    {
      id: "r4",
      num: 4,
      date: "---",
      merchant: "TEST_IMPORT_999",
      category: "N/A",
      amount: 0.00,
      issue: {
        id: "junk-test",
        type: "junk",
        lesson: "Junk flagged! Placeholder test rows sneak into exports and corrupt row counts."
      }
    },
    {
      id: "r5",
      num: 5,
      date: "2026-10-04",
      merchant: "CloudHost Billing",
      category: "Software",
      amount: 49.00,
      issue: {
        id: "dup-cloud",
        type: "duplicate",
        pairId: "r2",
        removeId: "r5",
        lesson: "Duplicate removed! Keeping both CloudHost rows would double-count $49.00."
      }
    },
    {
      id: "r6",
      num: 6,
      date: "2026-10-12",
      merchant: "Riverfront Print Co.",
      category: "Marketing",
      amount: 135.00,
      issue: null,
      cleanNote: "Row #6 is already clean: valid ISO date, unique vendor, and a real print charge."
    },
    {
      id: "r7",
      num: 7,
      date: "2026-10-18",
      merchant: "Metro Transit Pass",
      category: "Travel",
      amount: 64.50,
      issue: {
        id: "dup-metro",
        type: "duplicate",
        pairId: "r9",
        removeId: "r9",
        lesson: "Duplicate merged! METRO TRANSIT PASS matched Metro Transit Pass (same date and amount)."
      },
      cleanNote: "Row #7 is the kept Metro Transit Pass charge now that its duplicate is merged."
    },
    {
      id: "r8",
      num: 8,
      date: "Oct 21, 2026",
      merchant: "Northside Hardware",
      category: "Equipment",
      amount: 52.75,
      issue: {
        id: "date-north",
        type: "date",
        fixedDate: "2026-10-21",
        lesson: "Date standardized: Oct 21, 2026 -> 2026-10-21. Mixing text and numeric dates breaks filters."
      },
      cleanNote: "Row #8 is already clean now that its date uses YYYY-MM-DD."
    },
    {
      id: "r9",
      num: 9,
      date: "2026-10-18",
      merchant: "METRO TRANSIT PASS",
      category: "Travel",
      amount: 64.50,
      issue: {
        id: "dup-metro",
        type: "duplicate",
        pairId: "r7",
        removeId: "r9",
        lesson: "Duplicate merged! METRO TRANSIT PASS matched Metro Transit Pass (same date and amount)."
      }
    },
    {
      id: "r10",
      num: 10,
      date: "2026-10-25",
      merchant: "Subtotal — Page 1",
      category: "—",
      amount: 412.80,
      issue: {
        id: "junk-sub",
        type: "junk",
        lesson: "Junk flagged! Page subtotal rows mixed into transactions silently double your totals."
      }
    }
  ];

  const TOTAL_ISSUES = 6;
  const TARGETS = { duplicate: 2, date: 2, junk: 2 };

  const $ = (id) => document.getElementById(id);

  const els = {
    tableBody: $("tableBody"),
    timerBox: $("timerBox"),
    timerValue: $("timerValue"),
    timerHint: $("timerHint"),
    scoreValue: $("scoreValue"),
    streakValue: $("streakValue"),
    progressValue: $("progressValue"),
    progressBar: $("progressBar"),
    countDup: $("countDup"),
    countDate: $("countDate"),
    countJunk: $("countJunk"),
    pillDup: $("pillDup"),
    pillDate: $("pillDate"),
    pillJunk: $("pillJunk"),
    coach: $("coach"),
    coachTag: $("coachTag"),
    coachText: $("coachText"),
    sheetMeta: $("sheetMeta"),
    cleanTotal: $("cleanTotal"),
    hintBtn: $("hintBtn"),
    openWinBtn: $("openWinBtn"),
    resetTopBtn: $("resetTopBtn"),
    howBtn: $("howBtn"),
    winDialog: $("winDialog"),
    closeWinBtn: $("closeWinBtn"),
    winRank: $("winRank"),
    winSummary: $("winSummary"),
    finalScore: $("finalScore"),
    finalTime: $("finalTime"),
    finalAccuracy: $("finalAccuracy"),
    finalTotal: $("finalTotal"),
    scoreBreakdown: $("scoreBreakdown"),
    reviewBtn: $("reviewBtn"),
    playAgainBtn: $("playAgainBtn"),
    timeDialog: $("timeDialog"),
    closeTimeBtn: $("closeTimeBtn"),
    timeSummary: $("timeSummary"),
    keepGoingBtn: $("keepGoingBtn"),
    retryTimeBtn: $("retryTimeBtn"),
    howDialog: $("howDialog"),
    closeHowBtn: $("closeHowBtn"),
    gotItBtn: $("gotItBtn")
  };

  let state = null;
  let timerId = null;

  function cloneInitialRows() {
    return INITIAL_ROWS.map((row) => ({
      ...row,
      issue: row.issue ? { ...row.issue } : null,
      status: "open", // "open" | "fixed" | "removed" | "kept"
      statusLabel: ""
    }));
  }

  function createFreshState() {
    return {
      rows: cloneInitialRows(),
      selectedRowId: null,
      hintedRowId: null,
      solvedIssues: new Set(),
      solvedByType: { duplicate: 0, date: 0, junk: 0 },
      score: 0,
      baseScore: 0,
      streak: 0,
      bestStreak: 0,
      correctMoves: 0,
      wrongMoves: 0,
      hintsUsed: 0,
      secondsLeft: LEVEL_SECONDS,
      elapsedSeconds: 0,
      started: false,
      finished: false,
      untimed: false,
      timeBonus: 0,
      perfectBonus: 0
    };
  }

  function formatTime(sec) {
    const clamped = Math.max(0, Math.floor(sec));
    const m = Math.floor(clamped / 60);
    const s = clamped % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function formatMoney(num) {
    return "$" + num.toFixed(2);
  }

  function svgIcon(symbolId) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + symbolId);
    svg.appendChild(use);
    return svg;
  }

  function setCoach(kind, tag, text) {
    els.coach.className = "coach" + (kind ? " " + kind : "");
    els.coachTag.textContent = tag;
    els.coachText.textContent = text;
  }

  function startTimerIfNeeded() {
    if (state.started || state.finished) return;
    state.started = true;
    els.timerHint.textContent = "Clock running";
    clearInterval(timerId);
    timerId = setInterval(() => {
      if (state.finished || state.untimed) {
        clearInterval(timerId);
        return;
      }
      state.elapsedSeconds += 1;
      state.secondsLeft = Math.max(0, state.secondsLeft - 1);
      updateHud();
      if (state.secondsLeft === 0) {
        clearInterval(timerId);
        handleTimeout();
      }
    }, 1000);
    updateHud();
  }

  function handleTimeout() {
    if (state.finished) return;
    const solved = state.solvedIssues.size;
    els.timeSummary.textContent =
      "You fixed " + solved + " of " + TOTAL_ISSUES + " issues with " + state.score + " points. Try another sprint or finish this table untimed.";
    if (!els.timeDialog.open) {
      els.timeDialog.showModal();
    }
  }

  function activeRowsTotal() {
    return state.rows
      .filter((r) => r.status !== "removed")
      .reduce((sum, r) => sum + r.amount, 0);
  }

  function updateHud() {
    const solved = state.solvedIssues.size;
    els.timerValue.textContent = state.untimed ? "Untimed" : formatTime(state.secondsLeft);

    els.timerBox.classList.remove("low", "urgent");
    if (!state.untimed && !state.finished) {
      if (state.secondsLeft <= 15) {
        els.timerBox.classList.add("urgent");
      } else if (state.secondsLeft <= 30) {
        els.timerBox.classList.add("low");
      }
    }

    if (state.finished) {
      els.timerHint.textContent = state.untimed
        ? "Completed untimed"
        : "Finished in " + formatTime(state.elapsedSeconds);
    } else if (state.untimed) {
      els.timerHint.textContent = "Practice mode";
    } else if (!state.started) {
      els.timerHint.textContent = "Starts on first click";
    } else {
      els.timerHint.textContent = "Clock running";
    }

    els.scoreValue.textContent = String(state.score);
    els.streakValue.textContent =
      state.streak >= 2
        ? state.streak + "x streak (+bonus)"
        : state.streak === 1
          ? "1 fix in a row"
          : "No streak yet";

    els.progressValue.textContent = solved + " / " + TOTAL_ISSUES;
    els.progressBar.value = solved;

    els.countDup.textContent = state.solvedByType.duplicate + "/" + TARGETS.duplicate;
    els.countDate.textContent = state.solvedByType.date + "/" + TARGETS.date;
    els.countJunk.textContent = state.solvedByType.junk + "/" + TARGETS.junk;

    els.pillDup.classList.toggle("complete", state.solvedByType.duplicate >= TARGETS.duplicate);
    els.pillDate.classList.toggle("complete", state.solvedByType.date >= TARGETS.date);
    els.pillJunk.classList.toggle("complete", state.solvedByType.junk >= TARGETS.junk);

    const remainingRows = state.rows.filter((r) => r.status !== "removed").length;
    const remainingIssues = TOTAL_ISSUES - solved;
    els.sheetMeta.textContent =
      remainingIssues === 0
        ? remainingRows + " clean rows · ready to report"
        : remainingRows + " active rows · " + remainingIssues + (remainingIssues === 1 ? " issue left" : " issues left");

    els.cleanTotal.textContent = formatMoney(activeRowsTotal());
    els.hintBtn.disabled = state.finished;
    els.openWinBtn.hidden = !state.finished;
  }

  function isRowStillActionable(row) {
    return row.status !== "removed";
  }

  function getActiveIssue(row) {
    if (!row.issue) return null;
    if (state.solvedIssues.has(row.issue.id)) return null;
    return row.issue;
  }

  function selectRow(rowId) {
    if (state.finished) return;
    const row = state.rows.find((r) => r.id === rowId);
    if (!row || !isRowStillActionable(row)) return;

    startTimerIfNeeded();
    state.selectedRowId = state.selectedRowId === rowId ? null : rowId;
    renderTable();
  }

  function shakeRow(rowId) {
    const node = els.tableBody.querySelector('[data-row-id="' + rowId + '"]');
    if (!node) return;
    node.classList.remove("shake");
    void node.offsetWidth;
    node.classList.add("shake");
  }

  function wrongReason(row, actionType) {
    const active = getActiveIssue(row);
    if (!active) {
      return row.cleanNote || "That row is already clean — leave valid transactions untouched.";
    }
    if (active.type === "duplicate") {
      return "Close! That row is a real charge, just imported twice. Try Remove duplicate instead.";
    }
    if (active.type === "date") {
      if (actionType === "junk") {
        return "Don't drop it — " + row.merchant + " is a real purchase. Fix its non-ISO date (" + row.date + ").";
      }
      return "Not a duplicate — " + row.merchant + " only appears once. Check its date format (" + row.date + ").";
    }
    if (active.type === "junk") {
      if (actionType === "date") {
        return "Fixing a date won't save this row — it does not belong in a transaction list. Flag it as junk.";
      }
      return "Not a duplicate — this row is export noise rather than a repeated charge. Flag it as junk.";
    }
    return "Not the right fix for this row.";
  }

  function applyAction(rowId, actionType) {
    if (state.finished) return;
    const row = state.rows.find((r) => r.id === rowId);
    if (!row || !isRowStillActionable(row)) return;

    startTimerIfNeeded();
    const active = getActiveIssue(row);

    if (active && active.type === actionType) {
      // Correct fix
      state.solvedIssues.add(active.id);
      state.solvedByType[active.type] += 1;
      state.correctMoves += 1;
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;

      const streakBonus = (state.streak - 1) * POINTS_STREAK_STEP;
      const gained = POINTS_FIX + streakBonus;
      state.score += gained;
      state.baseScore += gained;

      if (active.type === "date") {
        row.date = active.fixedDate;
        row.status = "fixed";
        row.statusLabel = "Date fixed";
      } else if (active.type === "junk") {
        row.status = "removed";
        row.statusLabel = "Junk removed";
      } else if (active.type === "duplicate") {
        const removeRow = state.rows.find((r) => r.id === active.removeId);
        const keepRow = state.rows.find((r) => r.id !== active.removeId && r.issue && r.issue.id === active.id);
        if (removeRow) {
          removeRow.status = "removed";
          removeRow.statusLabel = "Duplicate removed";
        }
        if (keepRow) {
          keepRow.status = "fixed";
          keepRow.statusLabel = "Kept 1 copy";
        }
      }

      if (state.hintedRowId === rowId || (active.pairId && state.hintedRowId === active.pairId)) {
        state.hintedRowId = null;
      }
      state.selectedRowId = null;

      const bonusNote = streakBonus > 0 ? " (+" + gained + " pts · " + state.streak + "x streak)" : " (+" + gained + " pts)";
      setCoach("good", "Fixed", active.lesson + bonusNote);

      renderTable();
      updateHud();

      if (state.solvedIssues.size >= TOTAL_ISSUES) {
        finishLevel();
      }
    } else {
      // Wrong fix or clean row clicked
      state.wrongMoves += 1;
      state.streak = 0;
      state.score = Math.max(0, state.score - POINTS_WRONG);

      setCoach("bad", "-" + POINTS_WRONG + " pts", wrongReason(row, actionType));
      updateHud();
      shakeRow(rowId);
    }
  }

  function useHint() {
    if (state.finished) return;
    startTimerIfNeeded();

    // Prefer highlighting a row with an unsolved issue (avoiding already-hinted row if possible)
    const candidates = state.rows.filter((r) => {
      const active = getActiveIssue(r);
      if (!active) return false;
      // For duplicate pairs, prefer pointing at the duplicate copy row
      if (active.type === "duplicate" && active.removeId !== r.id) return false;
      return true;
    });

    if (candidates.length === 0) return;

    const chosen = candidates.find((r) => r.id !== state.hintedRowId) || candidates[0];
    state.hintedRowId = chosen.id;
    state.selectedRowId = chosen.id;
    state.hintsUsed += 1;
    state.streak = 0;
    state.score = Math.max(0, state.score - POINTS_HINT);

    setCoach(
      "hint",
      "Hint (-" + POINTS_HINT + ")",
      "Take a closer look at row #" + chosen.num + " (" + chosen.merchant + "). Pick the right fix below."
    );

    renderTable();
    updateHud();

    const rowEl = els.tableBody.querySelector('[data-row-id="' + chosen.id + '"]');
    if (rowEl && typeof rowEl.scrollIntoView === "function") {
      rowEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function finishLevel() {
    state.finished = true;
    clearInterval(timerId);
    state.selectedRowId = null;
    state.hintedRowId = null;

    state.timeBonus = state.untimed ? 0 : state.secondsLeft * POINTS_PER_SEC;
    state.perfectBonus = state.wrongMoves === 0 && state.hintsUsed === 0 ? POINTS_PERFECT : 0;
    state.score += state.timeBonus + state.perfectBonus;

    const totalAttempts = state.correctMoves + state.wrongMoves;
    const accuracy = totalAttempts > 0 ? Math.round((state.correctMoves / totalAttempts) * 100) : 100;

    let rank = "Table Tamer";
    if (state.wrongMoves === 0 && state.hintsUsed === 0 && !state.untimed && state.secondsLeft >= 30) {
      rank = "Data Surgeon";
    } else if (accuracy >= 85 && state.score >= 1000) {
      rank = "Clean-Sheet Pro";
    }

    const initialTotal = INITIAL_ROWS.reduce((sum, r) => sum + r.amount, 0);
    const cleanedTotal = activeRowsTotal();
    const removedDollars = Math.max(0, initialTotal - cleanedTotal);

    els.winRank.textContent = rank;
    els.winSummary.textContent =
      "All 6 issues resolved — you caught " +
      formatMoney(removedDollars) +
      " in phantom duplicates and page subtotals before reporting.";
    els.finalScore.textContent = String(state.score);
    els.finalTime.textContent = state.untimed ? "Untimed" : formatTime(state.elapsedSeconds);
    els.finalAccuracy.textContent = accuracy + "%";
    els.finalTotal.textContent = formatMoney(cleanedTotal);

    const parts = ["Fixes & streaks: " + state.baseScore + " pts"];
    if (state.timeBonus > 0) {
      parts.push("Speed bonus (" + state.secondsLeft + "s left): +" + state.timeBonus + " pts");
    }
    if (state.perfectBonus > 0) {
      parts.push("Zero-mistake bonus: +" + state.perfectBonus + " pts");
    }
    if (state.wrongMoves > 0) {
      parts.push("Mistakes: " + state.wrongMoves);
    }
    if (state.hintsUsed > 0) {
      parts.push("Hints: " + state.hintsUsed);
    }
    els.scoreBreakdown.textContent = parts.join(" · ");

    setCoach("good", "Complete", "Table clean! Final score: " + state.score + " pts (" + rank + ").");
    renderTable();
    updateHud();

    if (els.timeDialog.open) els.timeDialog.close();
    els.winDialog.showModal();
  }

  function renderTable() {
    els.tableBody.textContent = "";

    state.rows.forEach((row) => {
      const item = document.createElement("div");
      item.className = "row-item";
      item.setAttribute("role", "listitem");
      item.dataset.rowId = row.id;

      if (state.selectedRowId === row.id) item.classList.add("selected");
      if (state.hintedRowId === row.id) item.classList.add("hinted");
      if (row.status === "fixed") item.classList.add("resolved-fixed");
      if (row.status === "removed") item.classList.add("resolved-removed");

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "row-trigger";
      trigger.disabled = !isRowStillActionable(row) || state.finished;
      trigger.setAttribute("aria-expanded", String(state.selectedRowId === row.id));
      trigger.setAttribute(
        "aria-label",
        "Row " + row.num + ", " + row.date + ", " + row.merchant + ", " + formatMoney(row.amount)
      );
      trigger.addEventListener("click", () => selectRow(row.id));

      const numEl = document.createElement("span");
      numEl.className = "row-num";
      numEl.textContent = String(row.num).padStart(2, "0");

      const dateEl = document.createElement("span");
      dateEl.className = "cell-date";
      dateEl.textContent = row.date;

      const merchantEl = document.createElement("span");
      merchantEl.className = "cell-merchant";
      merchantEl.textContent = row.merchant;

      const catEl = document.createElement("span");
      catEl.className = "cell-category";
      catEl.textContent = row.category;

      const amtEl = document.createElement("span");
      amtEl.className = "cell-amount";
      amtEl.textContent = formatMoney(row.amount);

      const statusEl = document.createElement("span");
      statusEl.className = "cell-status";
      const badge = document.createElement("span");
      if (row.status === "fixed") {
        badge.className = "badge fixed";
        badge.appendChild(svgIcon("check"));
        badge.appendChild(document.createTextNode(row.statusLabel));
      } else if (row.status === "removed") {
        badge.className = "badge removed";
        badge.textContent = row.statusLabel;
      } else if (state.finished) {
        badge.className = "badge fixed";
        badge.appendChild(svgIcon("check"));
        badge.appendChild(document.createTextNode("Clean"));
      } else {
        badge.className = "badge open";
        badge.textContent = state.selectedRowId === row.id ? "Choose fix" : "Inspect";
      }
      statusEl.appendChild(badge);

      trigger.append(numEl, dateEl, merchantEl, catEl, amtEl, statusEl);
      item.appendChild(trigger);

      if (state.selectedRowId === row.id && !state.finished && isRowStillActionable(row)) {
        const bar = document.createElement("div");
        bar.className = "fix-bar";

        const prompt = document.createElement("span");
        prompt.className = "fix-prompt";
        prompt.textContent = "Row #" + row.num + " — pick an action:";

        const actions = document.createElement("div");
        actions.className = "fix-actions";

        const btns = [
          { type: "duplicate", label: "Remove duplicate", key: "1", icon: "copy", cls: "dup" },
          { type: "date", label: "Fix date → YYYY-MM-DD", key: "2", icon: "calendar", cls: "date" },
          { type: "junk", label: "Flag junk", key: "3", icon: "trash", cls: "junk" }
        ];

        btns.forEach((cfg) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "fix-btn " + cfg.cls;
          btn.dataset.action = cfg.type;
          btn.appendChild(svgIcon(cfg.icon));
          btn.appendChild(document.createTextNode(cfg.label));
          const k = document.createElement("span");
          k.className = "key";
          k.textContent = cfg.key;
          btn.appendChild(k);
          btn.addEventListener("click", () => applyAction(row.id, cfg.type));
          actions.appendChild(btn);
        });

        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "fix-cancel";
        cancel.textContent = "Leave clean";
        cancel.addEventListener("click", () => {
          state.selectedRowId = null;
          renderTable();
        });
        actions.appendChild(cancel);

        bar.append(prompt, actions);
        item.appendChild(bar);
      }

      els.tableBody.appendChild(item);
    });
  }

  function resetGame() {
    clearInterval(timerId);
    if (els.winDialog.open) els.winDialog.close();
    if (els.timeDialog.open) els.timeDialog.close();
    state = createFreshState();
    setCoach(
      "",
      "Ready",
      "Scan the 10 rows below. Watch for duplicate charges, non-ISO dates (anything other than YYYY-MM-DD), and test or subtotal rows that do not belong."
    );
    renderTable();
    updateHud();
  }

  // Event wiring
  els.hintBtn.addEventListener("click", useHint);
  els.resetTopBtn.addEventListener("click", resetGame);
  els.openWinBtn.addEventListener("click", () => els.winDialog.showModal());

  els.howBtn.addEventListener("click", () => els.howDialog.showModal());
  els.closeHowBtn.addEventListener("click", () => els.howDialog.close());
  els.gotItBtn.addEventListener("click", () => els.howDialog.close());

  els.closeWinBtn.addEventListener("click", () => els.winDialog.close());
  els.reviewBtn.addEventListener("click", () => els.winDialog.close());
  els.playAgainBtn.addEventListener("click", resetGame);

  els.closeTimeBtn.addEventListener("click", () => {
    state.untimed = true;
    els.timeDialog.close();
    updateHud();
  });
  els.keepGoingBtn.addEventListener("click", () => {
    state.untimed = true;
    els.timeDialog.close();
    setCoach("", "Untimed", "Take your time and finish cleaning the remaining rows.");
    updateHud();
  });
  els.retryTimeBtn.addEventListener("click", resetGame);

  // Close dialogs on backdrop click
  [els.winDialog, els.timeDialog, els.howDialog].forEach((dlg) => {
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) {
        if (dlg === els.timeDialog) {
          state.untimed = true;
          updateHud();
        }
        dlg.close();
      }
    });
  });

  // Keyboard shortcuts when a row is selected (1 = duplicate, 2 = date, 3 = junk, Esc = deselect)
  document.addEventListener("keydown", (e) => {
    if (els.winDialog.open || els.timeDialog.open || els.howDialog.open) return;
    if (!state || state.finished || !state.selectedRowId) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === "1") {
      e.preventDefault();
      applyAction(state.selectedRowId, "duplicate");
    } else if (e.key === "2") {
      e.preventDefault();
      applyAction(state.selectedRowId, "date");
    } else if (e.key === "3") {
      e.preventDefault();
      applyAction(state.selectedRowId, "junk");
    } else if (e.key === "Escape") {
      state.selectedRowId = null;
      renderTable();
    }
  });

  resetGame();
})();
