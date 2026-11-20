# PROGRESS

## Session 1 (in progress)
- [x] Baseline: 18 tests, typecheck green, main clean (a17d676)
- [x] 1. Declarative grammar JSON + table-driven parser + 4 tests (c994a72)
- [x] 2. grammar_versions, startup load, PUT /api/grammar with compat check+rollback (verified: PID unchanged)
- [x] 3. Optimization: logical simplification + CSE passes, pipeline, nodesBefore/nodesAfter в execute (10 tests)
- [x] 4. scripts/bench.ts + docs/benchmarks.md (21->9 узлов, p95 ~0.0004->0.0002ms, ~50%)
- [ ] 5. Docs (architecture.md, grammar.md, README, results.txt update)

## Notes
- Keep old parser.ts as reference for comparative tests.
- Hot grammar replacement must not touch already compiled cache.
