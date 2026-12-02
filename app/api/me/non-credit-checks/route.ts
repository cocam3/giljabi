import { z } from "zod";
import { nonCreditChecksSchema } from "@/lib/roadmap/schema";
import { json, parseBody, withRepository } from "../_shared";

const checkSchema = z.object({ ruleId: nonCreditChecksSchema.keyType, done: nonCreditChecksSchema.valueType });

export async function GET(request: Request) {
  return withRepository(request, async (repo) => json(await repo.getNonCreditChecks()));
}

export async function PUT(request: Request) {
  return withRepository(request, async (repo, body) => {
    const { ruleId, done } = parseBody(body, checkSchema);
    await repo.setNonCreditCheck(ruleId, done);
  });
}
