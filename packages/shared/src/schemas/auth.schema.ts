import { z } from 'zod'

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().optional(),
})

export const VerifyOwnerPinSchema = z.object({
  pin: z.string().length(6).regex(/^\d{6}$/),
})

export type LoginInput = z.infer<typeof LoginSchema>
export type VerifyOwnerPinInput = z.infer<typeof VerifyOwnerPinSchema>
