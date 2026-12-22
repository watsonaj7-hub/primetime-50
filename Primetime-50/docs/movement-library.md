# PrimeFit movement library

## Source decision

The [Free Exercise DB snapshot](https://github.com/yuhonas/free-exercise-db/tree/a304abf2afcf2d2e89db658431f2a1ae52b5ebf1) supplied 897 records. PrimeFit selected 91 distinct movements and retained the upstream IDs, names, primary muscles and difficulty labels. The app uses a local JSON file and makes no runtime data requests. The upstream README releases the JSON under the Unlicense and separately warns about photograph ownership. No photographs, exercise instructions or videos were imported.

[Longhaul Fitness](https://github.com/longhaul-fitness/exercises) offers a strength dataset. [Open Exercise Illustrations](https://github.com/hitmanrepo/open-exercise-illustrations) offers paired illustrations. Free Exercise DB was a better match for this release because its single dataset includes both conventional lifts and conditioning modalities, including stationary rowing and the fan bike.

## Selection and review

- Strength covers resistance exercises including presses, squats, rows and accessory work.
- Functional covers carries, pushes, step-ups, rotation and other movement patterns.
- HIIT is a training format. The tag identifies movements that can be timed in intervals. No particular effort level or duration is prescribed.
- Styles overlap. PrimeFit assigned them manually and clarified equipment labels for items such as sleds, boxes and ropes. Difficulty comes from the source and is independent of user eligibility.
- A bookmark lasts only while the library is mounted. The interval clock uses elapsed time, including time in a background tab. It ends immediately after the final work period. The separate rest clock uses the reviewed session’s rest duration. Neither clock writes to workout history.

## Release checks

Compare records against the pinned source by ID before refreshing. Keep the reference list separate from approved prescriptions. Exercise cues, substitutions, screening rules and training programmes still require review under [issue 5](https://github.com/watsonaj7-hub/primetime-50/issues/5). Only the existing reviewed-workout flow may start a record.

Run the unit suite, build, then run the guards project in Playwright. Test a narrow screen with search, overlapping styles, equipment and muscle filters, an empty result, bookmarks and the timer. Check that the workout link still requires authentication.
