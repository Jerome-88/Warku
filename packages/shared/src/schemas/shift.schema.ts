import { z } from 'zod'

export const OpenShiftSchema = z.object({
  openingCash: z.number().min(0),
})

export const CloseShiftSchema = z.object({
  closingCashCounted: z.number().min(0),
})

export type OpenShiftInput = z.infer<typeof OpenShiftSchema>
export type CloseShiftInput = z.infer<typeof CloseShiftSchema>
