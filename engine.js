(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TempTrail = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PROFILES = {
    vaccine: { name: "Vaccine fridge", low: 2, high: 8, freezeBelow: 0 },
    frozen: { name: "Frozen shipment", low: -25, high: -15, freezeBelow: null },
    chilled: { name: "Chilled food", low: 0, high: 5, freezeBelow: 0 },
    medicine: { name: "Room temperature medicine", low: 15, high: 25, freezeBelow: null },
    custom: { name: "Custom range", low: 2, high: 8, freezeBelow: null }
  };

  function detectDelimiter(text) {
    const firstLine = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/)[0] || "";
    const counts = { ",": 0, ";": 0, "\t": 0 };
    let quoted = false;
    for (const ch of firstLine) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && Object.prototype.hasOwnProperty.call(counts, ch)) counts[ch]++;
    }
    if (counts[";"] > counts[","] && counts[";"] >= counts["\t"]) return ";";
    if (counts["\t"] > counts[","]) return "\t";
    return ",";
  }

  function parseCsv(text, delimiter) {
    const rows = [];
    let row = [], field = "", quoted = false;
    const splitOn = delimiter || detectDelimiter(text);
    const input = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (quoted) {
        if (ch === '"' && input[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') quoted = false;
        else field += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === splitOn) { row.push(field.trim()); field = ""; }
      else if (ch === "\n") { row.push(field.trim()); field = ""; if (row.some(Boolean)) rows.push(row); row = []; }
      else field += ch;
    }
    row.push(field.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  function normHeader(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function findColumn(headers, names) {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx >= 0) return idx;
    }
    return -1;
  }

  function parseTime(value) {
    const raw = String(value || "").trim();
    if (!raw) return NaN;
    const slash = raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (slash) {
      return Date.UTC(+slash[1], +slash[2] - 1, +slash[3], +slash[4], +slash[5], +(slash[6] || 0));
    }
    const dayFirst = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
    if (dayFirst) {
      let hour = +dayFirst[4];
      const suffix = (dayFirst[7] || "").toLowerCase();
      if (suffix === "pm" && hour < 12) hour += 12;
      if (suffix === "am" && hour === 12) hour = 0;
      return Date.UTC(+dayFirst[3], +dayFirst[2] - 1, +dayFirst[1], hour, +dayFirst[5], +(dayFirst[6] || 0));
    }
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function parseNumber(value, decimalComma) {
    let raw = String(value == null ? "" : value).trim();
    if (decimalComma) raw = raw.replace(/\./g, "").replace(",", ".");
    else raw = raw.replace(/,/g, "");
    const cleaned = raw.replace(/[^\d.+-]/g, "");
    if (!cleaned || cleaned === "+" || cleaned === "-" || cleaned === ".") return NaN;
    const number = Number(cleaned);
    return Number.isFinite(number) ? number : NaN;
  }

  function readReadings(text) {
    const delimiter = detectDelimiter(text);
    const decimalComma = delimiter === ";";
    const rows = parseCsv(text, delimiter);
    if (!rows.length) return { readings: [], invalidRows: 0, duplicateRows: 0, unit: "C", headers: [] };
    const headers = rows[0].map(normHeader);
    const timeCol = findColumn(headers, ["timestamp", "datetime", "dateandtime", "time", "date", "readingtime", "loggedat"]);
    const tempFCol = findColumn(headers, ["temperaturef", "tempf", "fahrenheit", "temperaturefahrenheit"]);
    const tempCol = tempFCol >= 0 ? tempFCol : findColumn(headers, ["temperaturec", "tempc", "celsius", "temperaturecelsius", "temperature", "temp", "value"]);
    const humidityCol = findColumn(headers, ["humidity", "humiditypercent", "relativehumidity", "rh"]);
    const deviceCol = findColumn(headers, ["device", "deviceid", "logger", "loggerid", "sensor", "sensorid"]);
    const placeCol = findColumn(headers, ["location", "place", "site", "facility", "route"]);
    const hasHeader = timeCol >= 0 && tempCol >= 0;
    const start = hasHeader ? 1 : 0;
    const tCol = hasHeader ? timeCol : 0;
    const vCol = hasHeader ? tempCol : 1;
    const unit = tempFCol >= 0 ? "F" : "C";
    const seen = new Set();
    const readings = [];
    let invalidRows = 0, duplicateRows = 0;
    for (let i = start; i < rows.length; i++) {
      const row = rows[i];
      const time = parseTime(row[tCol]);
      let temp = parseNumber(row[vCol], decimalComma);
      if (!Number.isFinite(time) || !Number.isFinite(temp)) { invalidRows++; continue; }
      if (unit === "F") temp = (temp - 32) * 5 / 9;
      if (temp < -100 || temp > 80) { invalidRows++; continue; }
      const key = time + "|" + temp.toFixed(4);
      if (seen.has(key)) { duplicateRows++; continue; }
      seen.add(key);
      readings.push({
        time,
        temp: round(temp, 3),
        humidity: humidityCol >= 0 ? parseNumber(row[humidityCol], decimalComma) : null,
        device: deviceCol >= 0 ? String(row[deviceCol] || "") : "",
        place: placeCol >= 0 ? String(row[placeCol] || "") : ""
      });
    }
    readings.sort((a, b) => a.time - b.time);
    return { readings, invalidRows, duplicateRows, unit, headers: rows[0] };
  }

  function round(value, places) {
    const factor = Math.pow(10, places == null ? 2 : places);
    return Math.round(value * factor) / factor;
  }

  function median(values) {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function deviation(temp, low, high) {
    if (temp < low) return low - temp;
    if (temp > high) return temp - high;
    return 0;
  }

  function meanKineticTemperature(readings, gapLimitMinutes) {
    if (!readings.length) return null;
    const activation = 83144;
    const gas = 8.314462618;
    const ratio = activation / gas;
    let weightedSum = 0;
    let totalWeight = 0;
    const hasTimes = readings.every((reading) => Number.isFinite(reading.time));
    if (hasTimes && readings.length > 1) {
      for (let i = 1; i < readings.length; i++) {
        const minutes = (readings[i].time - readings[i - 1].time) / 60000;
        if (minutes <= 0) continue;
        if (Number.isFinite(gapLimitMinutes) && minutes > gapLimitMinutes) continue;
        const steps = Math.min(60, Math.max(1, Math.ceil(minutes)));
        for (let step = 0; step < steps; step++) {
          const fraction = (step + 0.5) / steps;
          const temp = readings[i - 1].temp + (readings[i].temp - readings[i - 1].temp) * fraction;
          const weight = minutes / steps;
          weightedSum += Math.exp(-ratio / (temp + 273.15)) * weight;
          totalWeight += weight;
        }
      }
    }
    if (!totalWeight) {
      for (const reading of readings) {
        weightedSum += Math.exp(-ratio / (reading.temp + 273.15));
        totalWeight += 1;
      }
    }
    const kelvin = -ratio / Math.log(weightedSum / totalWeight);
    return round(kelvin - 273.15, 2);
  }

  function analyse(text, options) {
    const opts = options || {};
    const profileKey = PROFILES[opts.profile] ? opts.profile : "vaccine";
    const base = PROFILES[profileKey];
    const low = Number.isFinite(opts.low) ? opts.low : base.low;
    const high = Number.isFinite(opts.high) ? opts.high : base.high;
    if (low >= high) throw new Error("Low limit must be below high limit.");
    const budgetHours = Number.isFinite(opts.budgetHours) && opts.budgetHours > 0 ? opts.budgetHours : null;
    const parsed = readReadings(text);
    const readings = parsed.readings;
    if (readings.length < 2) {
      return {
        ok: false,
        reason: "Add at least two valid readings with time and temperature.",
        profile: { key: profileKey, name: base.name, low, high },
        readings,
        invalidRows: parsed.invalidRows,
        duplicateRows: parsed.duplicateRows
      };
    }

    const intervals = [];
    for (let i = 1; i < readings.length; i++) intervals.push((readings[i].time - readings[i - 1].time) / 60000);
    const medianInterval = median(intervals.filter((value) => value > 0));
    const gapLimit = Math.max(60, medianInterval * 3);

    let knownMinutes = 0, inRangeMinutes = 0, outMinutes = 0, unknownMinutes = 0;
    let degreeMinutes = 0, heatDegreeMinutes = 0, coldDegreeMinutes = 0;
    const gaps = [];
    for (let i = 1; i < readings.length; i++) {
      const minutes = (readings[i].time - readings[i - 1].time) / 60000;
      if (minutes <= 0) continue;
      if (minutes > gapLimit) {
        unknownMinutes += minutes;
        gaps.push({ start: readings[i - 1].time, end: readings[i].time, minutes: round(minutes, 1) });
        continue;
      }
      knownMinutes += minutes;
      const a = readings[i - 1].temp, b = readings[i].temp;
      let segmentIn = 0, segmentOut = 0, segmentDegree = 0, segmentHeat = 0, segmentCold = 0;
      const cuts = [0, 1];
      if (b !== a) {
        for (const limit of [low, high]) {
          const fraction = (limit - a) / (b - a);
          if (fraction > 0 && fraction < 1) cuts.push(fraction);
        }
      }
      cuts.sort((x, y) => x - y);
      for (let cut = 1; cut < cuts.length; cut++) {
        const startFraction = cuts[cut - 1], endFraction = cuts[cut];
        const slice = minutes * (endFraction - startFraction);
        if (slice <= 0) continue;
        const startTemp = a + (b - a) * startFraction;
        const endTemp = a + (b - a) * endFraction;
        const midTemp = (startTemp + endTemp) / 2;
        const dev = deviation(midTemp, low, high);
        if (dev === 0) segmentIn += slice;
        else {
          segmentOut += slice;
          const load = (deviation(startTemp, low, high) + deviation(endTemp, low, high)) / 2 * slice;
          segmentDegree += load;
          if (midTemp > high) segmentHeat += load;
          else segmentCold += load;
        }
      }
      inRangeMinutes += segmentIn;
      outMinutes += segmentOut;
      degreeMinutes += segmentDegree;
      heatDegreeMinutes += segmentHeat;
      coldDegreeMinutes += segmentCold;
    }

    const excursions = [];
    let current = null;
    let previous = null;
    for (const reading of readings) {
      const dev = deviation(reading.temp, low, high);
      const direction = reading.temp > high ? "above" : "below";
      if (current && previous && (reading.time - previous.time) / 60000 > gapLimit) {
        excursions.push(finishExcursion(current));
        current = null;
      }
      if (current && dev > 0 && current.direction !== direction) {
        excursions.push(finishExcursion(current));
        current = null;
      }
      previous = reading;
      if (dev > 0) {
        if (!current) {
          current = {
            start: reading.time, end: reading.time, readings: 0,
            peakTemp: reading.temp, peakDeviation: dev,
            direction: reading.temp > high ? "above" : "below"
          };
        }
        current.end = reading.time;
        current.readings++;
        if (dev > current.peakDeviation) {
          current.peakDeviation = dev;
          current.peakTemp = reading.temp;
          current.direction = reading.temp > high ? "above" : "below";
        }
      } else if (current) {
        excursions.push(finishExcursion(current));
        current = null;
      }
    }
    if (current) excursions.push(finishExcursion(current));

    const temps = readings.map((reading) => reading.temp);
    const minTemp = Math.min.apply(null, temps);
    const maxTemp = Math.max.apply(null, temps);
    const meanTemp = temps.reduce((sum, value) => sum + value, 0) / temps.length;
    const totalSpan = (readings[readings.length - 1].time - readings[0].time) / 60000;
    const coverage = totalSpan > 0 ? knownMinutes / totalSpan * 100 : 100;
    const inRangePercent = knownMinutes > 0 ? inRangeMinutes / knownMinutes * 100 : 0;
    const freezeReadings = base.freezeBelow == null ? 0 : readings.filter((reading) => reading.temp < base.freezeBelow).length;
    const budgetUsedPercent = budgetHours ? outMinutes / 60 / budgetHours * 100 : null;

    const humidityValues = readings.map((reading) => reading.humidity).filter((value) => Number.isFinite(value));
    const devices = Array.from(new Set(readings.map((reading) => reading.device).filter(Boolean))).slice(0, 12);
    const places = Array.from(new Set(readings.map((reading) => reading.place).filter(Boolean))).slice(0, 12);

    let verdict = "Within profile";
    let action = "File the evidence with the shipment or fridge record.";
    if (outMinutes > 0 || freezeReadings > 0 || gaps.length > 0) {
      verdict = "Review required";
      action = "Send this evidence to the quality owner before using or releasing stock.";
    }
    if (
      freezeReadings > 0 ||
      outMinutes >= 120 ||
      degreeMinutes >= 300 ||
      (budgetUsedPercent != null && budgetUsedPercent >= 100)
    ) {
      verdict = "Quarantine and seek quality decision";
      action = "Keep stock separate and labelled until a qualified quality owner decides. TempTrail does not declare stock safe or unsafe.";
    }

    return {
      ok: true,
      profile: { key: profileKey, name: base.name, low, high, freezeBelow: base.freezeBelow },
      readings,
      invalidRows: parsed.invalidRows,
      duplicateRows: parsed.duplicateRows,
      sourceUnit: parsed.unit,
      start: readings[0].time,
      end: readings[readings.length - 1].time,
      spanMinutes: round(totalSpan, 1),
      knownMinutes: round(knownMinutes, 1),
      unknownMinutes: round(unknownMinutes, 1),
      coveragePercent: round(coverage, 1),
      inRangeMinutes: round(inRangeMinutes, 1),
      outMinutes: round(outMinutes, 1),
      inRangePercent: round(inRangePercent, 1),
      degreeMinutes: round(degreeMinutes, 1),
      heatDegreeMinutes: round(heatDegreeMinutes, 1),
      coldDegreeMinutes: round(coldDegreeMinutes, 1),
      minTemp: round(minTemp, 2),
      maxTemp: round(maxTemp, 2),
      meanTemp: round(meanTemp, 2),
      meanKineticTemp: meanKineticTemperature(readings, gapLimit),
      medianIntervalMinutes: round(medianInterval, 1),
      gapLimitMinutes: round(gapLimit, 1),
      gaps,
      excursions,
      freezeReadings,
      humidityReadings: humidityValues.length,
      meanHumidity: humidityValues.length ? round(humidityValues.reduce((sum, value) => sum + value, 0) / humidityValues.length, 1) : null,
      maxHumidity: humidityValues.length ? round(Math.max.apply(null, humidityValues), 1) : null,
      devices,
      places,
      budgetHours,
      budgetUsedPercent: budgetUsedPercent == null ? null : round(budgetUsedPercent, 1),
      verdict,
      action
    };
  }

  function finishExcursion(item) {
    return {
      start: item.start,
      end: item.end,
      minutes: round((item.end - item.start) / 60000, 1),
      readings: item.readings,
      peakTemp: round(item.peakTemp, 2),
      peakDeviation: round(item.peakDeviation, 2),
      direction: item.direction
    };
  }

  function formatTime(time) {
    const date = new Date(time);
    const pad = (value) => String(value).padStart(2, "0");
    return date.getUTCFullYear() + "/" + pad(date.getUTCMonth() + 1) + "/" + pad(date.getUTCDate()) +
      " " + pad(date.getUTCHours()) + ":" + pad(date.getUTCMinutes()) + " UTC";
  }

  function formatTemp(value) {
    if (value == null || !Number.isFinite(value)) return "not available";
    const text = Math.abs(value).toFixed(1);
    return (value < 0 ? "minus " : "") + text + " C";
  }

  function reportMarkdown(result, title) {
    if (!result || !result.ok) return "# TempTrail report\n\nNo valid analysis yet.\n";
    const lines = [
      "# TempTrail report",
      "",
      "Title: " + (title || "Cold chain evidence"),
      "Profile: " + result.profile.name + " from " + formatTemp(result.profile.low) + " to " + formatTemp(result.profile.high),
      "Window: " + formatTime(result.start) + " to " + formatTime(result.end),
      "Verdict: " + result.verdict,
      "Action: " + result.action,
      "",
      "## Evidence",
      "",
      "Readings: " + result.readings.length,
      "Invalid rows skipped: " + result.invalidRows,
      "Duplicate rows skipped: " + result.duplicateRows,
      "Coverage with known intervals: " + result.coveragePercent + " percent",
      "Time in range: " + result.inRangePercent + " percent of known time",
      "Time out of range: " + result.outMinutes + " minutes",
      "Unknown gap time: " + result.unknownMinutes + " minutes",
      "Excursion load: " + result.degreeMinutes + " degree minutes",
      "Heat load: " + result.heatDegreeMinutes + " degree minutes",
      "Cold load: " + result.coldDegreeMinutes + " degree minutes",
      "Lowest reading: " + formatTemp(result.minTemp),
      "Highest reading: " + formatTemp(result.maxTemp),
      "Mean reading: " + formatTemp(result.meanTemp),
      "Mean kinetic temperature: " + formatTemp(result.meanKineticTemp),
      "Freeze risk readings: " + result.freezeReadings,
      "Humidity readings: " + result.humidityReadings,
      "Mean humidity: " + (result.meanHumidity == null ? "not supplied" : result.meanHumidity + " percent"),
      "Highest humidity: " + (result.maxHumidity == null ? "not supplied" : result.maxHumidity + " percent"),
      "Devices: " + (result.devices.length ? result.devices.join(", ") : "not supplied"),
      "Places: " + (result.places.length ? result.places.join(", ") : "not supplied")
    ];
    if (result.budgetHours) {
      lines.push("Stability budget used: " + result.budgetUsedPercent + " percent of " + result.budgetHours + " hours");
    }
    lines.push("", "## Excursions", "");
    if (!result.excursions.length) lines.push("None found in the supplied readings.");
    for (const item of result.excursions) {
      lines.push(
        "Excursion " + item.direction + " range from " + formatTime(item.start) + " to " + formatTime(item.end) +
        ". Peak " + formatTemp(item.peakTemp) + ". Peak distance " + item.peakDeviation + " degrees. Readings " + item.readings + "."
      );
    }
    lines.push("", "## Gaps", "");
    if (!result.gaps.length) lines.push("No long recording gaps found.");
    for (const gap of result.gaps) {
      lines.push("Gap from " + formatTime(gap.start) + " to " + formatTime(gap.end) + ". Unknown minutes " + gap.minutes + ".");
    }
    lines.push(
      "",
      "## Honest limit",
      "",
      "TempTrail analyses the file supplied. It cannot prove sensor placement, calibration, product temperature or stock safety. A qualified quality owner makes the release decision.",
      ""
    );
    return lines.join("\n");
  }

  function reportObject(result, title) {
    if (!result || !result.ok) return { title: title || "Cold chain evidence", ok: false };
    const copy = Object.assign({}, result);
    delete copy.readings;
    copy.title = title || "Cold chain evidence";
    copy.readingCount = result.readings.length;
    copy.window = { start: formatTime(result.start), end: formatTime(result.end) };
    copy.excursions = result.excursions.map((item) => Object.assign({}, item, {
      start: formatTime(item.start), end: formatTime(item.end)
    }));
    copy.gaps = result.gaps.map((item) => Object.assign({}, item, {
      start: formatTime(item.start), end: formatTime(item.end)
    }));
    delete copy.start;
    delete copy.end;
    return copy;
  }

  return {
    PROFILES,
    parseCsv,
    parseTime,
    readReadings,
    meanKineticTemperature,
    analyse,
    formatTime,
    formatTemp,
    reportMarkdown,
    reportObject
  };
});
