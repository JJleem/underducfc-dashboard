// scripts/gen-video-previews.mts
//
// 홈 "경기 영상" 카드의 미리보기 클립(8초, 무음)과 그 첫 프레임 포스터를 만든다.
//
//   npm run gen:video-previews            # 없는 것만
//   npm run gen:video-previews -- --force # 전부 다시
//
// app/lib/match-videos.ts 에서 preview 가 적힌 경기만 대상이다.
//   preview: { quarter: 2, at: "7:23" }  → 2쿼터 영상 7분 23초부터 8초
// 결과: public/videos/previews/<matchId>.mp4 · <matchId>.jpg
//
// 포스터는 클립의 **첫 프레임**이다. 카드에 멈춰 있던 그림이 그대로 움직이기 시작하게 하려고
// 유튜브 썸네일 대신 이걸 쓴다.
//
// 필요한 것: yt-dlp, ffmpeg (PATH). 원본은 저화질(480p 이하)로 임시 폴더에 받아 두고 재사용한다.
// ⚠️ 이 환경의 정적 ffmpeg 는 https 주소를 직접 열면 죽는다 — 그래서 파일로 받은 뒤 자른다.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MATCH_VIDEOS } from "../app/lib/match-videos.ts";

const CLIP_SECONDS = 8;
const OUT_DIR = join(process.cwd(), "public", "videos", "previews");
const CACHE_DIR = join(tmpdir(), "ud-video-previews");
const force = process.argv.includes("--force");

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(CACHE_DIR, { recursive: true });

// 다른 카드와 밝기를 맞춘다(평균 밝기 135~155 정도). 감마만 내리면 색이 빠져 보여 대비·채도를 살짝 올린다.
const tone = (gamma?: number) => (gamma ? `eq=gamma=${gamma}:contrast=1.05:saturation=1.1,` : "");
const toSeconds = (at: string) => at.split(":").reduce((s, part) => s * 60 + Number(part), 0);

function source(videoId: string): string {
  const file = join(CACHE_DIR, `${videoId}.mp4`);
  if (existsSync(file)) return file;
  console.log(`  받는 중: ${videoId} (480p 이하, 영상만)`);
  execFileSync(
    "yt-dlp",
    [
      "--no-update", "-q", "--no-warnings",
      "-f", "bv*[height<=480][ext=mp4]/bv*[height<=480]",
      "-o", file,
      `https://www.youtube.com/watch?v=${videoId}`,
    ],
    { stdio: "inherit" },
  );
  return file;
}

let made = 0;
for (const set of MATCH_VIDEOS) {
  if (!set.preview) continue;
  const clip = join(OUT_DIR, `${set.matchId}.mp4`);
  const poster = join(OUT_DIR, `${set.matchId}.jpg`);
  if (!force && existsSync(clip) && existsSync(poster)) continue;

  const video = set.videos.find((v) => v.quarter === set.preview!.quarter);
  if (!video) {
    console.warn(`경기 ${set.matchId}: ${set.preview.quarter}쿼터 영상이 목록에 없어 건너뜀`);
    continue;
  }
  console.log(`경기 ${set.matchId} (${set.channel}) ${set.preview.quarter}Q ${set.preview.at}`);
  const src = source(video.id);

  // 클립: 무음, 가로 640, 30fps, 빠른 시작(faststart). 카드 폭(약 300pt × 2~3배)에 충분하다.
  execFileSync("ffmpeg", [
    "-loglevel", "error", "-y",
    "-ss", String(toSeconds(set.preview.at)),
    "-i", src,
    "-t", String(CLIP_SECONDS),
    "-an",
    "-vf", tone(set.preview.gamma) + "scale=640:-2,fps=30",
    "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p",
    "-crf", "27", "-preset", "slow",
    "-movflags", "+faststart",
    clip,
  ]);
  // 포스터: 방금 만든 클립의 첫 프레임 — 클립과 정확히 같은 그림이어야 이어 보인다.
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", clip, "-frames:v", "1", "-q:v", "4", poster]);

  const kb = (f: string) => Math.round(statSync(f).size / 1024);
  console.log(`  → ${set.matchId}.mp4 ${kb(clip)}KB · ${set.matchId}.jpg ${kb(poster)}KB`);
  made++;
}
console.log(made ? `${made}개 만들었어요.` : "새로 만들 클립이 없어요.");
