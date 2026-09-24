import { PrismaClient } from "@prisma/client";

import { ASTNode } from "./ast";
import { evaluate } from "./evaluator";
import { parse } from "./parser";
import { optimize } from "./optimizer";
import { prisma } from "../db/prisma";

export interface CompiledScript {
  id: number;
  version: number;
  ast: ASTNode;
}

export class ScriptCache {
  private readonly scripts = new Map<string, CompiledScript>();

  constructor(private readonly db: PrismaClient = prisma) {}

  get(scriptId: string | number): CompiledScript | undefined {
    return this.scripts.get(String(scriptId));
  }

  async loadActiveScripts(): Promise<number> {
    const active = await this.db.dslScript.findMany({ where: { isActive: true } });
    let loaded = 0;
    for (const script of active) {
      try {
        this.compile(script.id, script.version, script.code);
        loaded++;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`Скрипт ${script.id} пропущен: ${message}`);
      }
    }
    return loaded;
  }

  async reloadScript(scriptId: string | number): Promise<CompiledScript> {
    const id = Number(scriptId);
    const script = await this.db.dslScript.findUnique({ where: { id } });
    if (!script) {
      throw new Error(`Скрипт ${id} не найден в базе данных`);
    }
    return this.compile(script.id, script.version, script.code);
  }

  async evaluate(scriptId: string | number, context: Record<string, any>): Promise<any> {
    const compiled = this.get(scriptId);
    if (!compiled) {
      throw new Error(`Правило ${scriptId} не загружено в кэш`);
    }
    return evaluate(compiled.ast, context);
  }

  private compile(id: number, version: number, code: string): CompiledScript {
    const ast = optimize(parse(code));
    const compiled: CompiledScript = { id, version, ast };
    this.scripts.set(String(id), compiled);
    return compiled;
  }
}

export const scriptCache = new ScriptCache();