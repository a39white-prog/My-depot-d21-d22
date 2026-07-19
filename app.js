(() => {
  "use strict";

  const STORAGE_KEY = "myDepotD2122.v1";
  const departmentInfo = {
    d21: { code: "D21", name: "Lumber" },
    d22: { code: "D22", name: "Building Materials" }
  };

  const defaultState = {
    departments: { d21: [], d22: [] },
    settings: { varianceMode: "percent", salesRange: "13", varianceRange: "13" }
  };

  let state = loadState();
  let activeDepartment = null;
  let deferredInstallPrompt = null;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);
  const refs = {
    homeView: $("homeView"),
    departmentView: $("departmentView"),
    backButton: $("backButton"),
    pageTitle: $("pageTitle"),
    installButton: $("installButton"),
    departmentCode: $("departmentCode"),
    departmentName: $("departmentName"),
    addDataButton: $("addDataButton"),
    latestSales: $("latestSales"),
    latestWeek: $("latestWeek"),
    latestVariance: $("latestVariance"),
    latestVarianceDollars: $("latestVarianceDollars"),
    threeWeekSales: $("threeWeekSales"),
    totalSales: $("totalSales"),
    weeksRecorded: $("weeksRecorded"),
    salesRange: $("salesRange"),
    varianceRange: $("varianceRange"),
    varianceMode: $("varianceMode"),
    salesEmpty: $("salesEmpty"),
    salesChartWrap: $("salesChartWrap"),
    salesChart: $("salesChart"),
    varianceEmpty: $("varianceEmpty"),
    varianceChartWrap: $("varianceChartWrap"),
    varianceChart: $("varianceChart"),
    historyEmpty: $("historyEmpty"),
    historyTableWrap: $("historyTableWrap"),
    historyBody: $("historyBody"),
    dataDialog: $("dataDialog"),
    dataForm: $("dataForm"),
    dialogDepartment: $("dialogDepartment"),
    dialogTitle: $("dialogTitle"),
    recordId: $("recordId"),
    weekInput: $("weekInput"),
    salesInput: $("salesInput"),
    planInput: $("planInput"),
    noteInput: $("noteInput"),
    formPreview: $("formPreview"),
    toast: $("toast"),
    d21HomeSummary: $("d21HomeSummary"),
    d22HomeSummary: $("d22HomeSummary")
  };

  init();

  function init() {
    document.querySelectorAll("[data-department]").forEach((button) => {
      button.addEventListener("click", () => openDepartment(button.dataset.department));
    });

    refs.backButton.addEventListener("click", showHome);
    refs.addDataButton.addEventListener("click", () => openDataDialog());
    $("closeDialogButton").addEventListener("click", closeDataDialog);
    $("cancelDialogButton").addEventListener("click", closeDataDialog);
    refs.dataForm.addEventListener("submit", saveRecord);
    refs.salesInput.addEventListener("input", updateFormPreview);
    refs.planInput.addEventListener("input", updateFormPreview);

    refs.salesRange.value = state.settings.salesRange || "13";
    refs.varianceRange.value = state.settings.varianceRange || "13";
    refs.varianceMode.value = state.settings.varianceMode || "percent";

    refs.salesRange.addEventListener("change", () => {
      state.settings.salesRange = refs.salesRange.value;
      saveState();
      renderCharts();
    });
    refs.varianceRange.addEventListener("change", () => {
      state.settings.varianceRange = refs.varianceRange.value;
      saveState();
      renderCharts();
    });
    refs.varianceMode.addEventListener("change", () => {
      state.settings.varianceMode = refs.varianceMode.value;
      saveState();
      renderDepartment();
    });

    $("exportButton").addEventListener("click", exportData);
    $("exportButtonHome").addEventListener("click", exportData);
    $("importInput").addEventListener("change", importData);
    $("importInputHome").addEventListener("change", importData);
    refs.installButton.addEventListener("click", installApp);

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      refs.installButton.textContent = "Install";
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      refs.installButton.classList.add("hidden");
      showToast("App installed.");
    });

    if (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone) {
      refs.installButton.classList.add("hidden");
    }

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => {
          console.warn("Service worker registration failed:", error);
        });
      });
    }

    renderHome();
  }

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved || typeof saved !== "object") return structuredClone(defaultState);
      return normalizeState(saved);
    } catch {
      return structuredClone(defaultState);
    }
  }

  function normalizeState(value) {
    const normalized = structuredClone(defaultState);
    for (const key of ["d21", "d22"]) {
      if (Array.isArray(value?.departments?.[key])) {
        normalized.departments[key] = value.departments[key]
          .map(normalizeRecord)
          .filter(Boolean);
      }
    }
    normalized.settings = { ...normalized.settings, ...(value.settings || {}) };
    return normalized;
  }

  function normalizeRecord(record) {
    const sales = Number(record.sales);
    const plan = Number(record.plan);
    if (!record.week || !Number.isFinite(sales) || !Number.isFinite(plan) || plan <= 0 || sales < 0) return null;
    return {
      id: String(record.id || makeId()),
      week: String(record.week).slice(0, 10),
      sales,
      plan,
      note: String(record.note || "").slice(0, 240)
    };
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function recordsFor(department = activeDepartment) {
    return [...state.departments[department]].sort((a, b) => a.week.localeCompare(b.week));
  }

  function showHome() {
    activeDepartment = null;
    refs.departmentView.classList.add("hidden");
    refs.homeView.classList.remove("hidden");
    refs.backButton.classList.add("hidden");
    refs.pageTitle.textContent = "My Depot D21/22";
    document.title = "My Depot D21/22";
    renderHome();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDepartment(department) {
    if (!departmentInfo[department]) return;
    activeDepartment = department;
    refs.homeView.classList.add("hidden");
    refs.departmentView.classList.remove("hidden");
    refs.backButton.classList.remove("hidden");
    const info = departmentInfo[department];
    refs.pageTitle.textContent = `${info.code} ${info.name}`;
    document.title = `${info.code} ${info.name} | My Depot D21/22`;
    renderDepartment();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderHome() {
    for (const key of ["d21", "d22"]) {
      const records = recordsFor(key);
      const target = key === "d21" ? refs.d21HomeSummary : refs.d22HomeSummary;
      if (!records.length) {
        target.textContent = "No weeks entered";
        continue;
      }
      const latest = records.at(-1);
      const variance = percentVariance(latest);
      target.textContent = `${records.length} week${records.length === 1 ? "" : "s"} • Latest ${formatCurrency(latest.sales)} • ${formatPercent(variance)} to plan`;
    }
  }

  function renderDepartment() {
    if (!activeDepartment) return;
    const info = departmentInfo[activeDepartment];
    refs.departmentCode.textContent = info.code;
    refs.departmentName.textContent = info.name;
    refs.dialogDepartment.textContent = `${info.code} ${info.name}`;
    refs.varianceMode.value = state.settings.varianceMode;
    renderSummary();
    renderCharts();
    renderHistory();
  }

  function renderSummary() {
    const records = recordsFor();
    if (!records.length) {
      refs.latestSales.textContent = "—";
      refs.latestWeek.textContent = "No data";
      refs.latestVariance.textContent = "—";
      refs.latestVariance.className = "";
      refs.latestVarianceDollars.textContent = "No data";
      refs.threeWeekSales.textContent = "—";
      refs.totalSales.textContent = "—";
      refs.weeksRecorded.textContent = "0 weeks";
      return;
    }

    const latest = records.at(-1);
    const variancePct = percentVariance(latest);
    const varianceDollars = latest.sales - latest.plan;
    const moving = movingAverage(records.map((record) => record.sales), 3);
    const latestAverage = moving.at(-1);
    const total = records.reduce((sum, record) => sum + record.sales, 0);

    refs.latestSales.textContent = formatCurrency(latest.sales);
    refs.latestWeek.textContent = `Week ending ${formatDate(latest.week)}`;
    refs.latestVariance.textContent = formatPercent(variancePct);
    refs.latestVariance.className = variancePct >= 0 ? "positive" : "negative";
    refs.latestVarianceDollars.textContent = `${formatSignedCurrency(varianceDollars)} vs ${formatCurrency(latest.plan)} plan`;
    refs.threeWeekSales.textContent = latestAverage == null ? "—" : formatCurrency(latestAverage);
    refs.totalSales.textContent = formatCurrency(total);
    refs.weeksRecorded.textContent = `${records.length} week${records.length === 1 ? "" : "s"} recorded`;
  }

  function renderCharts() {
    if (!activeDepartment) return;
    const allRecords = recordsFor();
    const salesStart = rangeStartIndex(allRecords.length, refs.salesRange.value);
    const varianceStart = rangeStartIndex(allRecords.length, refs.varianceRange.value);
    const salesRecords = allRecords.slice(salesStart);
    const varianceRecords = allRecords.slice(varianceStart);

    toggleChart(refs.salesEmpty, refs.salesChartWrap, salesRecords.length > 0);
    toggleChart(refs.varianceEmpty, refs.varianceChartWrap, varianceRecords.length > 0);

    if (salesRecords.length) {
      const allSalesValues = allRecords.map((record) => record.sales);
      const allSalesAverages = movingAverage(allSalesValues, 3);
      drawChart(refs.salesChart, salesRecords, {
        type: "sales",
        values: allSalesValues.slice(salesStart),
        averages: allSalesAverages.slice(salesStart),
        valueFormatter: formatCompactCurrency,
        tooltipFormatter: formatCurrency,
        actualColor: "#f56600",
        averageColor: "#1368a8"
      });
    }

    if (varianceRecords.length) {
      const mode = refs.varianceMode.value;
      const allVarianceValues = allRecords.map((record) =>
        mode === "percent" ? percentVariance(record) : record.sales - record.plan
      );
      const allVarianceAverages = movingAverage(allVarianceValues, 3);
      drawChart(refs.varianceChart, varianceRecords, {
        type: "variance",
        values: allVarianceValues.slice(varianceStart),
        averages: allVarianceAverages.slice(varianceStart),
        valueFormatter: mode === "percent" ? formatAxisPercent : formatCompactSignedCurrency,
        tooltipFormatter: mode === "percent" ? formatPercent : formatSignedCurrency,
        actualColor: "#6f42c1",
        averageColor: "#1368a8",
        zeroLine: true
      });
    }
  }

  function toggleChart(emptyElement, chartElement, hasData) {
    emptyElement.classList.toggle("hidden", hasData);
    chartElement.classList.toggle("hidden", !hasData);
  }

  function rangeStartIndex(length, value) {
    if (value === "all") return 0;
    const count = Number(value);
    return Number.isFinite(count) ? Math.max(0, length - count) : 0;
  }

  function drawChart(svg, records, config) {
    const width = 900;
    const height = 370;
    const margin = { top: 24, right: 28, bottom: 58, left: 78 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const valuesToScale = [...config.values, ...config.averages.filter((value) => value != null)];

    let yMin;
    let yMax;

    if (config.zeroLine) {
      const maxAbs = Math.max(1, ...valuesToScale.map((value) => Math.abs(value)));
      const rounded = niceCeiling(maxAbs * 1.15);
      yMin = -rounded;
      yMax = rounded;
    } else {
      yMin = 0;
      yMax = niceCeiling(Math.max(1, ...valuesToScale) * 1.12);
    }

    const x = (index) => records.length === 1
      ? margin.left + plotWidth / 2
      : margin.left + (index / (records.length - 1)) * plotWidth;
    const y = (value) => margin.top + ((yMax - value) / (yMax - yMin)) * plotHeight;

    const parts = [];
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="#ffffff"/>`);

    const tickCount = config.zeroLine ? 6 : 5;
    for (let i = 0; i <= tickCount; i++) {
      const tickValue = yMax - ((yMax - yMin) * i) / tickCount;
      const py = y(tickValue);
      const isZero = Math.abs(tickValue) < (yMax - yMin) / 10000;
      parts.push(`<line x1="${margin.left}" y1="${py}" x2="${width - margin.right}" y2="${py}" stroke="${isZero && config.zeroLine ? "#66717d" : "#e5e9ec"}" stroke-width="${isZero && config.zeroLine ? 2 : 1}" ${isZero && config.zeroLine ? 'stroke-dasharray="8 6"' : ""}/>`);
      parts.push(`<text x="${margin.left - 12}" y="${py + 4}" text-anchor="end" fill="#66717d" font-size="12">${escapeHtml(config.valueFormatter(tickValue))}</text>`);
    }

    const labelEvery = Math.max(1, Math.ceil(records.length / 7));
    records.forEach((record, index) => {
      if (index % labelEvery !== 0 && index !== records.length - 1) return;
      const px = x(index);
      parts.push(`<line x1="${px}" y1="${height - margin.bottom}" x2="${px}" y2="${height - margin.bottom + 5}" stroke="#aab3ba"/>`);
      parts.push(`<text x="${px}" y="${height - margin.bottom + 21}" text-anchor="middle" fill="#66717d" font-size="11">${escapeHtml(shortDate(record.week))}</text>`);
    });

    parts.push(`<line x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${height - margin.bottom}" stroke="#aab3ba"/>`);
    parts.push(`<line x1="${margin.left}" y1="${height - margin.bottom}" x2="${width - margin.right}" y2="${height - margin.bottom}" stroke="#aab3ba"/>`);

    const actualPath = linePath(config.values, x, y);
    if (actualPath) {
      parts.push(`<path d="${actualPath}" fill="none" stroke="${config.actualColor}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`);
    }

    const averagePath = segmentedLinePath(config.averages, x, y);
    if (averagePath) {
      parts.push(`<path d="${averagePath}" fill="none" stroke="${config.averageColor}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`);
    }

    config.values.forEach((value, index) => {
      const record = records[index];
      const px = x(index);
      const py = y(value);
      const extra = config.type === "sales"
        ? `Plan ${formatCurrency(record.plan)}; ${formatPercent(percentVariance(record))} to plan`
        : `Sales ${formatCurrency(record.sales)}; Plan ${formatCurrency(record.plan)}`;
      parts.push(
        `<circle cx="${px}" cy="${py}" r="5.5" fill="#fff" stroke="${config.actualColor}" stroke-width="3">` +
        `<title>${escapeHtml(formatDate(record.week))}: ${escapeHtml(config.tooltipFormatter(value))}. ${escapeHtml(extra)}${record.note ? `. Note: ${escapeHtml(record.note)}` : ""}</title>` +
        `</circle>`
      );
    });

    config.averages.forEach((value, index) => {
      if (value == null) return;
      parts.push(`<circle cx="${x(index)}" cy="${y(value)}" r="3.5" fill="${config.averageColor}"><title>${escapeHtml(formatDate(records[index].week))} 3-week average: ${escapeHtml(config.tooltipFormatter(value))}</title></circle>`);
    });

    svg.innerHTML = parts.join("");
  }

  function linePath(values, x, y) {
    return values.map((value, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(2)} ${y(value).toFixed(2)}`).join(" ");
  }

  function segmentedLinePath(values, x, y) {
    let path = "";
    let drawing = false;
    values.forEach((value, index) => {
      if (value == null) {
        drawing = false;
        return;
      }
      path += `${drawing ? " L" : " M"} ${x(index).toFixed(2)} ${y(value).toFixed(2)}`;
      drawing = true;
    });
    return path.trim();
  }

  function movingAverage(values, windowSize) {
    return values.map((_, index) => {
      if (index < windowSize - 1) return null;
      const group = values.slice(index - windowSize + 1, index + 1);
      return group.reduce((sum, value) => sum + value, 0) / windowSize;
    });
  }

  function renderHistory() {
    const records = recordsFor().reverse();
    const hasData = records.length > 0;
    refs.historyEmpty.classList.toggle("hidden", hasData);
    refs.historyTableWrap.classList.toggle("hidden", !hasData);
    refs.historyBody.innerHTML = "";

    records.forEach((record) => {
      const variance = percentVariance(record);
      const row = document.createElement("tr");
      row.innerHTML = `
        <td><strong>${escapeHtml(formatDate(record.week))}</strong>${record.note ? `<br><small title="${escapeHtml(record.note)}">${escapeHtml(truncate(record.note, 48))}</small>` : ""}</td>
        <td>${escapeHtml(formatCurrency(record.sales))}</td>
        <td>${escapeHtml(formatCurrency(record.plan))}</td>
        <td class="${variance >= 0 ? "positive" : "negative"}"><strong>${escapeHtml(formatPercent(variance))}</strong><br><small>${escapeHtml(formatSignedCurrency(record.sales - record.plan))}</small></td>
        <td>
          <button class="table-action" type="button" data-edit="${escapeHtml(record.id)}">Edit</button>
          <button class="table-action delete" type="button" data-delete="${escapeHtml(record.id)}">Delete</button>
        </td>
      `;
      refs.historyBody.appendChild(row);
    });

    refs.historyBody.querySelectorAll("[data-edit]").forEach((button) => {
      button.addEventListener("click", () => {
        const record = state.departments[activeDepartment].find((item) => item.id === button.dataset.edit);
        if (record) openDataDialog(record);
      });
    });

    refs.historyBody.querySelectorAll("[data-delete]").forEach((button) => {
      button.addEventListener("click", () => deleteRecord(button.dataset.delete));
    });
  }

  function openDataDialog(record = null) {
    const info = departmentInfo[activeDepartment];
    refs.dialogDepartment.textContent = `${info.code} ${info.name}`;
    refs.dialogTitle.textContent = record ? "Edit Weekly Data" : "Enter Weekly Data";
    refs.recordId.value = record?.id || "";
    refs.weekInput.value = record?.week || todayDate();
    refs.salesInput.value = record?.sales ?? "";
    refs.planInput.value = record?.plan ?? "";
    refs.noteInput.value = record?.note || "";
    updateFormPreview();
    refs.dataDialog.showModal();
    setTimeout(() => refs.weekInput.focus(), 30);
  }

  function closeDataDialog() {
    refs.dataDialog.close();
    refs.dataForm.reset();
    refs.recordId.value = "";
  }

  function saveRecord(event) {
    event.preventDefault();
    if (!activeDepartment) return;

    const id = refs.recordId.value || makeId();
    const week = refs.weekInput.value;
    const sales = Number(refs.salesInput.value);
    const plan = Number(refs.planInput.value);
    const note = refs.noteInput.value.trim();

    if (!week || !Number.isFinite(sales) || sales < 0 || !Number.isFinite(plan) || plan <= 0) {
      showToast("Enter a valid date, sales amount, and plan.");
      return;
    }

    const records = state.departments[activeDepartment];
    const duplicate = records.find((record) => record.week === week && record.id !== id);
    if (duplicate) {
      const replace = window.confirm(`A record already exists for ${formatDate(week)}. Replace it with this entry?`);
      if (!replace) return;
      records.splice(records.indexOf(duplicate), 1);
    }

    const existingIndex = records.findIndex((record) => record.id === id);
    const updatedRecord = { id, week, sales, plan, note };
    if (existingIndex >= 0) {
      records[existingIndex] = updatedRecord;
    } else {
      records.push(updatedRecord);
    }

    saveState();
    closeDataDialog();
    renderDepartment();
    renderHome();
    showToast(existingIndex >= 0 ? "Week updated." : "Week saved.");
  }

  function deleteRecord(id) {
    const records = state.departments[activeDepartment];
    const record = records.find((item) => item.id === id);
    if (!record) return;
    if (!window.confirm(`Delete the record for ${formatDate(record.week)}?`)) return;
    state.departments[activeDepartment] = records.filter((item) => item.id !== id);
    saveState();
    renderDepartment();
    renderHome();
    showToast("Week deleted.");
  }

  function updateFormPreview() {
    const sales = Number(refs.salesInput.value);
    const plan = Number(refs.planInput.value);
    if (!Number.isFinite(sales) || !Number.isFinite(plan) || plan <= 0) {
      refs.formPreview.textContent = "Enter sales and plan to see the variance.";
      refs.formPreview.className = "form-preview";
      return;
    }
    const dollars = sales - plan;
    const percent = (dollars / plan) * 100;
    refs.formPreview.textContent = `${formatPercent(percent)} to plan (${formatSignedCurrency(dollars)})`;
    refs.formPreview.className = `form-preview ${percent >= 0 ? "positive" : "negative"}`;
  }

  function exportData() {
    const payload = {
      app: "My Depot D21/22",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `my-depot-d21-22-backup-${todayDate()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("Backup downloaded.");
  }

  async function importData(event) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    try {
      const parsed = JSON.parse(await file.text());
      const incoming = parsed.data || parsed;
      const normalized = normalizeState(incoming);
      const d21Count = normalized.departments.d21.length;
      const d22Count = normalized.departments.d22.length;
      const proceed = window.confirm(`Restore this backup? It contains ${d21Count} D21 weeks and ${d22Count} D22 weeks. Your current records will be replaced.`);
      if (!proceed) return;
      state = normalized;
      saveState();
      refs.salesRange.value = state.settings.salesRange;
      refs.varianceRange.value = state.settings.varianceRange;
      refs.varianceMode.value = state.settings.varianceMode;
      if (activeDepartment) renderDepartment();
      renderHome();
      showToast("Backup restored.");
    } catch (error) {
      console.error(error);
      showToast("That file is not a valid My Depot backup.");
    }
  }

  async function installApp() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      return;
    }
    window.alert("To install on Android: open this site in Chrome, tap the three-dot menu, then choose “Install app” or “Add to Home screen.”");
  }

  function percentVariance(record) {
    return ((record.sales - record.plan) / record.plan) * 100;
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0
    }).format(value);
  }

  function formatSignedCurrency(value) {
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    return `${sign}${formatCurrency(Math.abs(value))}`;
  }

  function formatCompactCurrency(value) {
    const absolute = Math.abs(value);
    if (absolute >= 1_000_000) return `$${trimZeros(value / 1_000_000)}M`;
    if (absolute >= 1_000) return `$${trimZeros(value / 1_000)}K`;
    return formatCurrency(value);
  }

  function formatCompactSignedCurrency(value) {
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    return `${sign}${formatCompactCurrency(Math.abs(value))}`;
  }

  function formatPercent(value) {
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    return `${sign}${Math.abs(value).toFixed(1)}%`;
  }

  function formatAxisPercent(value) {
    if (Math.abs(value) < 0.0001) return "0%";
    return `${value > 0 ? "+" : "−"}${trimZeros(Math.abs(value))}%`;
  }

  function trimZeros(value) {
    return Number(value.toFixed(1)).toString();
  }

  function niceCeiling(value) {
    if (value <= 0) return 1;
    const exponent = Math.floor(Math.log10(value));
    const fraction = value / Math.pow(10, exponent);
    const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
    return niceFraction * Math.pow(10, exponent);
  }

  function formatDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" })
      .format(new Date(year, month - 1, day));
  }

  function shortDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
      .format(new Date(year, month - 1, day));
  }

  function todayDate() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function makeId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function truncate(text, max) {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    refs.toast.textContent = message;
    refs.toast.classList.add("show");
    toastTimer = setTimeout(() => refs.toast.classList.remove("show"), 2300);
  }
})();
