const { z } = require('zod');

const commentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

module.exports = { commentSchema };
