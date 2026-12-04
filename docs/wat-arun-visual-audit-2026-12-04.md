# Wat Arun: evidence and release scope · 4 December 2026

**Design brief.** For someone exploring Bangkok, recognise the temple from the
river and find out what the model actually represents. Column grid: map first,
Explore and its two 3D destinations at the edge, evidence on request. No new
permanent chrome, display type, or accent. The existing civic controls,
viewport, Grand Palace stand-in, and house type stay.

## Model

- Plan: BKKx's 17 August 2026 OpenStreetMap snapshot. Central way `23482275`,
  smaller prangs `1148151954–57`. Source positions and the camera anchor come
  from the same rings. The central body uses a 67 m scale from Bangkok Yai
  district; the authored architecture is not a capture, measured set of
  courses, or evidence for a hydraulic model. See [credits](../CREDITS.md).
- The single central body uses 1,164 triangles on a phone and 2,328 on desktop,
  plus 32 lines for the four smaller plans. No new texture, CDN dependency,
  field-survey or reconstruction claim.
- Production tile `17/102122/60483` contains five `building=temple` footprints
  matching the plan; each has generic `render_height: 14`, none has an ID.
  Only the central one is named `พระปรางค์วัดอรุณ`. The first successful
  custom draw gives that exact placeholder's position back to the model,
  including its facade and roof. The fallback returns on removal or draw
  failure. Do not hide the four unnamed shapes with a spatial guess.
- Next: export and verify stable way IDs from the city archive before replacing
  the four unnamed placeholders. Obtain licensable ground and elevated
  imagery or permission to publish a registered scan, then review each new
  asset against a second view. Use the existing
  [landmark playbook](landmark-production-playbook.md). The Grand Palace is
  still the existing schematic stand-in.

## Branch disposition

- `codex/heritage-detail-pilot` (`707f247`): readable notes and two source
  plans; not a merge candidate. It creates a second overlapping roof path
  using illustrative rise. Main already has the later `282b924` roof work
  and fitted heritage forms.
- `cursor/deploy-live-landmarks-check-78e6`: the unique verifier patch
  resolved conflict markers; main's current verifier has no conflict markers
  and passes the successor coverage. Leave historical refs intact.
- [PR #30](https://github.com/Nonarkara/bkk-3d-atlas/pull/30) is dependency-only.
  The proposed TypeScript batch fails three suites at `ScriptTarget.ES2022`.
  Do not merge it as part of a visual release. Main retains the working pin.
- CI now runs the same versioned Non-Slop baseline gate on pushes
  and pull requests as the deployment script. This gates new findings;
  it does not declare the historical backlog fixed.

## Render evidence

An independent Chromium pass found and rechecked three defects: the source
card clipped at 390/1024, the Palace note collided with phone attribution,
and the 320×568 close-up clipped the crown. The new source card fits the map
and scrolls at 200% text; a short map uses the wider camera shot. At
390/1024/1440 the initial map geometry stayed 69.1% / 70.6% / 60.4% of the
viewport. The inherited 54% at 320 and the height of the live flood band are
outside this landmark change; keep the warning reachable in the next shell
audit. Neither emulated touch nor this check is a real-device walkthrough.
