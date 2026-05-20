const COORD_KEYS = /"(lat|lng|latitude|longitude)"\s*:/i

/** 开发期断言：信令 JSON 不得携带坐标字段 */
export function auditSignalPayload(msg: unknown): boolean {
  const raw = JSON.stringify(msg)
  if (COORD_KEYS.test(raw)) {
    console.error('[audit] 信令含坐标字段，违反 P2P 约束', msg)
    return false
  }
  return true
}
