import assert from "node:assert/strict";
import { cpus, release } from "node:os";
import { performance } from "node:perf_hooks";
import { parse } from "../src/core/grammar";
import { evaluate } from "../src/core/evaluator";
import { optimizeWithStats } from "../src/core/optimizer";

const cases: Array<[string, Record<string, unknown>, unknown]> = [
  ["x > (2 * 5)", { x: 12 }, true],
  ["a > 5 && a > 3 && (b + (2 * 25) > c || b + 50 > c)", { a: 10, b: 30, c: 70 }, true],
  ["price * quantity + tax", { price: 30, quantity: 2, tax: 5 }, 65],
  ["false && missing", {}, false],
];
const batches = 40;
const evaluations = 5000;
const optimizations = 500;
const warmup = 5000;

function batch(iterations: number, operation: () => number, expected: number): number {
  let sum = 0;
  const start = performance.now();
  for (let i = 0; i < iterations; i++) sum += operation();
  const microseconds = (performance.now() - start) * 1000 / iterations;
  assert.equal(sum, expected * iterations);
  return microseconds;
}

function percentiles(samples: number[]) {
  samples.sort((a, b) => a - b);
  return [0.5, 0.95].map(q => Number(samples[Math.ceil(samples.length * q) - 1].toFixed(4)));
}

console.log(JSON.stringify({ node: process.version, v8: process.versions.v8, platform: process.platform,
  arch: process.arch, os: release(), cpu: cpus()[0].model, warmup, batches, evaluations, optimizations }));
for (const [rule, context, expected] of cases) {
  const original = parse(rule);
  const { ast, nodesBefore, nodesAfter } = optimizeWithStats(original);
  assert.ok(Object.is(evaluate(original, context), expected));
  assert.ok(Object.is(evaluate(ast, context), expected));
  const before = () => Number(evaluate(original, context));
  const after = () => Number(evaluate(ast, context));
  const optimize = () => optimizeWithStats(original).nodesAfter;
  for (const op of [before, after]) batch(warmup, op, Number(expected));
  batch(warmup, optimize, nodesAfter);
  const raw: number[] = [], optimized: number[] = [], overhead: number[] = [];
  for (let i = 0; i < batches; i++) {
    if (i % 2 === 0) raw.push(batch(evaluations, before, Number(expected)));
    optimized.push(batch(evaluations, after, Number(expected)));
    if (i % 2 === 1) raw.push(batch(evaluations, before, Number(expected)));
    overhead.push(batch(optimizations, optimize, nodesAfter));
  }
  console.log(JSON.stringify({ rule, context, result: expected, nodesBefore, nodesAfter,
    before_us: percentiles(raw), after_us: percentiles(optimized), optimization_us: percentiles(overhead) }));
}
