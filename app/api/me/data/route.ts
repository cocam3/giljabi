import { withRepository } from "../_shared";

export async function DELETE(request: Request) {
  return withRepository(request, async (repo) => { await repo.clearAll(); });
}
