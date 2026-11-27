const sendSuccess = (res, data, options = {}) => {
  const { statusCode = 200, message = 'Success' } = options;
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

const sendCreated = (res, data, message = 'Created successfully') => (
  sendSuccess(res, data, { statusCode: 201, message })
);

module.exports = { sendSuccess, sendCreated };
