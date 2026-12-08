// 경기 영상 골 장면 표시. 읽기·쓰기 모두 로그인 회원. 지우기 권한(본인·운영진)은 백엔드가 신원 헤더로 본다.

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/app/lib/admin";
import { udDelete, udGet, udPost } from "@/app/lib/underduck";

export interface VideoMarkDTO {
  id: number;
  match_id: number;
  video_id: string;
  at_sec: number;
  scorer: string | null;
  mine: boolean;
}

const fail = (e: unknown) =>
  NextResponse.json({ error: e instanceof Error ? e.message : "알 수 없는 오류" }, { status: 500 });

export async function GET(req: NextRequest) {
  const denied = await requireUser();
  if (denied) return denied;
  const matchId = Number(req.nextUrl.searchParams.get("matchId"));
  if (!Number.isInteger(matchId) || matchId < 0) return NextResponse.json({ error: "matchId" }, { status: 400 });
  try {
    // mine 이 사람마다 달라서 신원을 붙이고 캐시하지 않는다.
    const marks = await udGet<VideoMarkDTO[]>(`/api/underduck/video-marks?match_id=${matchId}`, {
      cache: "no-store",
      withIdentity: true,
    });
    return NextResponse.json(marks);
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireUser();
  if (denied) return denied;
  try {
    const { matchId, videoId, atSec, scorer } = await req.json();
    const mark = await udPost<VideoMarkDTO>("/api/underduck/video-marks", {
      match_id: Number(matchId),
      video_id: String(videoId),
      at_sec: Math.max(0, Math.round(Number(atSec))),
      scorer: scorer ? String(scorer).slice(0, 50) : null,
    });
    return NextResponse.json(mark);
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest) {
  const denied = await requireUser();
  if (denied) return denied;
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id)) return NextResponse.json({ error: "id" }, { status: 400 });
  try {
    await udDelete(`/api/underduck/video-marks/${id}`);
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
