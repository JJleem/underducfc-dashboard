import { NextRequest, NextResponse } from "next/server";
import { revalidateAppData } from "@/app/lib/cache";
import { updateNotice } from "@/app/lib/sheets-write";
import { sendPushToAll } from "@/app/lib/send-push";
import { requireAdmin } from "@/app/lib/admin";

export async function PUT(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await req.json();
    const { date, title, content, important, location } = body;
    if (!title || !content) {
      return NextResponse.json({ error: "제목과 내용은 필수입니다." }, { status: 400 });
    }
    await updateNotice({
      date: date || new Date().toISOString().slice(0, 10),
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
