export class SdkError extends Error {
  constructor(
    public code: string,
    message = code,
  ) {
    super(message);
  }
}
