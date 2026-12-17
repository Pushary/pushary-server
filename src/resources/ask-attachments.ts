import type { AskAttachmentReference, DecisionRequestOptions, RequestFn } from '../types'
import { uploadLabeledMedia } from '../media-upload'

const ASK_ATTACHMENT_RESERVATION_PATH = '/ask/attachments'

export interface AskAttachmentsResource {
  readonly upload: (file: Blob, label: string, options?: DecisionRequestOptions) => Promise<AskAttachmentReference>
}

export const createAskAttachmentsResource = (request: RequestFn): AskAttachmentsResource => Object.freeze({
  upload: (file: Blob, label: string, options?: DecisionRequestOptions) =>
    uploadLabeledMedia(request, { reservationPath: ASK_ATTACHMENT_RESERVATION_PATH, file, label, options }),
})
