# Contributing to TempTrail

Thank you for helping clinics, pharmacies, food routes and medicine
routes prove cold chain evidence.

## Ground rules

1. Keep the workbench browser local. Do not add uploads, accounts,
   tracking or model calls without a public design discussion.
2. Use invented logger fixtures only. Never commit real patient,
   facility, shipment or customer data.
3. State honest limits. TempTrail must never declare stock safe or
   unsafe.
4. Add or update tests for every engine change.
5. Keep visible copy free of hyphens and dashes. Use words such as
   minus for values below zero.
6. Keep the interface light, accessible and usable on a phone.

## Good first contributions

1. Add an invented logger fixture for a common CSV export shape.
2. Improve chart labels for screen reader users.
3. Add a humidity evidence test case.
4. Translate interface copy with a fluent reviewer.
5. Add a printable report view.

## Run tests

```bash
npm test
```

## Pull requests

Explain the evidence problem, the change, the tests run and any limit
that remains. Small focused pull requests merge fastest.
