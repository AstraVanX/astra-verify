import type { Browser, Page } from 'playwright'

export interface SwitchOptions {
  /** CSS selector for a single stable reading position. */
  anchor: string
  /** Optional CSS selector of a nested scroller. */
  container?: string
  result: string
  expectedText: string
  tolerance?: number
  settleMs?: number
  maxGapMs?: number
  minFrames?: number
  requireChange?: boolean
  trace?: boolean
}
export interface Axis {
  /** Largest absolute offset relative to the initial sample, in CSS pixels. */
  peak: number
  /** Time to first peak since sampling began. */
  atMs: number
  /** Signed displacement at the final sample. */
  end: number
}
type Track = { x: Axis, y: Axis }
type Sources<T> = { anchor: T, page: T, container?: T }
export type Sample = Sources<[number, number]> & { ms: number }
export interface SwitchReport {
  status: 'pass' | 'fail' | 'inconclusive'
  tracks: Sources<Track>
  frames: number
  maxGapMs: number
  elapsedMs: number
  issues: string[]
  problems: string[]
  result: { count: number, visible: boolean, matches: boolean, initiallyMatched: boolean }
  anchorVisible: boolean
  samples?: Sample[]
  limits: { tolerance: number, settleMs: number, minFrames: number, maxGapMs: number }
}
export class SwitchError extends Error {
  constructor(report: SwitchReport)
  report: SwitchReport
}
type Action = () => unknown | Promise<unknown>
export function observeSwitch(page: Page, options: SwitchOptions, action: Action): Promise<SwitchReport>
export function expectStableSwitch(page: Page, options: SwitchOptions, action: Action): Promise<SwitchReport>
export interface OfflineReport {
  ok: boolean
  ready: boolean
  brokenImages: number
  blocked: Record<string, number>
  changedDocument: boolean
  pageErrors: number
  popups: number
  dialogs: number
}
export function checkOffline(browser: Browser, html: string, options?: {
  ready?: string
  settleMs?: number
  exercise?: (page: Page) => unknown | Promise<unknown>
}): Promise<OfflineReport>
export function compareDelivery(expected: Uint8Array, received: Uint8Array, options?: {
  status?: number
  expectedType?: string
  contentType?: string
}): { ok: boolean, problems: string[], expectedHash: string, receivedHash: string }
