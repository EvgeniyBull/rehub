export class Problem extends Error {
  /**
   * @param {number} status
   * @param {string} type
   * @param {string} detail
   */
  constructor(status, type, detail) {
    super(detail);
    this.status = status;
    this.type = type;
  }
}

export const notFound = () => new Problem(404, 'not-found', 'Запитаний ресурс не знайдено.');
export const unauthenticated = () => new Problem(401, 'authentication-required', 'Увійдіть, щоб продовжити.');
/** @param {string} message */
export const conflict = (message) => new Problem(409, 'conflict', message);
/** @param {string} message */
export const invalid = (message) => new Problem(422, 'invalid-input', message);

