(function () {
  "use strict";

  const RECORDS_KEY = "shiftKoyomiRecords";
  const SETTINGS_KEY = "shiftKoyomiSettings";

  const SHIFT_TYPES = [
    { label: "未設定", shortLabel: "未", className: "type-unset", summary: true },
    { label: "勤務", shortLabel: "勤務", className: "type-work", summary: true },
    { label: "休み", shortLabel: "休み", className: "type-off", summary: true },
    { label: "有休", shortLabel: "有休", className: "type-paid", summary: true },
    { label: "休日出勤", shortLabel: "休出", className: "type-holiday-work", summary: true },
    { label: "夜勤", shortLabel: "夜勤", className: "type-night", summary: true },
    { label: "欠勤", shortLabel: "欠勤", className: "type-absent", summary: true },
    { label: "その他", shortLabel: "他", className: "type-other", summary: true }
  ];

  const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
  const DEFAULT_SETTINGS = {
    startDay: 1,
    endDay: "last",
    endDayType: "last"
  };

  function padNumber(value) {
    return String(value).padStart(2, "0");
  }

  function getDaysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  function clampDay(year, monthIndex, day) {
    return Math.min(Number(day), getDaysInMonth(year, monthIndex));
  }

  function createLocalDate(year, monthIndex, day) {
    return new Date(year, monthIndex, day, 12, 0, 0, 0);
  }

  function addDays(date, days) {
    const next = createLocalDate(date.getFullYear(), date.getMonth(), date.getDate());
    next.setDate(next.getDate() + days);
    return next;
  }

  function addMonths(year, monthIndex, diff) {
    const date = createLocalDate(year, monthIndex + diff, 1);
    return {
      year: date.getFullYear(),
      month: date.getMonth()
    };
  }

  function formatDateKey(date) {
    return [
      date.getFullYear(),
      padNumber(date.getMonth() + 1),
      padNumber(date.getDate())
    ].join("-");
  }

  function formatJapaneseDate(date) {
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function formatJapaneseDateWithWeekday(date) {
    return `${formatJapaneseDate(date)}（${WEEKDAYS[date.getDay()]}）`;
  }

  function parseTimeToMinutes(value) {
    if (!/^\d{2}:\d{2}$/.test(value || "")) {
      return null;
    }

    const [hours, minutes] = value.split(":").map(Number);
    if (hours > 23 || minutes > 59) {
      return null;
    }

    return hours * 60 + minutes;
  }

  function normalizeBreakMinutes(value) {
    if (value === "" || value === null || value === undefined) {
      return 0;
    }

    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes < 0) {
      return 0;
    }

    return Math.min(Math.round(minutes), 1440);
  }

  function formatDuration(minutes) {
    if (!Number.isFinite(minutes) || minutes < 0) {
      return "-";
    }

    const hours = Math.floor(minutes / 60);
    const restMinutes = minutes % 60;
    if (restMinutes === 0) {
      return `${hours}時間`;
    }

    return `${hours}時間${restMinutes}分`;
  }

  function calculateDurations(record) {
    const startMinutes = parseTimeToMinutes(record?.startTime);
    const endMinutes = parseTimeToMinutes(record?.endTime);

    if (startMinutes === null || endMinutes === null) {
      return null;
    }

    let spanMinutes = endMinutes - startMinutes;
    if (spanMinutes < 0) {
      spanMinutes += 24 * 60;
    }

    const breakMinutes = normalizeBreakMinutes(record?.breakMinutes);
    const workMinutes = Math.max(spanMinutes - breakMinutes, 0);
    const overtimeMinutes = Math.max(workMinutes - 8 * 60, 0);

    return {
      spanMinutes,
      workMinutes,
      overtimeMinutes
    };
  }

  function normalizeSettings(value) {
    const settings = Object.assign({}, DEFAULT_SETTINGS, value || {});
    const startDay = Number(settings.startDay);
    const isLast = settings.endDayType === "last" || settings.endDay === "last";
    const endDay = isLast ? "last" : Number(settings.endDay);

    return {
      startDay: Number.isInteger(startDay) && startDay >= 1 && startDay <= 31 ? startDay : 1,
      endDay: !isLast && Number.isInteger(endDay) && endDay >= 1 && endDay <= 31 ? endDay : "last",
      endDayType: isLast ? "last" : "date"
    };
  }

  function getComparableEndDay(year, monthIndex, settings) {
    if (settings.endDayType === "last") {
      return getDaysInMonth(year, monthIndex);
    }

    return Number(settings.endDay);
  }

  function buildPeriod(year, monthIndex, rawSettings) {
    const settings = normalizeSettings(rawSettings);
    const endDay = settings.endDayType === "last"
      ? getDaysInMonth(year, monthIndex)
      : clampDay(year, monthIndex, settings.endDay);
    const endDate = createLocalDate(year, monthIndex, endDay);
    const comparableEndDay = getComparableEndDay(year, monthIndex, settings);
    const startMonthOffset = settings.endDayType === "last" || settings.startDay <= comparableEndDay ? 0 : -1;
    const startBase = addMonths(year, monthIndex, startMonthOffset);
    const startDate = createLocalDate(
      startBase.year,
      startBase.month,
      clampDay(startBase.year, startBase.month, settings.startDay)
    );

    return {
      labelYear: year,
      labelMonth: monthIndex,
      title: `${year}年${monthIndex + 1}月分`,
      startDate,
      endDate,
      rangeText: `${formatJapaneseDate(startDate)}〜${formatJapaneseDate(endDate)}`
    };
  }

  function dateIsInPeriod(date, period) {
    const localDate = createLocalDate(date.getFullYear(), date.getMonth(), date.getDate());
    return localDate >= period.startDate && localDate <= period.endDate;
  }

  function findPeriodForDate(date, rawSettings) {
    for (let diff = -1; diff <= 1; diff += 1) {
      const target = addMonths(date.getFullYear(), date.getMonth(), diff);
      const period = buildPeriod(target.year, target.month, rawSettings);
      if (dateIsInPeriod(date, period)) {
        return target;
      }
    }

    return {
      year: date.getFullYear(),
      month: date.getMonth()
    };
  }

  function getDatesInPeriod(period) {
    const dates = [];
    let cursor = period.startDate;

    while (cursor <= period.endDate) {
      dates.push(cursor);
      cursor = addDays(cursor, 1);
    }

    return dates;
  }

  function getTypeInfo(typeLabel) {
    return SHIFT_TYPES.find((type) => type.label === typeLabel) || SHIFT_TYPES[0];
  }

  const publicApi = {
    buildPeriod,
    calculateDurations,
    formatDuration,
    findPeriodForDate,
    formatDateKey,
    getDatesInPeriod,
    normalizeSettings
  };

  if (typeof window !== "undefined") {
    window.ShiftKoyomi = publicApi;
  }

  if (typeof document === "undefined") {
    if (typeof module !== "undefined") {
      module.exports = publicApi;
    }
    return;
  }

  const elements = {
    prevPeriodButton: document.getElementById("prevPeriodButton"),
    nextPeriodButton: document.getElementById("nextPeriodButton"),
    openSettingsButton: document.getElementById("openSettingsButton"),
    periodTitle: document.getElementById("periodTitle"),
    periodRange: document.getElementById("periodRange"),
    calendarGrid: document.getElementById("calendarGrid"),
    summaryList: document.getElementById("summaryList"),
    dateModal: document.getElementById("dateModal"),
    editDateTitle: document.getElementById("editDateTitle"),
    editDateWeekday: document.getElementById("editDateWeekday"),
    shiftTypeSelect: document.getElementById("shiftTypeSelect"),
    startTimeInput: document.getElementById("startTimeInput"),
    endTimeInput: document.getElementById("endTimeInput"),
    breakMinutesInput: document.getElementById("breakMinutesInput"),
    workDurationOutput: document.getElementById("workDurationOutput"),
    overtimeDurationOutput: document.getElementById("overtimeDurationOutput"),
    shiftMemoInput: document.getElementById("shiftMemoInput"),
    saveRecordButton: document.getElementById("saveRecordButton"),
    clearRecordButton: document.getElementById("clearRecordButton"),
    settingsModal: document.getElementById("settingsModal"),
    startDaySelect: document.getElementById("startDaySelect"),
    endDaySelect: document.getElementById("endDaySelect"),
    settingsPreview: document.getElementById("settingsPreview"),
    saveSettingsButton: document.getElementById("saveSettingsButton"),
    resetDataButton: document.getElementById("resetDataButton")
  };

  let records = loadRecords();
  let settings = loadSettings();
  let selectedDate = null;
  const initialView = findPeriodForDate(new Date(), settings);
  let viewYear = initialView.year;
  let viewMonth = initialView.month;

  function loadRecords() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECORDS_KEY) || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function saveRecords() {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  }

  function loadSettings() {
    try {
      return normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"));
    } catch (error) {
      return normalizeSettings();
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function createOption(value, text) {
    const option = document.createElement("option");
    option.value = String(value);
    option.textContent = text;
    return option;
  }

  function setupSelectOptions() {
    SHIFT_TYPES.forEach((type) => {
      elements.shiftTypeSelect.appendChild(createOption(type.label, type.label));
    });

    for (let day = 1; day <= 31; day += 1) {
      elements.startDaySelect.appendChild(createOption(day, `${day}日`));
      elements.endDaySelect.appendChild(createOption(day, `${day}日`));
    }

    elements.endDaySelect.appendChild(createOption("last", "末日"));
  }

  function syncSettingsForm() {
    elements.startDaySelect.value = String(settings.startDay);
    elements.endDaySelect.value = settings.endDayType === "last" ? "last" : String(settings.endDay);
    updateSettingsPreview();
  }

  function getSettingsFromForm() {
    const endValue = elements.endDaySelect.value;
    return normalizeSettings({
      startDay: Number(elements.startDaySelect.value),
      endDay: endValue === "last" ? "last" : Number(endValue),
      endDayType: endValue === "last" ? "last" : "date"
    });
  }

  function updateSettingsPreview() {
    const previewSettings = getSettingsFromForm();
    const previewPeriod = buildPeriod(viewYear, viewMonth, previewSettings);
    elements.settingsPreview.textContent = `${previewPeriod.title}: ${previewPeriod.rangeText}`;
  }

  function render() {
    const period = buildPeriod(viewYear, viewMonth, settings);
    const periodDates = getDatesInPeriod(period);

    elements.periodTitle.textContent = period.title;
    elements.periodRange.textContent = period.rangeText;
    renderCalendar(periodDates);
    renderSummary(periodDates);
    updateSettingsPreview();
  }

  function renderCalendar(periodDates) {
    elements.calendarGrid.replaceChildren();

    const leadingBlanks = periodDates[0].getDay();
    for (let index = 0; index < leadingBlanks; index += 1) {
      const blank = document.createElement("div");
      blank.className = "calendar-blank";
      blank.setAttribute("aria-hidden", "true");
      elements.calendarGrid.appendChild(blank);
    }

    periodDates.forEach((date) => {
      const key = formatDateKey(date);
      const record = records[key] || {};
      const typeInfo = getTypeInfo(record.type);
      const timeLabelText = record.startTime && record.endTime ? `${record.startTime}-${record.endTime}` : "";
      const shortTimeLabelText = record.startTime ? `${record.startTime}-` : "";
      const button = document.createElement("button");
      button.type = "button";
      button.className = `day-button ${typeInfo.className}`;
      button.dataset.date = key;
      button.setAttribute(
        "aria-label",
        `${formatJapaneseDateWithWeekday(date)} ${typeInfo.label}${timeLabelText ? ` ${timeLabelText}` : ""}${record.memo ? " メモあり" : ""}`
      );

      const dateLabel = document.createElement("span");
      dateLabel.className = "day-date";
      dateLabel.textContent = `${date.getMonth() + 1}/${date.getDate()}`;

      const weekdayLabel = document.createElement("span");
      weekdayLabel.className = "day-weekday";
      weekdayLabel.textContent = WEEKDAYS[date.getDay()];

      const typeLabel = document.createElement("span");
      typeLabel.className = "day-type";
      const typeFull = document.createElement("span");
      typeFull.className = "day-type-full";
      typeFull.textContent = typeInfo.label;
      const typeShort = document.createElement("span");
      typeShort.className = "day-type-short";
      typeShort.textContent = typeInfo.shortLabel || typeInfo.label;
      typeLabel.append(typeFull, typeShort);

      button.append(dateLabel, weekdayLabel, typeLabel);

      if (timeLabelText) {
        const timeLabel = document.createElement("span");
        timeLabel.className = "day-time";
        const timeFull = document.createElement("span");
        timeFull.className = "day-time-full";
        timeFull.textContent = timeLabelText;
        const timeShort = document.createElement("span");
        timeShort.className = "day-time-short";
        timeShort.textContent = shortTimeLabelText;
        timeLabel.append(timeFull, timeShort);
        button.appendChild(timeLabel);
      }

      if (record.memo) {
        const memo = document.createElement("span");
        memo.className = "memo-pill";
        memo.textContent = "メモ";
        button.appendChild(memo);
      }

      button.addEventListener("click", () => openDateModal(date));
      elements.calendarGrid.appendChild(button);
    });
  }

  function renderSummary(periodDates) {
    const counts = new Map(SHIFT_TYPES.map((type) => [type.label, 0]));
    let totalWorkMinutes = 0;
    let totalOvertimeMinutes = 0;

    periodDates.forEach((date) => {
      const key = formatDateKey(date);
      const record = records[key] || {};
      const typeLabel = getTypeInfo(record.type).label;
      const durations = calculateDurations(record);
      counts.set(typeLabel, (counts.get(typeLabel) || 0) + 1);

      if (durations) {
        totalWorkMinutes += durations.workMinutes;
        totalOvertimeMinutes += durations.overtimeMinutes;
      }
    });

    elements.summaryList.replaceChildren();

    SHIFT_TYPES.forEach((type) => {
      const item = document.createElement("div");
      item.className = `summary-item ${type.className}`;

      const label = document.createElement("span");
      label.className = "summary-label";
      label.textContent = type.label;

      const count = document.createElement("strong");
      count.className = "summary-count";
      count.textContent = `${counts.get(type.label) || 0}日`;

      item.append(label, count);
      elements.summaryList.appendChild(item);
    });

    [
      { label: "実働時間合計", value: formatDuration(totalWorkMinutes) },
      { label: "残業時間合計", value: formatDuration(totalOvertimeMinutes) }
    ].forEach((total) => {
      const item = document.createElement("div");
      item.className = "summary-time-item";

      const label = document.createElement("span");
      label.className = "summary-time-label";
      label.textContent = total.label;

      const value = document.createElement("strong");
      value.className = "summary-time-value";
      value.textContent = total.value;

      item.append(label, value);
      elements.summaryList.appendChild(item);
    });
  }

  function openDateModal(date) {
    const key = formatDateKey(date);
    const record = records[key] || {};
    selectedDate = date;
    elements.editDateTitle.textContent = formatJapaneseDate(date);
    elements.editDateWeekday.textContent = `${WEEKDAYS[date.getDay()]}曜日`;
    elements.shiftTypeSelect.value = getTypeInfo(record.type).label;
    elements.startTimeInput.value = record.startTime || "";
    elements.endTimeInput.value = record.endTime || "";
    elements.breakMinutesInput.value = record.breakMinutes === undefined || record.breakMinutes === null ? "" : String(record.breakMinutes);
    elements.shiftMemoInput.value = record.memo || "";
    updateTimeOutputs();
    openModal(elements.dateModal, elements.shiftTypeSelect);
  }

  function getTimeInputRecord() {
    return {
      startTime: elements.startTimeInput.value,
      endTime: elements.endTimeInput.value,
      breakMinutes: elements.breakMinutesInput.value
    };
  }

  function updateTimeOutputs() {
    const durations = calculateDurations(getTimeInputRecord());
    elements.workDurationOutput.textContent = durations ? formatDuration(durations.workMinutes) : "-";
    elements.overtimeDurationOutput.textContent = durations ? formatDuration(durations.overtimeMinutes) : "-";
  }

  function saveSelectedRecord() {
    if (!selectedDate) {
      return;
    }

    const key = formatDateKey(selectedDate);
    const type = getTypeInfo(elements.shiftTypeSelect.value).label;
    const memo = elements.shiftMemoInput.value.trim();
    const startTime = elements.startTimeInput.value;
    const endTime = elements.endTimeInput.value;
    const rawBreakMinutes = elements.breakMinutesInput.value;
    const hasTimeInput = startTime !== "" || endTime !== "" || rawBreakMinutes !== "";

    if (type === "未設定" && memo === "" && !hasTimeInput) {
      delete records[key];
    } else {
      const record = { type, memo };
      if (startTime) {
        record.startTime = startTime;
      }
      if (endTime) {
        record.endTime = endTime;
      }
      if (rawBreakMinutes !== "") {
        record.breakMinutes = normalizeBreakMinutes(rawBreakMinutes);
      }
      records[key] = record;
    }

    saveRecords();
    closeModal(elements.dateModal);
    render();
  }

  function clearSelectedRecord() {
    if (!selectedDate) {
      return;
    }

    delete records[formatDateKey(selectedDate)];
    saveRecords();
    closeModal(elements.dateModal);
    render();
  }

  function openSettingsModal() {
    syncSettingsForm();
    openModal(elements.settingsModal, elements.startDaySelect);
  }

  function saveSettingsFromForm() {
    settings = getSettingsFromForm();
    saveSettings();
    closeModal(elements.settingsModal);
    render();
  }

  function resetAllData() {
    const ok = window.confirm("勤務記録と設定をすべてリセットします。よろしいですか？");
    if (!ok) {
      return;
    }

    localStorage.removeItem(RECORDS_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    records = {};
    settings = normalizeSettings();
    syncSettingsForm();
    closeModal(elements.settingsModal);
    render();
  }

  function movePeriod(diff) {
    const next = addMonths(viewYear, viewMonth, diff);
    viewYear = next.year;
    viewMonth = next.month;
    render();
  }

  function openModal(modal, focusTarget) {
    modal.hidden = false;
    document.body.classList.add("is-modal-open");
    window.setTimeout(() => focusTarget?.focus(), 0);
  }

  function closeModal(modal) {
    modal.hidden = true;
    document.body.classList.remove("is-modal-open");
  }

  function closeByName(name) {
    if (name === "date") {
      closeModal(elements.dateModal);
      return;
    }

    if (name === "settings") {
      closeModal(elements.settingsModal);
    }
  }

  function bindEvents() {
    elements.prevPeriodButton.addEventListener("click", () => movePeriod(-1));
    elements.nextPeriodButton.addEventListener("click", () => movePeriod(1));
    elements.openSettingsButton.addEventListener("click", openSettingsModal);
    elements.saveRecordButton.addEventListener("click", saveSelectedRecord);
    elements.clearRecordButton.addEventListener("click", clearSelectedRecord);
    elements.saveSettingsButton.addEventListener("click", saveSettingsFromForm);
    elements.resetDataButton.addEventListener("click", resetAllData);
    elements.startDaySelect.addEventListener("change", updateSettingsPreview);
    elements.endDaySelect.addEventListener("change", updateSettingsPreview);
    elements.startTimeInput.addEventListener("input", updateTimeOutputs);
    elements.endTimeInput.addEventListener("input", updateTimeOutputs);
    elements.breakMinutesInput.addEventListener("input", updateTimeOutputs);

    document.querySelectorAll("[data-close-modal]").forEach((button) => {
      button.addEventListener("click", () => closeByName(button.dataset.closeModal));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") {
        return;
      }

      closeModal(elements.dateModal);
      closeModal(elements.settingsModal);
    });
  }

  setupSelectOptions();
  bindEvents();
  syncSettingsForm();
  render();
})();
