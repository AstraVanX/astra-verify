import { createHash } from 'node:crypto'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')

/** Compare build bytes with an existing response. Does not fetch or persist either input. */
export function compareDelivery(expected, received, options = {}) {
  if (!(expected instanceof Uint8Array) || !(received instanceof Uint8Array)) {
    throw new TypeError('Pass the original and received bytes as Uint8Array or Buffer')
  }
  const { status, expectedType, contentType } = options
  if (status !== undefined && (!Number.isInteger(status) || status < 100 || status > 599)) {
    throw new TypeError('Expected an HTTP status from 100 to 599')
  }
  const expectedHash = digest(expected)
  const receivedHash = digest(received)
  const problems = []
  if (expectedHash !== receivedHash) problems.push('different-bytes')
  if (status !== undefined && status !== 200) problems.push('unexpected-status')
  if (expectedType !== undefined) {
    if (typeof expectedType !== 'string' || !expectedType.includes('/')) throw new TypeError('Expected a MIME type')
    if (contentType?.split(';')[0].trim().toLowerCase() !== expectedType.trim().toLowerCase()) {
      problems.push('wrong-content-type')
    }
  }
  return { ok: !problems.length, problems, expectedHash, receivedHash }
}
