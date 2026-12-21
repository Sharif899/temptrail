const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../engine.js");

const header = "timestamp,temperature_c\n";
function csv(rows) { return header + rows.join("\n"); }

test("stable vaccine readings stay within profile", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,4.5",
    "2026/12/20 08:30,4.8",
    "2026/12/20 09:00,5.0"
  ]), { profile: "vaccine", budgetHours: 4 });
  assert.equal(result.ok, true);
  assert.equal(result.verdict, "Within profile");
  assert.equal(result.inRangePercent, 100);
  assert.equal(result.outMinutes, 0);
});

test("heat excursion is time weighted with degree minutes", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,8",
    "2026/12/20 09:00,10",
    "2026/12/20 10:00,8"
  ]), { profile: "vaccine" });
  assert.ok(result.outMinutes > 110);
  assert.ok(result.degreeMinutes > 100 && result.degreeMinutes < 140);
  assert.equal(result.excursions.length, 1);
  assert.equal(result.excursions[0].peakTemp, 10);
});

test("freeze risk triggers quarantine guidance", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,4",
    "2026/12/20 08:30,-1",
    "2026/12/20 09:00,4"
  ]), { profile: "vaccine" });
  assert.equal(result.freezeReadings, 1);
  assert.match(result.verdict, /Quarantine/);
});

test("long gaps are unknown and excluded from known time", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,5",
    "2026/12/20 08:30,5",
    "2026/12/20 14:30,5",
    "2026/12/20 15:00,5"
  ]), { profile: "vaccine" });
  assert.equal(result.gaps.length, 1);
  assert.equal(result.unknownMinutes, 360);
  assert.equal(result.knownMinutes, 60);
  assert.equal(result.inRangePercent, 100);
  assert.ok(result.coveragePercent < 20);
});

test("fahrenheit columns convert to celsius", () => {
  const parsed = engine.readReadings("timestamp,temperature_f\n2026/12/20 08:00,41\n2026/12/20 08:30,50");
  assert.equal(parsed.unit, "F");
  assert.equal(parsed.readings[0].temp, 5);
  assert.equal(parsed.readings[1].temp, 10);
});

test("quoted csv fields and extra columns parse", () => {
  const parsed = engine.readReadings(
    'timestamp,temperature_c,location\n"2026/12/20 08:00",5,"Clinic, north"\n"2026/12/20 08:30",6,"Clinic, north"'
  );
  assert.equal(parsed.readings.length, 2);
  assert.equal(parsed.readings[0].place, "Clinic, north");
});

test("invalid and duplicate rows are counted not hidden", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,5",
    "2026/12/20 08:00,5",
    "not a time,5",
    "2026/12/20 08:30,hot",
    "2026/12/20 09:00,5"
  ]), { profile: "vaccine" });
  assert.equal(result.readings.length, 2);
  assert.equal(result.duplicateRows, 1);
  assert.equal(result.invalidRows, 2);
});

test("mean kinetic temperature weights warm readings", () => {
  const readings = [{ temp: 2 }, { temp: 8 }];
  const mkt = engine.meanKineticTemperature(readings);
  assert.ok(mkt > 5 && mkt < 6.5, String(mkt));
});

test("stability budget consumption is reported", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,10",
    "2026/12/20 09:00,10",
    "2026/12/20 10:00,10"
  ]), { profile: "vaccine", budgetHours: 1 });
  assert.equal(result.outMinutes, 120);
  assert.equal(result.budgetUsedPercent, 200);
  assert.match(result.verdict, /Quarantine/);
});

test("frozen profile uses below zero range", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,-20",
    "2026/12/20 09:00,-18",
    "2026/12/20 10:00,-16"
  ]), { profile: "frozen" });
  assert.equal(result.verdict, "Within profile");
  assert.equal(engine.formatTemp(-20), "minus 20.0 C");
});

test("custom range must be valid", () => {
  assert.throws(() => engine.analyse(csv([
    "2026/12/20 08:00,5",
    "2026/12/20 09:00,5"
  ]), { profile: "custom", low: 8, high: 2 }), /Low limit/);
});

test("too few readings returns honest failure", () => {
  const result = engine.analyse(csv(["2026/12/20 08:00,5"]), { profile: "vaccine" });
  assert.equal(result.ok, false);
  assert.match(result.reason, /at least two/);
});

test("markdown report carries evidence and honest limit", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,5",
    "2026/12/20 09:00,11",
    "2026/12/20 10:00,5"
  ]), { profile: "vaccine", budgetHours: 4 });
  const report = engine.reportMarkdown(result, "Clinic fridge");
  assert.match(report, /Clinic fridge/);
  assert.match(report, /degree minutes/);
  assert.match(report, /cannot prove sensor placement/);
  assert.doesNotMatch(report, /stock is safe/i);
});

test("json report omits raw readings", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,5",
    "2026/12/20 09:00,5"
  ]), { profile: "vaccine" });
  const object = engine.reportObject(result, "Route");
  assert.equal(object.readingCount, 2);
  assert.equal(object.readings, undefined);
  assert.equal(object.title, "Route");
});

test("day first logger dates parse", () => {
  const parsed = engine.readReadings(csv([
    "20/12/2026 08:00,5",
    "20/12/2026 09:00,6"
  ]));
  assert.equal(parsed.readings.length, 2);
  assert.equal(engine.formatTime(parsed.readings[0].time), "2026/12/20 08:00 UTC");
});

test("mean kinetic temperature weights duration over reading count", () => {
  const base = Date.UTC(2026, 11, 20, 8, 0);
  const readings = [
    { time: base, temp: 2 },
    { time: base + 10 * 60000, temp: 2 },
    { time: base + 20 * 60000, temp: 20 },
    { time: base + 130 * 60000, temp: 20 }
  ];
  const mkt = engine.meanKineticTemperature(readings, 180);
  assert.ok(mkt > 12, String(mkt));
});

test("byte order mark does not break header detection", () => {
  const parsed = engine.readReadings("\uFEFFtimestamp,temperature_c\n2026/12/20 08:00,5\n2026/12/20 09:00,6");
  assert.equal(parsed.readings.length, 2);
});

test("semicolon logger files keep decimal commas", () => {
  const parsed = engine.readReadings("timestamp;temperature_c\n2026/12/20 08:00;4,5\n2026/12/20 09:00;10,5");
  assert.equal(parsed.readings[0].temp, 4.5);
  assert.equal(parsed.readings[1].temp, 10.5);
});

test("excursions split across recording gaps", () => {
  const result = engine.analyse(csv([
    "2026/12/20 08:00,10",
    "2026/12/20 08:30,10",
    "2026/12/20 15:30,10",
    "2026/12/20 16:00,10"
  ]), { profile: "vaccine" });
  assert.equal(result.excursions.length, 2);
  assert.equal(result.gaps.length, 1);
});

test("humidity and device evidence are summarised", () => {
  const result = engine.analyse(
    "timestamp,temperature_c,humidity,device,location\n2026/12/20 08:00,5,60,Logger A,Clinic\n2026/12/20 09:00,5,80,Logger A,Clinic",
    { profile: "vaccine" }
  );
  assert.equal(result.meanHumidity, 70);
  assert.equal(result.maxHumidity, 80);
  assert.deepEqual(result.devices, ["Logger A"]);
  assert.deepEqual(result.places, ["Clinic"]);
});
