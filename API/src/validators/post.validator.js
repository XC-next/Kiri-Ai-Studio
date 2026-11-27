const { z } = require('zod');

const postSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.string().trim().min(1).max(10000),
});

module.exports = { postSchema };
