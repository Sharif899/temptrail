(function (root) {
  "use strict";
  function series(start, temps, stepMinutes, device, place) {
    const lines = ["timestamp,temperature_c,humidity,device,location"];
    temps.forEach(function (temp, index) {
      const date = new Date(start + index * stepMinutes * 60000);
      const pad = function (value) { return String(value).padStart(2, "0"); };
      const stamp = date.getUTCFullYear() + "/" + pad(date.getUTCMonth() + 1) + "/" + pad(date.getUTCDate()) +
        " " + pad(date.getUTCHours()) + ":" + pad(date.getUTCMinutes());
      lines.push(stamp + "," + temp + "," + (55 + index % 7) + "," + device + "," + place);
    });
    return lines.join("\n");
  }
  const base = Date.UTC(2026, 11, 19, 18, 0);
  root.TempTrailSamples = [
    {
      id: "powercut",
      title: "Invented sample. Vaccine fridge power cut",
      profile: "vaccine",
      budgetHours: 4,
      text: series(base, [4.8,4.9,5.1,5.4,6.2,7.4,8.6,10.2,11.8,12.6,12.1,10.8,9.2,7.8,6.4,5.5,5.0,4.8], 30, "Logger A", "Clinic fridge")
    },
    {
      id: "stable",
      title: "Invented sample. Stable clinic fridge",
      profile: "vaccine",
      budgetHours: 4,
      text: series(base, [4.2,4.4,4.6,4.5,4.8,5.0,4.9,4.7,4.5,4.4,4.6,4.8,5.1,4.9,4.6,4.4], 30, "Logger B", "Clinic fridge")
    },
    {
      id: "frozen",
      title: "Invented sample. Frozen shipment warming",
      profile: "frozen",
      budgetHours: 2,
      text: series(base, [-21,-20.6,-20.2,-19.4,-18.1,-16.8,-15.6,-14.2,-12.8,-13.4,-15.2,-17.6,-19.1,-20.0], 60, "Logger C", "Frozen route")
    },
    {
      id: "freeze",
      title: "Invented sample. Freeze risk near the cooling plate",
      profile: "vaccine",
      budgetHours: 4,
      text: series(base, [4.6,4.1,3.4,2.5,1.4,0.4,-0.8,-1.6,-0.7,0.8,2.2,3.6,4.4,4.7], 30, "Logger D", "Clinic fridge")
    }
  ];
})(typeof self !== "undefined" ? self : this);
