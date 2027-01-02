# First-use study · independent developer pilot

Goal: a developer who has never used LootLint can import two snapshots of their own supported loot table, locate and explain a correct indirect change, and export the complete audit within 10–15 minutes. This is a target, not a verified user outcome.

## Facilitation

- Invite 3–5 independent game developers or mod authors only with their consent. Ask them to use a small, nonconfidential export or create a disposable copy themselves. Do not send the project, credentials, account information, or any proprietary data to the study organizer. Synthetic data can be used for a separate usability practice, not evidence of own-project success.
- Begin at the repository README or live demo, in a clean browser profile. No instruction beyond the task and documentation. Start timer before the first click. Record first successful import, mapping confirmation, correct explanation, JSON export. Record stalls, errors, unsupported semantics, requests for help, and tool/browser version. Stop at 15 minutes, record outcome; do not call a partial task successful.
- Check independently from a small excerpt (with permission) or ask the participant to manually verify the denominator or modeled arithmetic. If no indirect change is found, make a controlled edit to a disposable copy and repeat. The audit should correctly distinguish untouched rewards from direct edits, unknown values from zero and unchanged controls from findings.
- Ask for an explanation in the developer's words: what changed and why; whether they would run the tool again or connect it to CI. Ask which instruction was unclear, what data conversion was necessary, and where time was spent.
- Collect only consented non-sensitive information: role/game genre, input format (not raw contents), stage timestamps, completion, correctness, help needed, friction, follow-up use. Keep failures and unanswered questions; do not infer adoption from a completed demonstration.
- Report denominators (e.g. 3/5 completed independently), median stage times for completed tasks, individual blockers, false findings and follow-up evidence. Repeat after addressing blockers.

## Control task (separate from own-project pilot)

Use independently authored fictional data with table/item/weight. Before: potion weight 40, sword 10. After: potion 40, sword 15. Potion 80% → 72.727...%, −7.2727 pp; its own weight is unchanged. Verify output impact.kind=indirect. Add a separate table whose weights never change; verify no changes for that table. Export JSON. A failure on this control indicates a test or implementation problem, not user failure.

No external developers have yet completed this study; no review, feedback or adoption is asserted.
