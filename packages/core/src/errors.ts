// Error hierarchy for @vellix/core.

export class VellixError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VellixError";
  }
}

export class ParseError extends VellixError {
  constructor(message: string) {
    super(message);
    this.name = "ParseError";
  }
}

export class OperationError extends VellixError {
  constructor(message: string) {
    super(message);
    this.name = "OperationError";
  }
}

export class ValidationFailedError extends VellixError {
  constructor(message: string) {
    super(message);
    this.name = "ValidationFailedError";
  }
}
