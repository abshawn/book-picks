/** Maintainer-only integration setting.
 * Leave empty until the target AppID is verified from the official WeRead
 * mini-program detail page. A valid syntax alone does not establish ownership.
 * Do not add guessed pages, search parameters, public/shared API keys, or scraping.
 * The configured integration opens the official home page only.
 */
export const WEREAD_MINIPROGRAM_APP_ID: string = '';

export function hasConfiguredWereadAppId(appId = WEREAD_MINIPROGRAM_APP_ID): boolean {
  return /^wx[0-9a-f]{16}$/i.test(appId);
}
