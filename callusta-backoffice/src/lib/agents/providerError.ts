export class ProviderError extends Error {
  constructor(
    public code: "too_long" | "provider" | "http" | "bad_json" | "timeout" | "network",
    message: string = code,
    public status?: number,
  ) {
    super(message);
  }
}
