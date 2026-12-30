import { z } from "zod"

export const AulosaConfigSchema = z.strictObject({
  baseUrl: z.string().default("https://transporteurbano.logrono.es/api/")
});

export type AulosaConfig = z.infer<typeof AulosaConfigSchema>;