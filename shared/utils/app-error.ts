/**
 * T007: Define shared error/result types
 *
 * Provides standardized error handling across the application.
 * Used by all services and view models to return consistent errors.
 */

export type AppErrorCode =
  // Text generation
  | "MODEL_NOT_LOADED"
  | "LOAD_FAILED"
  | "INVALID_CONFIG"
  | "MESSAGE_TOO_LONG"
  | "EMPTY_RESPONSE"
  // Tools
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "CAPTCHA"
  | "BLOCKED"
  | "SIZE_LIMIT"
  | "PARSE_ERROR"
  | "INVALID_URL"
  | "DISABLED"
  | "UNAVAILABLE"
  | "EXECUTION_FAILED"
  | "USER_DECLINED"
  // Shared
  | "NOT_READY"
  | "EMPTY"
  | "INSUFFICIENT_MEMORY"
  | "GENERATION_FAILED"
  | "VALIDATION_ERROR"
  | "LOCAL_GENERATION_UNAVAILABLE"
  | "RETRY_QUEUE_ERROR"
  | "SECURITY_LOCK_REQUIRED"
  | "NOT_FOUND"
  | "STORAGE_ERROR"
  | "UNKNOWN_ERROR"
  | "ABORTED"
  | "BUSY"
  | "FILE_NOT_FOUND"
  | "ALREADY_ACTIVE"
  | "PERMISSION_DENIED"
  | "OUT_OF_MEMORY";

export interface AppError {
  code: AppErrorCode;
  message: string;
  details?: Record<string, unknown>;
  cause?: unknown;
}

export type Result<T> =
  { success: true; data: T } | { success: false; error: AppError };

/**
 * Utility to create a successful result
 */
export const ok = <T>(data: T): Result<T> => ({
  success: true,
  data,
});

/**
 * Utility to create a failed result
 */
export const err = <T>(error: AppError): Result<T> => ({
  success: false,
  error,
});

/** Short form of `err(createError(...))` for errors without details. */
export const fail = (
  code: AppErrorCode,
  message: string,
  cause?: unknown,
): Result<never> => err({ code, message, cause });

/**
 * Utility to create an AppError
 */
export const createError = (
  code: AppErrorCode,
  message: string,
  details?: Record<string, unknown>,
  cause?: unknown,
): AppError => ({
  code,
  message,
  details,
  cause,
});

/**
 * Type guard to check if result is successful
 */
export const isSuccess = <T>(
  result: Result<T>,
): result is { success: true; data: T } => {
  return result.success;
};

/**
 * Type guard to check if result failed
 */
export const isFailed = <T>(
  result: Result<T>,
): result is { success: false; error: AppError } => {
  return !result.success;
};

/**
 * Extract data from result or throw error
 */
export const unwrapOrThrow = <T>(result: Result<T>): T => {
  if (isSuccess(result)) {
    return result.data;
  }
  throw new Error(`${result.error.code}: ${result.error.message}`);
};
