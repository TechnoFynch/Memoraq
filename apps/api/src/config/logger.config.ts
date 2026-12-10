import * as winston from 'winston';

export const loggerConfig: winston.LoggerOptions = {
  level: 'debug',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.colorize(),
    winston.format.printf(({ timestamp, level, message, context }) => {
      return `${timestamp} [${context ?? 'Application'}] ${level}: ${message}`;
    }),
  ),
  transports: [new winston.transports.Console()],
};
