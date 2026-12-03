// 홈 피드 카드 하나 자리의 스켈레톤. 앱 첫 로딩(app/loading.tsx)과
// 홈 피드가 히어로보다 늦게 그려지는 동안(NewHome)의 자리 표시가 같이 쓴다.

export const SHIMMER = "skeleton-shimmer bg-gray-200 dark:bg-white/[0.08]";
export const SOFT_SHIMMER = "skeleton-shimmer bg-gray-100 dark:bg-white/[0.055]";

export function FeedSkeleton({ goals = false }: { goals?: boolean }) {
  return (
    <article className="pb-8" aria-hidden>
      {/* 실제 피드의 상대팀 헤더 */}
      <div className="flex items-center gap-2.5 px-4 py-3">
        <span className={`h-8 w-8 shrink-0 rounded-full ${SHIMMER}`} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className={`h-3.5 w-28 rounded ${SHIMMER}`} />
          <div className={`h-2.5 w-36 rounded ${SOFT_SHIMMER}`} />
        </div>
      </div>

      {/* 사진 또는 사진 없는 결과 비주얼과 같은 정사각형 자리 */}
      <div className={`aspect-square w-full ${SHIMMER}`} />

      {/* 댓글 · 명단 · 라인업 · 사진 추가 · 공유 */}
      <div className="flex items-start gap-1 px-4 pt-3.5">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="flex w-11 flex-col items-center gap-1">
            <div className={`h-5 w-5 rounded-md ${SHIMMER}`} />
            <div className={`h-2 w-6 rounded ${SOFT_SHIMMER}`} />
          </div>
        ))}
        <div className="ml-auto flex w-11 flex-col items-center gap-1">
          <div className={`h-5 w-5 rounded-md ${SHIMMER}`} />
          <div className={`h-2 w-5 rounded ${SOFT_SHIMMER}`} />
        </div>
      </div>

      {/* 경기 결과와 득점 기록 */}
      <div className="px-4 pt-3">
        <div className="border-y border-gray-100 dark:border-white/[0.06]">
          <div className="flex min-h-10 items-center gap-2 py-2.5">
            <div className={`h-2.5 w-[68px] rounded ${SOFT_SHIMMER}`} />
            <div className={`h-4 w-14 rounded ${SHIMMER}`} />
            <div className={`ml-auto h-3 w-7 rounded ${SOFT_SHIMMER}`} />
          </div>
          {goals && (
            <div className="flex items-start gap-2 border-t border-gray-100 py-2.5 dark:border-white/[0.06]">
              <div className={`h-2.5 w-[68px] rounded ${SOFT_SHIMMER}`} />
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between">
                  <div className={`h-3 w-20 rounded ${SHIMMER}`} />
                  <div className={`h-2.5 w-16 rounded ${SOFT_SHIMMER}`} />
                </div>
                <div className="flex items-center justify-between">
                  <div className={`h-3 w-16 rounded ${SHIMMER}`} />
                  <div className={`h-2.5 w-20 rounded ${SOFT_SHIMMER}`} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* MOM · 주목 포인트의 옅은 핑크 후일담 영역 */}
        <div className="-mx-4 bg-gradient-to-r from-[var(--ud-primary)]/[0.07] via-[var(--ud-primary)]/[0.025] to-transparent px-4 dark:from-[var(--ud-primary)]/[0.12] dark:via-[var(--ud-primary)]/[0.045]">
          {[0, 1].map((item) => (
            <div
              key={item}
              className={`flex min-h-10 items-center gap-2 py-2.5 ${
                item ? "border-t border-[var(--ud-primary)]/15" : ""
              }`}
            >
              <div className="h-2.5 w-[68px] rounded bg-[var(--ud-primary)]/15 skeleton-shimmer dark:bg-[var(--ud-primary)]/10" />
              <div className={`h-3 flex-1 rounded ${SOFT_SHIMMER}`} />
              <div className={`h-3 w-9 rounded ${SOFT_SHIMMER}`} />
            </div>
          ))}
        </div>

        {/* 댓글 미리보기 두 줄 */}
        <div className="mt-3 space-y-2.5">
          <div className={`h-3 w-24 rounded ${SOFT_SHIMMER}`} />
          {[0, 1].map((item) => (
            <div key={item} className="flex items-center gap-2">
              <div className={`h-3 w-14 rounded ${SHIMMER}`} />
              <div className={`h-3 ${item ? "w-36" : "w-48"} rounded ${SOFT_SHIMMER}`} />
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
