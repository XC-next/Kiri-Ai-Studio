const { z } = require('zod');

const messageSchema = z.object({
  recipientId: z.string().uuid(),
  content: z.string().trim().min(1).max(5000),
});

module.exports = { messageSchema };
