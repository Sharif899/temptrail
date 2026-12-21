(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const sampleSelect = $("sample");
  let current = null;
  let currentMarkdown = "";

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  TempTrailSamples.forEach((sample, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = sample.title;
    sampleSelect.appendChild(option);
  });
  const own = document.createElement("option");
  own.value = "own";
  own.textContent = "My own logger file";
  sampleSelect.appendChild(own);

  function loadSample(index) {
    const sample = TempTrailSamples[index];
    if (!sample) return;
    $("csv").value = sample.text;
    $("profile").value = sample.profile;
    $("budget").value = sample.budgetHours;
    syncProfile();
    analyse();
  }

  function syncProfile() {
    const profile = TempTrail.PROFILES[$("profile").value];
    if (!profile) return;
    $("low").value = profile.low;
    $("high").value = profile.high;
  }

  function metric(label, value) {
    return '<div class="metric"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + "</strong></div>";
  }

  function chart(result) {
    const readings = result.readings;
    const width = 760, height = 280, pad = 42;
    const minTime = result.start, maxTime = result.end;
    const temps = readings.map((item) => item.temp);
    let minTemp = Math.min(result.profile.low, Math.min.apply(null, temps));
    let maxTemp = Math.max(result.profile.high, Math.max.apply(null, temps));
    const span = Math.max(2, maxTemp - minTemp);
    minTemp -= span * 0.12;
    maxTemp += span * 0.12;
    const x = (time) => pad + (time - minTime) / Math.max(1, maxTime - minTime) * (width - pad * 2);
    const y = (temp) => height - pad - (temp - minTemp) / (maxTemp - minTemp) * (height - pad * 2);
    const stride = Math.max(1, Math.ceil(readings.length / 900));
    const chartReadings = readings.filter((item, index) => index % stride === 0 || index === readings.length - 1);
    const points = chartReadings.map((item) => x(item.time).toFixed(1) + "," + y(item.temp).toFixed(1)).join(" ");
    const dots = chartReadings
      .filter((item) => item.temp < result.profile.low || item.temp > result.profile.high)
      .map((item) => '<circle cx="' + x(item.time).toFixed(1) + '" cy="' + y(item.temp).toFixed(1) + '" r="5" fill="#f45d48"><title>' +
        escapeHtml(TempTrail.formatTime(item.time) + " " + TempTrail.formatTemp(item.temp)) + "</title></circle>")
      .join("");
    return '<svg viewBox="0 0 ' + width + " " + height + '" aria-hidden="true">' +
      '<rect x="' + pad + '" y="' + y(result.profile.high) + '" width="' + (width - pad * 2) + '" height="' +
      Math.max(2, y(result.profile.low) - y(result.profile.high)) + '" fill="#ccfbf1" opacity="0.85"></rect>' +
      '<line x1="' + pad + '" y1="' + y(result.profile.high) + '" x2="' + (width - pad) + '" y2="' + y(result.profile.high) + '" stroke="#008f8c" stroke-dasharray="6 5"></line>' +
      '<line x1="' + pad + '" y1="' + y(result.profile.low) + '" x2="' + (width - pad) + '" y2="' + y(result.profile.low) + '" stroke="#008f8c" stroke-dasharray="6 5"></line>' +
      '<polyline points="' + points + '" fill="none" stroke="#155eef" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"></polyline>' +
      dots +
      '<text x="' + pad + '" y="24" fill="#52657d" font-size="14">High limit ' + escapeHtml(TempTrail.formatTemp(result.profile.high)) + "</text>" +
      '<text x="' + pad + '" y="' + (height - 12) + '" fill="#52657d" font-size="14">Low limit ' + escapeHtml(TempTrail.formatTemp(result.profile.low)) + "</text>" +
      '<text x="' + (width - pad) + '" y="24" text-anchor="end" fill="#f45d48" font-size="14">Peak ' + escapeHtml(TempTrail.formatTemp(result.maxTemp)) + "</text>" +
      "</svg>";
  }

  async function fingerprint(text) {
    if (!window.crypto || !crypto.subtle) return "";
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function analyse() {
    try {
      const result = TempTrail.analyse($("csv").value, {
        profile: $("profile").value,
        low: Number($("low").value),
        high: Number($("high").value),
        budgetHours: Number($("budget").value)
      });
      current = result;
      if (!result.ok) {
        $("verdict").textContent = "More evidence needed";
        $("verdict").className = "review";
        $("action").textContent = result.reason;
        $("metrics").innerHTML = metric("Valid readings", result.readings.length) + metric("Invalid rows", result.invalidRows);
        $("chart").innerHTML = "";
        $("details").innerHTML = "";
        $("fingerprint").textContent = "";
        currentMarkdown = "";
        return;
      }
      $("verdict").textContent = result.verdict;
      $("verdict").className = result.verdict.startsWith("Quarantine") ? "quarantine" :
        result.verdict.startsWith("Review") ? "review" : "within";
      $("action").textContent = result.action;
      $("metrics").innerHTML = [
        metric("Time in range", result.inRangePercent + " percent"),
        metric("Out of range", result.outMinutes + " minutes"),
        metric("Excursion load", result.degreeMinutes + " degree minutes"),
        metric("Coverage", result.coveragePercent + " percent"),
        metric("Unknown gaps", result.unknownMinutes + " minutes"),
        metric("Readings", result.readings.length),
        metric("Lowest", TempTrail.formatTemp(result.minTemp)),
        metric("Highest", TempTrail.formatTemp(result.maxTemp)),
        metric("Mean kinetic", TempTrail.formatTemp(result.meanKineticTemp)),
        metric("Freeze risk readings", result.freezeReadings),
        metric("Budget used", result.budgetUsedPercent == null ? "not set" : result.budgetUsedPercent + " percent"),
        metric("Mean humidity", result.meanHumidity == null ? "not supplied" : result.meanHumidity + " percent"),
        metric("Invalid rows skipped", result.invalidRows)
      ].join("");
      $("chart").innerHTML = chart(result);
      const details = [];
      result.excursions.forEach((item) => {
        details.push('<div class="detail warn"><p><strong>Excursion ' + escapeHtml(item.direction) + " range.</strong> " +
          escapeHtml(TempTrail.formatTime(item.start)) + " to " + escapeHtml(TempTrail.formatTime(item.end)) +
          ". Peak " + escapeHtml(TempTrail.formatTemp(item.peakTemp)) + ". Peak distance " +
          escapeHtml(item.peakDeviation) + " degrees.</p></div>");
      });
      result.gaps.forEach((gap) => {
        details.push('<div class="detail gap"><p><strong>Recording gap.</strong> ' +
          escapeHtml(TempTrail.formatTime(gap.start)) + " to " + escapeHtml(TempTrail.formatTime(gap.end)) +
          ". Unknown time " + escapeHtml(gap.minutes) + " minutes.</p></div>");
      });
      if (!details.length) details.push('<div class="detail"><p>No excursions or long gaps found in the supplied readings.</p></div>');
      $("details").innerHTML = details.join("");
      currentMarkdown = TempTrail.reportMarkdown(result, $("title").value.trim());
      const hash = await fingerprint(currentMarkdown);
      $("fingerprint").textContent = hash ? "Report SHA 256 fingerprint: " + hash : "";
    } catch (error) {
      $("verdict").textContent = "Check the inputs";
      $("verdict").className = "review";
      $("action").textContent = error.message;
    }
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  sampleSelect.addEventListener("change", () => {
    if (sampleSelect.value !== "own") loadSample(Number(sampleSelect.value));
  });
  $("profile").addEventListener("change", syncProfile);
  $("analyse").addEventListener("click", analyse);
  $("downloadMd").addEventListener("click", async () => {
    await analyse();
    if (currentMarkdown) download("temptrail-report.md", currentMarkdown, "text/markdown");
  });
  $("downloadJson").addEventListener("click", async () => {
    await analyse();
    if (current && current.ok) {
      download("temptrail-report.json", JSON.stringify(TempTrail.reportObject(current, $("title").value.trim()), null, 2), "application/json");
    }
  });
  $("file").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > 5000000) {
      $("verdict").textContent = "File too large";
      $("action").textContent = "Choose a CSV file under 5 MB for this browser workbench.";
      return;
    }
    $("csv").value = await file.text();
    sampleSelect.value = "own";
    $("title").value = file.name.replace(/\.[^.]+$/, "");
    analyse();
  });

  loadSample(0);
})();
