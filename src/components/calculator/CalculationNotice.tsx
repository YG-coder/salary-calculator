export default function CalculationNotice({ isStale, basisChanged = false }: { isStale: boolean; basisChanged?: boolean }) {
  return isStale ? (
    <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      {basisChanged ? '적용 기준이 바뀌었습니다. 다시 계산해 주세요.' : '입력 조건이 변경되었습니다. 다시 계산해 주세요.'}
    </p>
  ) : null
}
