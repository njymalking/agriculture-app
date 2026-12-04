# Technical report database compatibility fix

This branch adds a non-destructive, additive compatibility migration for the technical-report repository.

- The report list validates the required tables and adds only missing nullable/defaulted report and location columns.
- Existing report rows, IDs, foreign-key references, and attachment BLOBs are not rewritten.
- A missing attachment table is created empty; an existing attachment table must retain its identity and content columns.
- Missing core report or location tables stop the report operation with a stable RPT-SCHEMA diagnostic instead of guessing or recreating user data.
- The regression test uses an older SQLite schema, checks preservation of existing report data, and verifies that the multi-report picker opens after migration.

The test APK produced by this branch remains a test candidate until CI and real-device acceptance are complete.