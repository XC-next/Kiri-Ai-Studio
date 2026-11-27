const { z } = require('zod');
const { env } = require('../config/environment');

const uploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive().max(env.maxFileSizeBytes),
}).superRefine((value, context) => {
  if (env.allowedFileMimeTypes.length > 0 && !env.allowedFileMimeTypes.includes(value.contentType)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['contentType'],
      message: `File type is not allowed. Allowed types: ${env.allowedFileMimeTypes.join(', ')}`,
    });
  }
});

module.exports = { uploadRequestSchema };
