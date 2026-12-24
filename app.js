(function () {
  "use strict";

  const THEME_KEY = "cytology_theme";
  const PREV_ORDER_KEY = "cytology_prev_orders";
  const STATE_KEY = "cytology_app_state";

  const QUESTIONS = Array.isArray(window.QUESTIONS) ? window.QUESTIONS : [];

  // DOM elements
  const screens = {
    start: document.getElementById("screen-start"),
    count: document.getElementById("screen-count"),
    quiz: document.getElementById("screen-quiz"),
    summary: document.getElementById("screen-summary")
  };

  const themeToggle = document.getElementById("theme-toggle");
  const themeIcon = document.getElementById("theme-icon");
  const themeLabel = document.getElementById("theme-label");
  const btnTopbarHome = document.getElementById("btn-topbar-home");
  const confirmHomeModal = document.getElementById("confirm-home-modal");
  const btnConfirmCancel = document.getElementById("btn-confirm-cancel");
  const btnConfirmOk = document.getElementById("btn-confirm-ok");

  const typeCheckboxes = Array.from(document.querySelectorAll('input[name="qtype"]'));
  const btnStartNext = document.getElementById("btn-start-next");
  const countChoiceEl = document.getElementById("count-choice");
  const countWrittenEl = document.getElementById("count-written");
  const countOrderEl = document.getElementById("count-order");

  const btnCountBack = document.getElementById("btn-count-back");
  const countAvailableInfo = document.getElementById("count-available-info");
  const questionCountInput = document.getElementById("question-count-input");
  const presetChips = Array.from(document.querySelectorAll(".chip"));
  const countProportionHint = document.getElementById("count-proportion-hint");
  const btnStartQuiz = document.getElementById("btn-start-quiz");

  const quizCounter = document.getElementById("quiz-counter");
  const quizScore = document.getElementById("quiz-score");
  const progressFill = document.getElementById("progress-fill");
  const quizTypeBadge = document.getElementById("quiz-type-badge");
  const quizCheckedSub = document.getElementById("quiz-checked-sub");
  const quizQuestionText = document.getElementById("quiz-question-text");
  const quizQuestionSubtitle = document.getElementById("quiz-question-subtitle");
  const quizAnswerArea = document.getElementById("quiz-answer-area");
  const quizNotice = document.getElementById("quiz-notice");
  const btnCheck = document.getElementById("btn-check");
  const btnNext = document.getElementById("btn-next");

  const summaryScoreBlock = document.getElementById("summary-score-block");
  const summaryScoreValue = document.getElementById("summary-score-value");
  const summaryScorePercent = document.getElementById("summary-score-percent");
  const summaryNoTestsNote = document.getElementById("summary-no-tests-note");
  const summaryMistakesBlock = document.getElementById("summary-mistakes-block");
  const summaryMistakesList = document.getElementById("summary-mistakes-list");
  const summaryOtherBlock = document.getElementById("summary-other-block");
  const summaryOtherList = document.getElementById("summary-other-list");
  const btnRetry = document.getElementById("btn-retry");
  const btnHome = document.getElementById("btn-home");

  // State
  let currentScreen = "start";
  let selectedTypes = [];
  let lastRequestedCount = 20;
  let session = null;

  function saveAppState() {
    safeSetStorage(
      STATE_KEY,
      JSON.stringify({
        screen: currentScreen,
        selectedTypes,
        lastRequestedCount,
        session
      })
    );
  }

  function loadAppState() {
    try {
      const raw = safeGetStorage(STATE_KEY, "");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  // Storage helpers
  function safeGetStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : raw;
    } catch (_) {
      return fallback;
    }
  }

  function safeSetStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {
      // Ignore storage errors in restricted contexts
    }
  }

  function loadPrevOrders() {
    try {
      const raw = safeGetStorage(PREV_ORDER_KEY, "{}");
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function savePrevOrders(map) {
    safeSetStorage(PREV_ORDER_KEY, JSON.stringify(map));
  }

  // Theme
  function applyTheme(theme) {
    const normalized = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", normalized);
    if (normalized === "dark") {
      themeIcon.textContent = "☀️";
      themeLabel.textContent = "Светлая тема";
    } else {
      themeIcon.textContent = "🌙";
      themeLabel.textContent = "Тёмная тема";
    }
    safeSetStorage(THEME_KEY, normalized);
  }

  themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });

  // Navigation
  function showScreen(name) {
    currentScreen = name;
    Object.keys(screens).forEach((key) => {
      const el = screens[key];
      const isTarget = key === name;
      el.classList.toggle("active", isTarget);
      el.hidden = !isTarget;
    });
    btnTopbarHome.hidden = name !== "quiz";
    confirmHomeModal.hidden = true;
    saveAppState();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  btnTopbarHome.addEventListener("click", () => {
    confirmHomeModal.hidden = false;
  });

  btnConfirmCancel.addEventListener("click", () => {
    confirmHomeModal.hidden = true;
  });

  btnConfirmOk.addEventListener("click", () => {
    confirmHomeModal.hidden = true;
    session = null;
    showScreen("start");
  });

  confirmHomeModal.addEventListener("click", (e) => {
    if (e.target === confirmHomeModal) {
      confirmHomeModal.hidden = true;
    }
  });

  // Array utilities
  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function arraysEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function shuffleAvoidingPrevious(items, prevOrder, forbiddenOrder) {
    if (items.length <= 1) return items.slice();
    const uniqueCount = new Set(items).size;
    if (uniqueCount <= 1) return items.slice();

    let best = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      const candidate = shuffleArray(items);
      const matchesPrev = prevOrder && arraysEqual(candidate, prevOrder);
      const matchesForbidden = forbiddenOrder && arraysEqual(candidate, forbiddenOrder);
      if (!matchesPrev && !matchesForbidden) {
        return candidate;
      }
      if (!matchesForbidden && !best) {
        best = candidate;
      }
    }
    return best || shuffleArray(items);
  }

  // Initialize counts on Start Screen
  function initStartScreen() {
    const counts = { choice: 0, written: 0, order: 0 };
    QUESTIONS.forEach((q) => {
      if (counts[q.type] !== undefined) counts[q.type]++;
    });
    countChoiceEl.textContent = String(counts.choice);
    countWrittenEl.textContent = String(counts.written);
    countOrderEl.textContent = String(counts.order);
    btnStartNext.disabled = getSelectedTypes().length === 0;
  }

  function getSelectedTypes() {
    return typeCheckboxes.filter((cb) => cb.checked).map((cb) => cb.value);
  }

  typeCheckboxes.forEach((cb) => {
    cb.addEventListener("change", () => {
      selectedTypes = getSelectedTypes();
      btnStartNext.disabled = selectedTypes.length === 0;
      saveAppState();
    });
  });

  function updateCountScreenInfo() {
    const available = QUESTIONS.filter((q) => selectedTypes.includes(q.type)).length;
    countAvailableInfo.textContent = `Доступно вопросов выбранных типов: ${available}`;
    const showProportion = selectedTypes.includes("choice") && selectedTypes.length > 1;
    countProportionHint.hidden = !showProportion;
  }

  btnStartNext.addEventListener("click", () => {
    selectedTypes = getSelectedTypes();
    if (selectedTypes.length === 0) return;

    updateCountScreenInfo();

    showScreen("count");
    questionCountInput.focus();
  });

  btnCountBack.addEventListener("click", () => {
    showScreen("start");
  });

  // Strict digits-only input
  questionCountInput.addEventListener("input", (e) => {
    const cleaned = e.target.value.replace(/\D/g, "");
    if (e.target.value !== cleaned) {
      e.target.value = cleaned;
    }
    const parsed = cleaned === "" ? 0 : parseInt(cleaned, 10);
    lastRequestedCount = Number.isNaN(parsed) ? 0 : parsed;
    saveAppState();
  });

  presetChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      questionCountInput.value = chip.dataset.val;
      const parsed = parseInt(chip.dataset.val, 10);
      lastRequestedCount = Number.isNaN(parsed) ? 0 : parsed;
      saveAppState();
    });
  });

  // Build quiz session
  function buildSession(types, requestedCount) {
    const pools = {
      choice: QUESTIONS.filter((q) => q.type === "choice" && types.includes("choice")),
      written: QUESTIONS.filter((q) => q.type === "written" && types.includes("written")),
      order: QUESTIONS.filter((q) => q.type === "order" && types.includes("order"))
    };

    const allSelected = [].concat(pools.choice, pools.written, pools.order);
    const totalAvailable = allSelected.length;

    let chosenQuestions = [];

    if (requestedCount === 0 || requestedCount >= totalAvailable) {
      chosenQuestions = shuffleArray(allSelected);
    } else if (types.includes("choice") && types.length > 1) {
      const othersPool = [].concat(pools.written, pools.order);
      let otherTarget = Math.round(requestedCount * 0.1);
      if (requestedCount >= 2 && otherTarget < 1 && othersPool.length > 0) {
        otherTarget = 1;
      }
      otherTarget = Math.min(otherTarget, othersPool.length);

      let choiceTarget = Math.min(requestedCount - otherTarget, pools.choice.length);
      if (choiceTarget + otherTarget < requestedCount) {
        otherTarget = Math.min(requestedCount - choiceTarget, othersPool.length);
      }

      const pickedChoices = shuffleArray(pools.choice).slice(0, choiceTarget);
      const pickedOthers = shuffleArray(othersPool).slice(0, otherTarget);
      chosenQuestions = shuffleArray(pickedChoices.concat(pickedOthers));
    } else {
      chosenQuestions = shuffleArray(allSelected).slice(0, requestedCount);
    }

    const prevOrders = loadPrevOrders();
    const pendingQueue = chosenQuestions.map((q) => {
      if (q.type === "choice") {
        const shuffledOptions = shuffleAvoidingPrevious(q.options, prevOrders[q.id], null);
        prevOrders[q.id] = shuffledOptions.slice();
        return {
          q,
          type: "choice",
          options: shuffledOptions,
          selectedOption: null,
          checked: false,
          isCorrect: false
        };
      }

      if (q.type === "written") {
        return {
          q,
          type: "written",
          userText: "",
          checked: false
        };
      }

      // order
      const correctOrder = q.slots.map((s) => s.answer);
      const shuffledItems = shuffleAvoidingPrevious(correctOrder, prevOrders[q.id], correctOrder);
      prevOrders[q.id] = shuffledItems.slice();
      return {
        q,
        type: "order",
        initialOrder: shuffledItems.slice(),
        currentOrder: shuffledItems.slice(),
        selectedSwapIndex: null,
        checked: false
      };
    });

    savePrevOrders(prevOrders);

    const choiceTotal = pendingQueue.filter((item) => item.type === "choice").length;

    return {
      totalCount: pendingQueue.length,
      choiceTotal,
      score: 0,
      pendingQueue,
      completedItems: []
    };
  }

  btnStartQuiz.addEventListener("click", () => {
    const raw = questionCountInput.value.trim();
    const parsed = raw === "" ? 0 : parseInt(raw, 10);
    lastRequestedCount = Number.isNaN(parsed) ? 0 : parsed;
    startNewSession();
  });

  function startNewSession() {
    session = buildSession(selectedTypes, lastRequestedCount);
    showScreen("quiz");
    renderCurrentQuestion("");
  }

  function hasUserAnswer(item) {
    if (item.type === "choice") {
      return item.selectedOption !== null;
    }
    if (item.type === "written") {
      return item.userText.trim().length > 0;
    }
    if (item.type === "order") {
      return !arraysEqual(item.currentOrder, item.initialOrder);
    }
    return false;
  }

  function updateQuizMeta() {
    const currentNum = Math.min(session.completedItems.length + 1, session.totalCount);
    quizCounter.textContent = `Вопрос ${currentNum} из ${session.totalCount}`;
    quizCheckedSub.textContent = `Проверено: ${session.completedItems.length} из ${session.totalCount}`;

    const pct = session.totalCount > 0
      ? Math.round((session.completedItems.length / session.totalCount) * 100)
      : 0;
    progressFill.style.width = `${pct}%`;

    if (session.choiceTotal > 0) {
      quizScore.hidden = false;
      quizScore.textContent = `Баллы: ${session.score}`;
    } else {
      quizScore.hidden = true;
    }
  }

  function renderCurrentQuestion(noticeMessage) {
    const item = session.pendingQueue[0];
    if (!item) {
      renderSummary();
      return;
    }

    updateQuizMeta();

    if (noticeMessage) {
      quizNotice.textContent = noticeMessage;
      quizNotice.hidden = false;
    } else {
      quizNotice.hidden = true;
      quizNotice.textContent = "";
    }

    const typeNames = {
      choice: "Тест",
      written: "Вопрос с ответом",
      order: "Расстановка"
    };
    quizTypeBadge.textContent = typeNames[item.type] || "Вопрос";

    if (item.type === "order") {
      quizQuestionText.textContent = item.q.title || "Расстановка";
      quizQuestionSubtitle.textContent = item.q.question || "";
      quizQuestionSubtitle.hidden = !item.q.question;
    } else {
      quizQuestionText.textContent = item.q.question;
      quizQuestionSubtitle.hidden = true;
    }

    quizAnswerArea.innerHTML = "";

    if (item.type === "choice") {
      renderChoiceArea(item);
    } else if (item.type === "written") {
      renderWrittenArea(item);
    } else if (item.type === "order") {
      renderOrderArea(item);
    }

    btnCheck.disabled = item.checked;
  }

  function renderChoiceArea(item) {
    const list = document.createElement("div");
    list.className = "options-list";

    item.options.forEach((optText) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.disabled = item.checked;

      const marker = document.createElement("span");
      marker.className = "option-marker";
      marker.setAttribute("aria-hidden", "true");

      const textSpan = document.createElement("span");
      textSpan.textContent = optText;

      btn.appendChild(marker);
      btn.appendChild(textSpan);

      const isSelected = item.selectedOption === optText;
      if (item.checked) {
        if (optText === item.q.answer) {
          btn.classList.add("correct");
        } else if (isSelected) {
          btn.classList.add("wrong");
        }
      } else if (isSelected) {
        btn.classList.add("selected");
      }

      btn.addEventListener("click", () => {
        if (item.checked) return;
        item.selectedOption = optText;
        renderChoiceAreaInto(list, item);
        saveAppState();
      });

      list.appendChild(btn);
    });

    quizAnswerArea.appendChild(list);
  }

  function renderChoiceAreaInto(container, item) {
    const buttons = container.querySelectorAll(".option-btn");
    buttons.forEach((btn, idx) => {
      const optText = item.options[idx];
      btn.classList.toggle("selected", item.selectedOption === optText);
    });
  }

  function renderWrittenArea(item) {
    const textarea = document.createElement("textarea");
    textarea.className = "written-textarea";
    textarea.placeholder = "Введите ваш ответ...";
    textarea.value = item.userText;
    textarea.disabled = item.checked;

    textarea.addEventListener("input", (e) => {
      item.userText = e.target.value;
      saveAppState();
    });

    quizAnswerArea.appendChild(textarea);

    if (item.checked) {
      const compare = document.createElement("div");
      compare.className = "compare-grid";

      const userBox = document.createElement("div");
      userBox.className = "compare-box";
      userBox.innerHTML = `<div class="compare-label">Твой ответ</div><div class="compare-value"></div>`;
      userBox.querySelector(".compare-value").textContent = item.userText.trim() || "— (нет ответа)";

      const refBox = document.createElement("div");
      refBox.className = "compare-box";
      refBox.innerHTML = `<div class="compare-label">Правильный ответ</div><div class="compare-value"></div>`;
      refBox.querySelector(".compare-value").textContent = item.q.answer;

      compare.appendChild(userBox);
      compare.appendChild(refBox);
      quizAnswerArea.appendChild(compare);
    }
  }

  function swapOrderItems(item, idxA, idxB) {
    if (item.checked) return;
    if (idxA < 0 || idxB < 0 || idxA >= item.currentOrder.length || idxB >= item.currentOrder.length) return;
    const tmp = item.currentOrder[idxA];
    item.currentOrder[idxA] = item.currentOrder[idxB];
    item.currentOrder[idxB] = tmp;
    item.selectedSwapIndex = null;
    quizAnswerArea.innerHTML = "";
    renderOrderArea(item);
    saveAppState();
  }

  function renderOrderArea(item) {
    if (!item.checked) {
      const hint = document.createElement("p");
      hint.className = "order-hint";
      hint.textContent = "Нажмите на два пункта, чтобы поменять их местами, или используйте кнопки ▲ ▼.";
      quizAnswerArea.appendChild(hint);

      const groupsWrap = document.createElement("div");
      groupsWrap.className = "order-groups";

      // Group slots by criterion while keeping flat slot index
      const groups = [];
      let currentGroup = null;
      item.q.slots.forEach((slot, flatIdx) => {
        if (!currentGroup || currentGroup.criterion !== slot.criterion) {
          currentGroup = { criterion: slot.criterion, entries: [] };
          groups.push(currentGroup);
        }
        currentGroup.entries.push({ slot, flatIdx });
      });

      groups.forEach((group) => {
        const groupEl = document.createElement("div");
        groupEl.className = "order-group";

        const critEl = document.createElement("div");
        critEl.className = "order-criterion";
        critEl.textContent = group.criterion;
        groupEl.appendChild(critEl);

        const slotsEl = document.createElement("div");
        slotsEl.className = "order-slots";

        group.entries.forEach(({ slot, flatIdx }) => {
          const slotEl = document.createElement("div");
          slotEl.className = "order-slot";

          const colLabel = document.createElement("div");
          colLabel.className = "order-col-label";
          colLabel.textContent = slot.column;
          slotEl.appendChild(colLabel);

          const itemCard = document.createElement("div");
          itemCard.className = "order-item";
          if (item.selectedSwapIndex === flatIdx) {
            itemCard.classList.add("selected-swap");
          }

          const textSpan = document.createElement("span");
          textSpan.className = "order-item-text";
          textSpan.textContent = item.currentOrder[flatIdx];

          const controls = document.createElement("div");
          controls.className = "order-item-controls";

          const upBtn = document.createElement("button");
          upBtn.type = "button";
          upBtn.className = "order-move-btn";
          upBtn.textContent = "▲";
          upBtn.setAttribute("aria-label", "Переместить вверх");
          upBtn.disabled = flatIdx === 0;
          upBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            swapOrderItems(item, flatIdx, flatIdx - 1);
          });

          const downBtn = document.createElement("button");
          downBtn.type = "button";
          downBtn.className = "order-move-btn";
          downBtn.textContent = "▼";
          downBtn.setAttribute("aria-label", "Переместить вниз");
          downBtn.disabled = flatIdx === item.currentOrder.length - 1;
          downBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            swapOrderItems(item, flatIdx, flatIdx + 1);
          });

          controls.appendChild(upBtn);
          controls.appendChild(downBtn);

          itemCard.appendChild(textSpan);
          itemCard.appendChild(controls);

          itemCard.addEventListener("click", () => {
            if (item.selectedSwapIndex === null) {
              item.selectedSwapIndex = flatIdx;
              quizAnswerArea.innerHTML = "";
              renderOrderArea(item);
            } else if (item.selectedSwapIndex === flatIdx) {
              item.selectedSwapIndex = null;
              quizAnswerArea.innerHTML = "";
              renderOrderArea(item);
            } else {
              swapOrderItems(item, item.selectedSwapIndex, flatIdx);
            }
          });

          slotEl.appendChild(itemCard);
          slotsEl.appendChild(slotEl);
        });

        groupEl.appendChild(slotsEl);
        groupsWrap.appendChild(groupEl);
      });

      quizAnswerArea.appendChild(groupsWrap);
    } else {
      // Checked: neutral comparison list
      const compareList = document.createElement("div");
      compareList.className = "order-compare-list";

      item.q.slots.forEach((slot, idx) => {
        const row = document.createElement("div");
        row.className = "order-compare-row";

        const title = document.createElement("div");
        title.className = "order-compare-title";
        title.textContent = `${slot.criterion} — ${slot.column}`;

        const cols = document.createElement("div");
        cols.className = "order-compare-cols";

        const userCol = document.createElement("div");
        userCol.className = "compare-box";
        userCol.innerHTML = `<div class="compare-label">Твой ответ</div><div class="compare-value"></div>`;
        userCol.querySelector(".compare-value").textContent = item.currentOrder[idx];

        const refCol = document.createElement("div");
        refCol.className = "compare-box";
        refCol.innerHTML = `<div class="compare-label">Правильный ответ</div><div class="compare-value"></div>`;
        refCol.querySelector(".compare-value").textContent = slot.answer;

        cols.appendChild(userCol);
        cols.appendChild(refCol);
        row.appendChild(title);
        row.appendChild(cols);
        compareList.appendChild(row);
      });

      quizAnswerArea.appendChild(compareList);
    }
  }

  function checkCurrentQuestion() {
    const item = session.pendingQueue[0];
    if (!item || item.checked) return;

    item.checked = true;
    if (item.type === "choice") {
      item.isCorrect = item.selectedOption === item.q.answer;
      if (item.isCorrect) {
        session.score += 1;
      }
    }

    renderCurrentQuestion("");
    saveAppState();
  }

  btnCheck.addEventListener("click", () => {
    checkCurrentQuestion();
  });

  btnNext.addEventListener("click", () => {
    const item = session.pendingQueue[0];
    if (!item) return;

    if (item.checked) {
      session.completedItems.push(session.pendingQueue.shift());
      if (session.pendingQueue.length === 0) {
        renderSummary();
      } else {
        renderCurrentQuestion("");
        saveAppState();
      }
      return;
    }

    if (hasUserAnswer(item)) {
      // Answer given without clicking Check: accept & score silently and advance immediately
      item.checked = true;
      if (item.type === "choice") {
        item.isCorrect = item.selectedOption === item.q.answer;
        if (item.isCorrect) {
          session.score += 1;
        }
      }
      session.completedItems.push(session.pendingQueue.shift());
      if (session.pendingQueue.length === 0) {
        renderSummary();
      } else {
        renderCurrentQuestion("");
        saveAppState();
      }
      return;
    }

    // No answer: skip to end of queue
    const skipped = session.pendingQueue.shift();
    session.pendingQueue.push(skipped);

    if (session.pendingQueue.length === 1) {
      renderCurrentQuestion("Это последний оставшийся вопрос — дайте ответ или нажмите «Проверить».");
    } else {
      renderCurrentQuestion("Предыдущий вопрос пропущен и перенесён в конец очереди.");
    }
    saveAppState();
  });

  function renderSummary() {
    showScreen("summary");

    // Score block (only if there were choice tests)
    if (session.choiceTotal > 0) {
      summaryScoreBlock.hidden = false;
      summaryNoTestsNote.hidden = true;
      const pct = Math.round((session.score / session.choiceTotal) * 100);
      summaryScoreValue.textContent = `${session.score} из ${session.choiceTotal}`;
      summaryScorePercent.textContent = `${pct}%`;
    } else {
      summaryScoreBlock.hidden = true;
      summaryNoTestsNote.hidden = false;
    }

    // Mistakes in choice tests
    const choiceMistakes = session.completedItems.filter(
      (item) => item.type === "choice" && !item.isCorrect
    );

    summaryMistakesList.innerHTML = "";
    if (choiceMistakes.length > 0) {
      summaryMistakesBlock.hidden = false;
      choiceMistakes.forEach((item, idx) => {
        const card = document.createElement("div");
        card.className = "summary-item";

        const qEl = document.createElement("div");
        qEl.className = "summary-item-q";
        qEl.textContent = `${idx + 1}. ${item.q.question}`;

        const ansWrap = document.createElement("div");
        ansWrap.className = "summary-item-ans";

        const userLine = document.createElement("div");
        userLine.className = "ans-wrong";
        userLine.textContent = `Твой ответ: ${item.selectedOption !== null ? item.selectedOption : "Нет ответа"}`;

        const correctLine = document.createElement("div");
        correctLine.className = "ans-correct";
        correctLine.textContent = `Правильный ответ: ${item.q.answer}`;

        ansWrap.appendChild(userLine);
        ansWrap.appendChild(correctLine);
        card.appendChild(qEl);
        card.appendChild(ansWrap);
        summaryMistakesList.appendChild(card);
      });
    } else {
      summaryMistakesBlock.hidden = true;
    }

    // Other questions (written & order) — neutral self-comparison
    const otherItems = session.completedItems.filter(
      (item) => item.type === "written" || item.type === "order"
    );

    summaryOtherList.innerHTML = "";
    if (otherItems.length > 0) {
      summaryOtherBlock.hidden = false;
      otherItems.forEach((item, idx) => {
        const card = document.createElement("div");
        card.className = "summary-item";

        const qEl = document.createElement("div");
        qEl.className = "summary-item-q";
        qEl.textContent =
          item.type === "order"
            ? `${idx + 1}. ${item.q.title || item.q.question}`
            : `${idx + 1}. ${item.q.question}`;
        card.appendChild(qEl);

        if (item.type === "written") {
          const compare = document.createElement("div");
          compare.className = "compare-grid";

          const userBox = document.createElement("div");
          userBox.className = "compare-box";
          userBox.innerHTML = `<div class="compare-label">Твой ответ</div><div class="compare-value"></div>`;
          userBox.querySelector(".compare-value").textContent = item.userText.trim() || "— (нет ответа)";

          const refBox = document.createElement("div");
          refBox.className = "compare-box";
          refBox.innerHTML = `<div class="compare-label">Правильный ответ</div><div class="compare-value"></div>`;
          refBox.querySelector(".compare-value").textContent = item.q.answer;

          compare.appendChild(userBox);
          compare.appendChild(refBox);
          card.appendChild(compare);
        } else {
          const list = document.createElement("div");
          list.className = "order-compare-list";

          item.q.slots.forEach((slot, sIdx) => {
            const row = document.createElement("div");
            row.className = "order-compare-row";

            const title = document.createElement("div");
            title.className = "order-compare-title";
            title.textContent = `${slot.criterion} — ${slot.column}`;

            const cols = document.createElement("div");
            cols.className = "order-compare-cols";

            const userCol = document.createElement("div");
            userCol.className = "compare-box";
            userCol.innerHTML = `<div class="compare-label">Твой ответ</div><div class="compare-value"></div>`;
            userCol.querySelector(".compare-value").textContent = item.currentOrder[sIdx];

            const refCol = document.createElement("div");
            refCol.className = "compare-box";
            refCol.innerHTML = `<div class="compare-label">Правильный ответ</div><div class="compare-value"></div>`;
            refCol.querySelector(".compare-value").textContent = slot.answer;

            cols.appendChild(userCol);
            cols.appendChild(refCol);
            row.appendChild(title);
            row.appendChild(cols);
            list.appendChild(row);
          });

          card.appendChild(list);
        }

        summaryOtherList.appendChild(card);
      });
    } else {
      summaryOtherBlock.hidden = true;
    }
  }

  btnRetry.addEventListener("click", () => {
    startNewSession();
  });

  btnHome.addEventListener("click", () => {
    session = null;
    showScreen("start");
  });

  // Boot & restore saved state on reload
  function boot() {
    applyTheme(safeGetStorage(THEME_KEY, "light"));
    initStartScreen();

    const saved = loadAppState();
    if (!saved) {
      showScreen("start");
      return;
    }

    if (Array.isArray(saved.selectedTypes)) {
      selectedTypes = saved.selectedTypes;
      typeCheckboxes.forEach((cb) => {
        cb.checked = selectedTypes.includes(cb.value);
      });
      btnStartNext.disabled = getSelectedTypes().length === 0;
    }

    if (typeof saved.lastRequestedCount === "number" && !Number.isNaN(saved.lastRequestedCount)) {
      lastRequestedCount = saved.lastRequestedCount;
      questionCountInput.value = String(saved.lastRequestedCount);
    }

    if (
      saved.screen === "quiz" &&
      saved.session &&
      Array.isArray(saved.session.pendingQueue) &&
      saved.session.pendingQueue.length > 0
    ) {
      session = saved.session;
      showScreen("quiz");
      renderCurrentQuestion("");
      return;
    }

    if (
      saved.screen === "summary" &&
      saved.session &&
      Array.isArray(saved.session.completedItems)
    ) {
      session = saved.session;
      renderSummary();
      return;
    }

    if (saved.screen === "count" && selectedTypes.length > 0) {
      updateCountScreenInfo();
      showScreen("count");
      return;
    }

    showScreen("start");
  }

  boot();
})();
