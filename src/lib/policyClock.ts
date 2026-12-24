import { getPolicyPhase, msUntilNextPhase, type PolicyPhase } from './policyYear'

/** 절전·백그라운드로 타이머가 늦어질 수 있어 길어도 이 간격마다 시기를 다시 확인한다. */
const MAX_WAIT_MS = 30_000

/**
 * 한국시간 기준 시기가 바뀔 때 알려 준다. 페이지를 열어 둔 채 새해가 되거나, 탭으로 돌아오거나,
 * 예전에 만들어진 정적 페이지가 캐시에서 열려도 같은 함수로 현재 시기를 다시 읽는다.
 */
export function subscribePolicyPhase(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    clearTimeout(timer)
    const wait = msUntilNextPhase()
    if (wait !== null) timer = setTimeout(check, Math.min(wait, MAX_WAIT_MS))
  }
  const check = () => { onChange(); schedule() }
  const events = ['focus', 'pageshow', 'resume'] as const
  schedule()
  events.forEach(name => window.addEventListener(name, check))
  document.addEventListener('visibilitychange', check)
  return () => {
    clearTimeout(timer)
    events.forEach(name => window.removeEventListener(name, check))
    document.removeEventListener('visibilitychange', check)
  }
}

export const readPolicyPhase = (): PolicyPhase => getPolicyPhase()
