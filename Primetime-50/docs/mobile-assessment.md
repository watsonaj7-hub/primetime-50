# PrimeTime50 mobile assessment

## Decision

Keep Next.js on Vercel. Trial a separately bundled Capacitor client with a shared React exercise picker and TypeScript domain logic. Evaluate on both iOS and Android before committing to the full migration.

The existing site cannot be copied into a Capacitor web directory as a static build. It has 8 modules with server actions, 11 API route handlers and cookie-based authentication middleware. In particular, app/session/actions.ts and app/session/notes.ts depend on the server session. Static export would also lose password recovery and server-backed account flows. Never expose server credentials to the device or use the development live reload URL as a production app.

## First vertical slice

1. Keep movement search, custom exercise validation, session drafts and totals independent of Next.js. Reuse these in the browser and bundled mobile UI. Keep personal exercises out of shared catalogue and automatic plan generation.
2. Inject the signed-in owner's data access into the picker. Enforce ownership at Supabase. Keep UAT and production configuration separate. Exercise names currently identify history and notes, so avoid ambiguous names and preserve names in saved sessions.
3. Provide authenticated mobile endpoints for session saves and notes that reuse server-side validation and revision checks. Use verified user identity, never a user ID from a submitted payload alone. Preserve browser cookie behaviour and test device sign-out, app locking, account changes and recovery links.
4. Pilot a bundled add-exercise screen against UAT on iPhone and Android. Check keyboard, safe areas, back navigation, interrupted saves, duplicate submissions, three-set logging, pause and restore, history and cross-account isolation. Confirm the same exercise appears on desktop.
5. Next, request read access to steps only via native HealthKit and Health Connect. Synchronise a local-day total on open first. Separately evaluate background permission, stale dates, multiple sources, revocation and manual overrides. Keep manual logging available.

## Release gate

Test physical phones and signed test builds before any store release. A passing mobile viewport check covers the website only. Retain the existing website and tracker automations through the pilot.

## References

- [Capacitor project requirements](https://capacitorjs.com/docs/getting-started)
- [Next.js static export limitations](https://nextjs.org/docs/app/guides/static-exports)
- [Capacitor configuration](https://capacitorjs.com/docs/config)
