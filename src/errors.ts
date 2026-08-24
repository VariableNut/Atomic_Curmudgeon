export class CliError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode: number) {
    super(message);
    this.name = "CliError";
    this.exitCode = exitCode;
  }
}

export class UsageError extends CliError {
  constructor(message: string) {
    super(message, 1);
    this.name = "UsageError";
  }
}

export class ConfigError extends CliError {
  constructor(message: string) {
    super(message, 2);
    this.name = "ConfigError";
  }
}

export class ApiError extends CliError {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message, 3);
    this.name = "ApiError";
    this.status = status;
  }
}
