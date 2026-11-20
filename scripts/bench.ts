import { performance } from "node:perf_hooks";

import { parse } from "../src/core/grammar";
import { evaluate } from "../src/core/evaluator";
import { optimizeWithStats } from "../src/core/optimizer";
import { countNodes } from "../src/core/astUtils";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

function runBench(): void {
  const rule = "a > 5 && a > 3 && (b + (2 * 25) > c || b + 50 > c)";
  const context = { a: 10, b: 30, c: 70 };

  const parsed = parse(rule);
  const { ast: optimized, nodesBefore, nodesAfter } = optimizeWithStats(parsed);

  const beforeResult = evaluate(parsed, context);
  const afterResult = evaluate(optimized, context);
  if (beforeResult !== afterResult) {
    throw new Error(`Semantic mismatch: before=${String(beforeResult)} after=${String(afterResult)}`);
  }

  const iterations = 10_000;

  // Warmup
  for (let i = 0; i < 500; i++) {
    evaluate(parsed, context);
    evaluate(optimized, context);
  }

  const timesBefore: number[] = new Array(iterations);
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    evaluate(parsed, context);
    timesBefore[i] = performance.now() - t0;
  }

  const timesAfter: number[] = new Array(iterations);
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    evaluate(optimized, context);
    timesAfter[i] = performance.now() - t0;
  }

  timesBefore.sort((a, b) => a - b);
  timesAfter.sort((a, b) => a - b);

  const p50Before = percentile(timesBefore, 50);
  const p95Before = percentile(timesBefore, 95);
  const p50After = percentile(timesAfter, 50);
  const p95After = percentile(timesAfter, 95);
  const speedupP95 = p95Before > 0 ? ((p95Before - p95After) / p95Before) * 100 : 0;

  console.log(JSON.stringify({
    rule,
    iterations,
    nodes: { before: nodesBefore, after: nodesAfter, parsedCheck: countNodes(parsed) },
    result: afterResult,
    before: { p50_ms: p50Before, p95_ms: p95Before },
    after: { p50_ms: p50After, p95_ms: p95After },
    speedup_p95_percent: speedupP95,
  }, null, 2));
}

runBench();
