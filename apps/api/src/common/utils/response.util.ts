import { HttpStatusCodes } from '@/common/enums/http-status-codes.enum.js';

export const TResponse = (
  code: HttpStatusCodes,
  success: boolean,
  message: string,
  data?: any,
) => ({
  code,
  result: {
    success,
    message,
    data,
  },
});
