import { DslScript } from "@prisma/client";
import { prisma } from "../db/prisma";
import { collectVariables } from "./astUtils";
import { evaluate } from "./evaluator";
import { isMissingVariableError, MissingVariableError } from "./errors";
import { getCurrentGrammarVersion, parse, ParseFn } from "./grammar";
import { optimizeWithStats } from "./optimizer";

export function compile(code: string, parser: ParseFn = parse, grammarVersion = getCurrentGrammarVersion()) {
  const { originalAst, ast, nodesBefore, nodesAfter } = optimizeWithStats(parser(code));
  return { originalAst, ast, nodesBefore, nodesAfter, grammarVersion, requiredVariables: collectVariables(originalAst) };
}

export type CompiledScript = ReturnType<typeof compile> & { id: number; version: number };

export function execute(script: CompiledScript, context: Record<string, unknown>) {
  try {
    return evaluate(script.ast, context);
  } catch (error) {
    if (isMissingVariableError(error)) {
      throw new MissingVariableError(error.variable, script.requiredVariables, Object.keys(context).sort());
    }
    throw error;
  }
}

class ScriptCache {
  private scripts = new Map<number, CompiledScript>();

  get(id: number) { return this.scripts.get(id); }

  publish(row: DslScript, prepared?: ReturnType<typeof compile>) {
    if (prepared && row.isActive) this.scripts.set(row.id, { ...prepared, id: row.id, version: row.version });
    else this.scripts.delete(row.id);
  }

  replace(scripts: Map<number, CompiledScript>) { this.scripts = scripts; }

  async loadActiveScripts(): Promise<number> {
    const active = await prisma.dslScript.findMany({ where: { isActive: true } });
    const next = new Map<number, CompiledScript>();
    for (const row of active) {
      try {
        next.set(row.id, { ...compile(row.code), id: row.id, version: row.version });
      } catch (error) {
        throw new Error(`Ошибка компиляции активного правила #${row.id}: ${error}`);
      }
    }
    this.replace(next);
    return next.size;
  }
}

export const scriptCache = new ScriptCache();
