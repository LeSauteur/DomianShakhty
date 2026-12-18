# P0: Homepage map inventory — 2026-12-18
Base: 6a779885533685a0e6caca4b47954905e7f77362 (PR 89).
## A. Baseline
86 available, verified, non-demo listings; 38 matched the former map, 48 missed (37 with location shakhty, 9 known outside Shakhty, 2 unspecified). Existing map matched 14 configured points, including Kamennolomni; one false positive: "ул. Центральная" in a different settlement matched Center. No structured district or coordinates exist in the 86 public listing records. No invented coordinates or closed addresses may be published.
## Plan
- B: single fail-closed geographic classification with explicit known districts, evidence-backed overrides and mutually exclusive fallback groups.
- C: additional confirmed areas and fallback catalog links using the same classification.
- D: only published and office-confirmed complexes; regional count computed separately.
- E–H: filters, responsive interaction, analytics, QA and screenshots.
No merge/deployment. Local canonical worktree is dirty and behind; local git/gh cannot resolve GitHub. Use repository connector; CI runs QA on draft PR. Geographic evidence is recorded at area level, not exact private object location.
