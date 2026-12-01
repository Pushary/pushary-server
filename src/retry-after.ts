export const parseRetryAfterMs = (header: string | null | undefined, nowMs: number): number | undefined => {
  const value = header?.trim()
  if (!value) return undefined
  if (/^\d+$/.test(value)) return Number(value) * 1_000
  const retryAtMs = Date.parse(value)
  return Number.isNaN(retryAtMs) ? undefined : Math.max(0, retryAtMs - nowMs)
}
