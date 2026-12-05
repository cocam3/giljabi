import { profileSchema } from "@/lib/roadmap/schema";
import { json, parseBody, withRepository } from "../_shared";

export async function GET(request: Request) {
  return withRepository(request, async (repo) => json(await repo.getProfile()));
}

export async function PUT(request: Request) {
  return withRepository(request, async (repo, body) => {
    await repo.saveProfile(parseBody(body, profileSchema));
  });
}
