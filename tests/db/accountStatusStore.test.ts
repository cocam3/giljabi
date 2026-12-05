import { describe, expect, it, vi } from "vitest";
import { createAccountStatusStore } from "@/components/account/accountStatusStore";

const loggedIn = { loggedIn: true, isAdmin: false };

describe("공유 계정 상태 조회", () => {
  it.each(["통신 오류", "동기 통신 오류", "500", "일반 503", "깨진 JSON", "잘못된 성공 응답"])("%s 뒤 다음 호출은 다시 요청한다", async (failure) => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementationOnce(() => {
      if (failure === "통신 오류") return Promise.reject(new Error("offline"));
      if (failure === "동기 통신 오류") throw new Error("offline");
      if (failure === "깨진 JSON") return Promise.resolve(new Response("not JSON"));
      if (failure === "잘못된 성공 응답") return Promise.resolve(Response.json({}));
      return Promise.resolve(Response.json({ error: "일시 장애" }, { status: failure === "500" ? 500 : 503 }));
    }).mockResolvedValueOnce(Response.json(loggedIn));
    const store = createAccountStatusStore(fetchFn);
    expect(await store.load()).toEqual({ status: "unavailable", isAdmin: false, devMode: false });
    expect((await store.load()).status).toBe("loggedIn");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn).toHaveBeenLastCalledWith("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
  });

  it.each([true, false])("성공 응답(loggedIn=%s)은 후속 호출에서 공유한다", async (isLoggedIn) => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ...loggedIn, loggedIn: isLoggedIn }));
    const store = createAccountStatusStore(fetchFn);
    const first = await store.load();
    expect(await store.load()).toBe(first);
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it("동시 조회·재시도는 한 요청을 공유하고 모든 구독자에게 회복을 알린다", async () => {
    let finish!: (response: Response) => void;
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error("offline"))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const store = createAccountStatusStore(fetchFn);
    await store.load();
    const firstSubscriber = vi.fn(() => store.getSnapshot().status);
    const secondSubscriber = vi.fn(() => store.getSnapshot().status);
    const unsubscribe = store.subscribe(firstSubscriber);
    store.subscribe(secondSubscriber);
    const first = store.retry();
    const second = store.load();
    const third = store.retry();
    expect(first).toBe(second);
    expect(first).toBe(third);
    await Promise.resolve();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    finish(Response.json(loggedIn));
    await first;
    expect(firstSubscriber).toHaveLastReturnedWith("loggedIn");
    expect(secondSubscriber).toHaveLastReturnedWith("loggedIn");
    unsubscribe();
    await store.load();
    expect(firstSubscriber).toHaveBeenCalledOnce();
  });

  it("설정 누락 응답만 구분하며 실패 요청은 보관하지 않는다", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ error: "서버 설정이 아직 없어요" }, { status: 503 }));
    const store = createAccountStatusStore(fetchFn);
    expect(await store.load()).toMatchObject({ status: "unavailable", unavailableReason: "notConfigured" });
    await store.load();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("서버 렌더링은 요청 없이 loading을 반환한다", () => {
    const fetchFn = vi.fn<typeof fetch>();
    const store = createAccountStatusStore(fetchFn);
    expect(store.getServerSnapshot()).toEqual({ status: "loading", isAdmin: false, devMode: false });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
