# PROGRESS

## Session 1 (in progress)
- [x] Baseline: 18 tests, typecheck green, main clean (a17d676)
- [x] 1. Declarative grammar JSON + table-driven parser + 4 tests (c994a72)
- [x] 2. grammar_versions, startup load, PUT /api/grammar with compat check+rollback (verified: PID unchanged)
- [ ] 3. Optimization passes: logical simplification, CSE/dead-code + tests, nodesBefore/nodesAfter in execute
- [ ] 4. Bench script + docs/benchmarks.md
- [ ] 5. Docs (architecture.md, grammar.md, README, results.txt update)

## Notes
- Keep old parser.ts as reference for comparative tests.
- Hot grammar replacement must not touch already compiled cache.
