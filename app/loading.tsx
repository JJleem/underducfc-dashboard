import { FeedSkeleton, SHIMMER, SOFT_SHIMMER } from "./components/home/FeedSkeleton";

export default function Loading() {
  return (
    <div
      className="boot-skeleton mx-auto min-h-dvh max-w-md bg-gray-50 text-gray-900 dark:bg-background dark:text-zinc-100"
      aria-label="홈을 불러오는 중"
      aria-busy="true"
    >
      {/* 앱 헤더는 실제 높이를 그대로 유지한다. */}
      <header className="sticky top-0 z-50 flex items-center justify-between gap-1 border-b border-gray-200/70 bg-white px-4 safe-header-py-35 dark:border-white/[0.06] dark:bg-background">
        <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[15px] font-extrabold uppercase tracking-tight text-gray-900 min-[360px]:gap-1.5 dark:text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--ud-primary)]" />
          UNDERDUCK
        </span>
        {/* 실제 헤더(AppHeader)처럼 좁은 폭에선 계정 칩이 아바타만 남는다 */}
        <div className="flex shrink-0 items-center gap-1 min-[360px]:gap-1.5">
          <span className="h-8 w-8 rounded-full bg-[var(--ud-primary)]/10 skeleton-shimmer" />
          <span className={`h-8 w-8 rounded-full min-[360px]:w-14 min-[390px]:w-[76px] ${SHIMMER}`} />
          <span className={`h-8 w-8 rounded-full ${SHIMMER}`} />
        </div>
      </header>

      <main>
        {/* 카드로 감싸지 않는 현재 홈 히어로의 골격 */}
        <section className="relative overflow-hidden px-4 pb-4 pt-5" aria-hidden>
          <div
            className="pointer-events-none absolute -right-8 -top-12 h-40 w-40 rounded-full bg-[var(--ud-primary)]"
            style={{ opacity: 0.12, filter: "blur(46px)" }}
          />
          <div className="relative">
            <div className="flex items-center justify-between">
              <div className="h-2.5 w-24 rounded bg-[var(--ud-primary)]/15 skeleton-shimmer" />
              <div className={`h-2.5 w-20 rounded ${SOFT_SHIMMER}`} />
            </div>
            <div className="mt-3 space-y-2">
              <div className={`h-7 w-48 rounded-md ${SHIMMER}`} />
              <div className={`h-7 w-40 rounded-md ${SHIMMER}`} />
            </div>
            <div className={`mt-4 h-3.5 w-32 rounded ${SHIMMER}`} />
            <div className={`mt-2 h-2.5 w-44 rounded ${SOFT_SHIMMER}`} />
            <div className={`mt-4 h-[8px] w-full rounded-full ${SOFT_SHIMMER}`} />
            <div className="mt-2 flex gap-3">
              <div className="h-2.5 w-14 rounded bg-[var(--ud-primary)]/15 skeleton-shimmer" />
              <div className="h-2.5 w-14 rounded bg-amber-400/15 skeleton-shimmer" />
              <div className={`h-2.5 w-14 rounded ${SOFT_SHIMMER}`} />
            </div>
          </div>
        </section>

        {/* 한 줄 공지 */}
        <div className="mx-4 mt-3 flex items-center gap-2 border-y border-gray-200 py-3 dark:border-white/[0.08]" aria-hidden>
          <div className={`h-3.5 w-3.5 shrink-0 rounded ${SHIMMER}`} />
          <div className={`h-3 flex-1 rounded ${SHIMMER}`} />
          <div className={`h-2.5 w-14 rounded ${SOFT_SHIMMER}`} />
        </div>

        <section className="pb-24 pt-2">
          <FeedSkeleton goals />
          <FeedSkeleton />
        </section>
      </main>
    </div>
  );
}
