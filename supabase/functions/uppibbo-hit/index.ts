// 로그인 없이 운영한다. 점수 등록은 서버가 발급한 일회용 도전 번호로만 허용한다.
const gameOrigin = "https://guild-board-gamma.vercel.app";
const origins = new Set([gameOrigin, "https://jayyyyyho.github.io"]);
const rosterAddress = "https://jayyyyyho.github.io/uppibbo-guild-board/data.json";
let roster = new Map<string, string>();
let refreshAt = 0;

async function guildFor(nickname: string) {
  if (Date.now() >= refreshAt) {
    const reply = await fetch(rosterAddress, {
      redirect: "error", signal: AbortSignal.timeout(5000), headers: {"Cache-Control": "no-cache"},
    });
    if (!reply.ok) throw new Error("roster");
    const {mem} = await reply.json();
    const list = new Map<string, string>();
    for (const {n, g} of mem) {
      if (typeof n !== "string" || !["우화", "삐약단", "보라"].includes(g) || list.has(n)) {
        throw new Error("roster");
      }
      list.set(n, g);
    }
    if (!list.size) throw new Error("roster");
    roster = list;
    refreshAt = Date.now() + 60000;
  }
  return roster.get(nickname);
}

async function call(op: string, payload: Record<string, unknown>) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
  const apiKey = key || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !apiKey) throw new Error("config");
  const headers = new Headers({"Content-Type":"application/json", apikey:apiKey});
  if (!key) headers.set("Authorization", "Bearer " + apiKey);
  const response = await fetch(url + "/rest/v1/rpc/uppibbo_hit", {
    method:"POST", headers, body:JSON.stringify({op, payload}),
    redirect:"error", signal:AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error("database");
  return response.json();
}

Deno.serve(async (req) => {
  const at = Date.now();
  const origin = req.headers.get("Origin");
  if (!origin || !origins.has(origin)) return new Response(null, {status:403});
  const headers = {
    "Access-Control-Allow-Origin":origin,
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type",
    "Access-Control-Max-Age":"600",
    "Vary":"Origin",
    "Cache-Control":"no-store",
  };
  const send = (data: unknown, status = 200) => Response.json(data, {status, headers});
  if (req.method === "OPTIONS") return new Response(null, {status:204, headers});
  const op = new URL(req.url).pathname.split("/").pop();
  if (req.method !== "POST" || !op || !["register","start","finish","ranking"].includes(op)) {
    return send({error:"operation"}, 404);
  }
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      Number(req.headers.get("content-length")) > 1024) return send({error:"format"}, 400);
  const data = await req.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) return send({error:"format"}, 400);
  const {n, goal, ms, run, browser, monday} = data;
  // Pages와 운영 주소는 저장 공간이 다르므로 랭킹 등록과 도전은 운영 주소로 통일한다.
  if (op !== "ranking") {
    if (origin !== gameOrigin) return send({error:"origin"}, 403);
    if (typeof browser !== "string" || !/^[0-9a-f]{32}$/.test(browser)) return send({error:"browser"}, 400);
  }
  if (!(op === "ranking" && n == null) && (typeof n !== "string" || !n || n.length > 40)) {
    return send({error:"roster"}, 400);
  }
  try {
    let input: Record<string, unknown> = {n};
    if (op === "register") {
      if (!Number.isSafeInteger(monday)) return send({error:"week"}, 400);
      if (!await guildFor(n)) return send({error:"roster"}, 400);
      input = {n, browser, monday};
    } else if (op === "start") {
      if (!Number.isInteger(goal) || goal < 3000 || goal > 5990 || goal % 10) return send({error:"goal"}, 400);
      const g = await guildFor(n);
      if (!g) return send({error:"roster"}, 400);
      input = {n, g, goal, at, browser};
    } else if (op === "finish") {
      if (typeof run !== "string" || !/^[0-9a-f]{32}$/.test(run)) return send({error:"round"}, 409);
      if (!Number.isInteger(ms) || ms < 0 || ms > 10000) return send({error:"elapsed"}, 400);
      input = {n, run, ms, at, browser};
    }
    const result = await call(op, input);
    return send(result, result.error === "busy" ? 429 : result.error ? 409 : 200);
  } catch {
    return send({error:"unavailable"}, 503);
  }
});
