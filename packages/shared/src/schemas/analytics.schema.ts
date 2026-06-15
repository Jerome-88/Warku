import { z } from 'zod'

export const AnalyticsSummaryQuerySchema = z.object({
  from: z.string().date(),
  to: z.string().date(),
})

export const AnalyticsTrendsQuerySchema = z.object({
  period: z.enum(['day', 'week', 'month']).default('day'),
  from: z.string().date(),
  to: z.string().date(),
})

export const AnalyticsHeatmapQuerySchema = z.object({
  weeks: z.coerce.number().int().min(1).max(52).default(4),
})

export const CreateExpenseSchema = z.object({
  category: z.enum(['ELECTRICITY', 'RENT', 'SALARY', 'PACKAGING', 'TRANSPORT', 'OTHER']),
  description: z.string().min(1),
  amount: z.number().positive(),
  expenseDate: z.string().date(),
  receiptUrl: z.string().url().optional().nullable(),
})

export type AnalyticsSummaryQuery = z.infer<typeof AnalyticsSummaryQuerySchema>
export type CreateExpenseInput = z.infer<typeof CreateExpenseSchema>
