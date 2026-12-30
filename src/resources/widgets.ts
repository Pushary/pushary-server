import type { CreateWidgetSession, RequestFn, WidgetSession } from '../types'

export interface WidgetsResource {
  readonly createSession: (data: CreateWidgetSession) => Promise<WidgetSession>
}

export const createWidgetsResource = (request: RequestFn): WidgetsResource =>
  Object.freeze({
    createSession: (data: CreateWidgetSession) => request<WidgetSession>('POST', '/widget-sessions', data),
  })
