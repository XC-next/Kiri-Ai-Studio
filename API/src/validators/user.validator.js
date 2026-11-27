const { z } = require('zod');

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(500).optional(),
});

module.exports = { updateUserSchema };
