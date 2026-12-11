import type { AskImageReference, DecisionRequestOptions, RequestFn } from '../types'
import { uploadLabeledMedia } from '../media-upload'

const ASK_IMAGE_RESERVATION_PATH = '/ask/images'

export interface AskImagesResource {
  readonly upload: (file: Blob, label: string, options?: DecisionRequestOptions) => Promise<AskImageReference>
}

export const createAskImagesResource = (request: RequestFn): AskImagesResource => Object.freeze({
  upload: (file: Blob, label: string, options?: DecisionRequestOptions) =>
    uploadLabeledMedia(request, { reservationPath: ASK_IMAGE_RESERVATION_PATH, file, label, options }),
})
