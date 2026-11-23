export class ProviderError extends Error {
  constructor(public code: "too_long" | "provider" | "http" | "bad_json", message: string = code) {
    super(message);
  }
}
