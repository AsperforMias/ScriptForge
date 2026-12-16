export class GenerationError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export class InterruptedResponse extends GenerationError {}
