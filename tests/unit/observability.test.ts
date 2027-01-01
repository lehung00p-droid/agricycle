import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getPlatformImpact, readCategories, getListingCoords, getListing } from "@/lib/queries";
import { GET } from "@/app/healthz/route";
import { middleware } from "@/middleware";
import { updateSession } from "@/lib/supabase/middleware";

const mock = vi.hoisted(()=>({ result:vi.fn(), user:vi.fn() }));
vi.mock("@/lib/supabase/server",()=>({
  createClient:async()=>({
    rpc:mock.result,
    from:()=>({ select:()=>({
      limit:mock.result, in:mock.result,
      eq:()=>({order:mock.result, maybeSingle:mock.result}),
    }) }),
  }),
}));
vi.mock("@supabase/ssr",()=>({createServerClient:()=>({auth:{getUser:mock.user}})}));
afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();mock.result.mockReset();mock.user.mockReset();});
const request = () => new NextRequest("http://localhost/browse/invalid-id");

describe("safe DB and auth failures",()=>{
  it("reports failed reads separately and logs no raw values",async()=>{
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL","http://localhost");
    const log=vi.spyOn(console,"error").mockImplementation(()=>{});
    const error={code:"PGRST001",message:"private@example.test",details:"private detail"};
    mock.result.mockResolvedValue({data:null,error});
    expect(await readCategories()).toBeNull();
    expect(await getPlatformImpact()).toBeNull();
    expect(await getListingCoords(["id"])).toBeNull();
    await expect(getListing("00000000-0000-4000-8000-000000000001")).rejects.toThrow("temporarily unavailable");
    const health=await GET(new Request("http://localhost/healthz"));
    expect(health.status).toBe(503);
    expect(await health.json()).toEqual({ok:false,db:"error"});
    mock.user.mockRejectedValueOnce(new Error("private auth token"));
    expect((await updateSession(request())).user).toBeNull();
    expect(log).toHaveBeenCalledTimes(6);
    for (const [line] of log.mock.calls) {
      expect(JSON.parse(line)).toMatchObject({level:"error",event:expect.any(String)});
      expect(line).not.toContain("private");
    }
  });
  it("preserves legitimate empty results and measured zeros",async()=>{
    mock.result.mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({
      data:[{total_co2e_kg:0,completed_items:0,farmers:0,buyers:0}],error:null,
    });
    expect(await readCategories()).toEqual([]);
    expect(await getPlatformImpact()).toEqual({totalCo2e:0,completedItems:0,farmers:0,buyers:0});
  });
  it("returns 404 before starting auth or streaming",async()=>{
    const res=await middleware(request());
    expect(res.status).toBe(404);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(mock.user).not.toHaveBeenCalled();
  });
});
