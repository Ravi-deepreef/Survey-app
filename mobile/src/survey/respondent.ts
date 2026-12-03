import { z } from 'zod';

// Messages are i18n keys (strings/app.ts); the screen translates them with t().

/** Indian 10-digit mobile (PROJECT_CONTEXT decision 16). */
export const MOBILE_REGEX = /^[6-9]\d{9}$/;

export const respondentSchema = z.object({
  name: z.string().trim().min(1, 'respondent.errors.name'),
  mobile: z.string().regex(MOBILE_REGEX, 'respondent.errors.mobile'),
  consent: z.boolean().refine((v) => v, 'respondent.errors.consent'),
});
export type RespondentForm = z.infer<typeof respondentSchema>;
