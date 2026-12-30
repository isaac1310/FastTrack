# Test plan, v4.0.0

Run `__selftest()` first, at 412px and desktop, light and dark: 0 failed.
Then, on a phone, with a copy of real data (export first).

## Data survives
1. Open the new version over the old one. Weights, measurements, fasts, goals,
   items and meals are all there, and a running fast is still running.
2. Export, clear, import: the same again.
3. Type a meal without saving, close the app, open it: the text is still there.

## Now
4. Tap coffee: one tap logs it, the undo removes it.
5. Tap meat during a fast: its row opens. "End the fast" saves the fast and the
   meat; one undo brings both back.
6. End a fast, undo. Start 18, no goal, and a custom length.
7. Correct the start time from the pencil. The picker opens and stays open.
8. Past 24 hours the warning is on the first screen.

## Body and items
9. Tap each of the five stages. No label covers another.
10. Open each item. "עוד" holds the long text, celiac warning included.

## Measurements
11. Plus and minus, tap and hold. Only what was touched is saved.
12. A comma works as a decimal point. A waist jump warns once, then saves.
13. A measurement for an earlier date lands on that date.
14. Trends: all three charts, eight weeks and from the start.
15. All measurements: edit and delete one of each kind, and undo.

## Diary and settings
16. A meal, a tag twice, training, a past day with items, week arrows.
17. Light, dark, and "by the phone" when the phone changes.
18. No connection: the app still opens.
