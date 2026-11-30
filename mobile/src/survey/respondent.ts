import { z } from 'zod';

/** Indian 10-digit mobile (PROJECT_CONTEXT decision 16). */
export const MOBILE_REGEX = /^[6-9]\d{9}$/;

export const respondentSchema = z.object({
  name: z.string().trim().min(1, "Enter the respondent's name"),
  mobile: z.string().regex(MOBILE_REGEX, 'Enter a valid 10-digit mobile number'),
  consent: z.boolean().refine((v) => v, 'Respondent must agree to take part'),
});
export type RespondentForm = z.infer<typeof respondentSchema>;
