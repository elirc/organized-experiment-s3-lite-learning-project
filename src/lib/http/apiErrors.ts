/*
 * What this file does: Defines typed application errors so routes, services, and tests share one failure vocabulary.
 * What calls it: Validation helpers, auth guards, repositories, services, and route handlers.
 * What it calls: No internal modules.
 * One thing a junior engineer would likely get wrong: Throwing generic Error everywhere and losing the ability to map failures to safe HTTP statuses.
 */

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code: string
  ) {
    super(message);
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, message, "VALIDATION_ERROR");
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication required") {
    super(401, message, "AUTHENTICATION_REQUIRED");
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(403, message, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(404, message, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, message, "CONFLICT");
  }
}

export class StorageError extends AppError {
  constructor(message: string) {
    super(500, message, "STORAGE_ERROR");
  }
}

export function toErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: {
        error: error.code,
        message: error.message
      }
    };
  }

  return {
    statusCode: 500,
    body: {
      error: "INTERNAL_SERVER_ERROR",
      message: "Unexpected server error"
    }
  };
}
