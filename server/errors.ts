/** A problem worth explaining to the user. The message is shown as is. */
export class PostError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 422 | 502 = 422,
  ) {
    super(message);
  }
}
