// 방문 기록 한 줄을 백엔드로 넘긴다. 화면에 쓰이지 않고 운영자가 DB 에서 직접 본다.
// 로그인 안 한 요청은 조용히 버린다. 기록 실패가 앱 동작을 막으면 안 되므로 항상 204.

import { NextRequest } from "next/server";
import { auth } from "@/auth";
import { udPost } from "@/app/lib/underduck";

const KINDS = new Set(["open", "view", "resume"]);
const PUSH = new Set(["granted", "denied", "default", "unsupported"]);

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const user = session?.user as { kakaoId?: string } | undefined;
    const b = await req.json().catch(() => null);
    if (user?.kakaoId && b && KINDS.has(b.kind) && typeof b.path === "string" && b.path.startsWith("/")) {
      await udPost("/api/underduck/visits", {
        kind: b.kind,
        path: b.path.slice(0, 300),
        standalone: typeof b.standalone === "boolean" ? b.standalone : null,
        push: PUSH.has(b.push) ? b.push : null,
      });
    }
  } catch {
    /* 기록은 버려도 된다 */
  }
  return new Response(null, { status: 204 });
}
