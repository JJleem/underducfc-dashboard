import { after, NextRequest, NextResponse } from "next/server";
import { revalidateAppData, UD_TAG } from "@/app/lib/cache";
import { revalidatePath } from "next/cache";
import { claimLineupNotice, writeLineup } from "../../lib/sheets-write";
import { sendPushTo } from "../../lib/send-push";

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

/**
 * 1Q~4Q 가 처음 다 채워진 순간, 그 경기 "참석" 투표자에게만 라인업 알림을 보낸다(경기당 한 번).
 * 판정과 '보냄' 표시는 백엔드가 한 번에 한다(동시에 저장해도 한 번만 나간다).
 * 알림이 실패해도 라인업 저장은 성공이다 — 응답을 막지 않고, 발송은 응답 뒤(after)에 한다.
 */
async function notifyLineupIfComplete(matchId: number) {
  try {
    const claim = await claimLineupNotice(matchId);
    if (!claim.claimed || claim.subscriptions.length === 0) return;
    const [, m, d] = (claim.match?.date || "").split("-").map(Number);
    const day = new Date(`${claim.match?.date}T00:00:00+09:00`).getDay();
    const when = m && d ? `${m}/${d}(${WEEKDAY[day]}) ` : "";
    const subs = claim.subscriptions;
    after(() =>
      sendPushTo(subs, {
        title: "라인업이 나왔어요",
        body: `${when}vs ${claim.match?.opponent || "상대 미정"} — 내 쿼터와 포지션을 확인해 보세요.`,
        url: `/matches/${matchId}#lineup`,
      }),
    );
  } catch (e) {
    console.error("[lineup] 라인업 알림 판정 실패:", e);
  }
}
import { requireAdmin } from "@/app/lib/admin";

export async function POST(request: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const body = await request.json();
    const { matchId, quarter, formation, players, subs, substitutions, positions, tactic, instructions } = body;

    if (matchId === undefined || !quarter || !formation) {
      return NextResponse.json({ error: "필수 필드 누락" }, { status: 400 });
    }

    await writeLineup({
      matchId,
      quarter,
      formation,
      players: players || [],
      subs: subs || [],
      substitutions: substitutions || [],
      positions: positions || "",
      tactic: tactic || "",
      instructions: instructions || "",
    });

    revalidatePath(`/matches/${matchId}`);
    revalidatePath("/");

    revalidateAppData(UD_TAG.lineup, UD_TAG.titles);
    await notifyLineupIfComplete(Number(matchId));
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
