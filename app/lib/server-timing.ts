// app/lib/server-timing.ts
//
// 서버 렌더가 어디서 시간을 쓰는지 Vercel 로그에 한 줄로 남긴다(임시 측정용).
// 로그에서 "[timing]" 으로 거르면 된다.
//
//   [timing] home cold=1 up=0s total=812ms matches=40 attendance=35 … data@95 badges@120
//
// - cold=1   : 이 서버 인스턴스가 받은 첫 요청(= 방금 깨어남). 깨어나는 시간 자체는
//              함수 밖이라 여기 안 잡히고, cold 인 요청이 유독 느린지로 본다.
// - up       : 인스턴스가 뜬 지 얼마나 됐나.
// - 이름=ms  : 각 읽기가 걸린 시간(동시에 돈다).
// - 이름@ms  : 요청 시작부터 그 단계가 끝난 시각.

const bootAt = Date.now();
let requests = 0;

export function serverTimer(page: string) {
  const t0 = performance.now();
  const cold = requests++ === 0;
  const parts: string[] = [];
  const ms = (from: number) => Math.round(performance.now() - from);

  return {
    track<T>(name: string, p: Promise<T>): Promise<T> {
      const start = performance.now();
      return p.finally(() => parts.push(`${name}=${ms(start)}`));
    },
    mark(name: string) {
      parts.push(`${name}@${ms(t0)}`);
    },
    done() {
      const up = Math.round((Date.now() - bootAt) / 1000);
      console.log(`[timing] ${page} cold=${cold ? 1 : 0} up=${up}s total=${ms(t0)}ms ${parts.join(" ")}`);
    },
  };
}
