import { NextRequest, NextResponse } from "next/server";
import { revalidateAppData } from "@/app/lib/cache";
import { updateNotice } from "@/app/lib/sheets-write";
import { patchMatch, type MatchPatch } from "@/app/lib/matches-backend";
import { sendPushToAll } from "@/app/lib/send-push";
import { requireAdmin } from "@/app/lib/admin";

export async function PUT(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const { title, content, important, location, match } = body;
    if (!title || !content) {
      return NextResponse.json({ error: "제목과 내용은 필수입니다." }, { status: 400 });
    }
    // 공지와 함께 경기 일정도 고친다. 적힌 칸만 보낸다 — 참석자·득점·유형은 건드리지 않는다.
    // 공지보다 먼저 한다: 여기서 실패하면 알림이 나가기 전이라 다시 저장하면 된다.
    if (match) {
      if (!Number.isInteger(match.id) || match.id < 0) {
        return NextResponse.json({ error: "잘못된 경기 ID" }, { status: 400 });
      }
      const fields: MatchPatch = {};
      for (const key of ["time", "location", "opponent"] as const) {
        const value = typeof match[key] === "string" ? match[key].trim() : "";
        if (value) fields[key] = value;
      }
      if (Object.keys(fields).length > 0) await patchMatch(match.id, fields);
    }
    await updateNotice({
      // 공지 날짜는 올린 날(한국 시간)이다. 서버는 UTC 라 9시간을 더한다.
      date: new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10),
      title,
      content,
      important: !!important,
      location: location || "",
    });
    try {
      await sendPushToAll({
        title: important ? "📢 [중요] 새 공지사항이 등록됐어요" : "📢 새 공지사항이 등록됐어요",
        body: title,
        // 누르면 홈에서 헤더 소식 시트가 바로 열린다(HeaderNews 가 ?news=1 을 본다).
        url: "/?news=1",
      });
    } catch (e) {
      console.error("[push] notice 알림 실패:", e);
    }
    revalidateAppData();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
