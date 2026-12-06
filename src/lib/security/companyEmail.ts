export const COMPANY_EMAIL_DOMAIN = "dctechmicro.com";
export const COMPANY_EMAIL_ERROR = `Use a @${COMPANY_EMAIL_DOMAIN} email address.`;

export function isCompanyEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  const suffix = `@${COMPANY_EMAIL_DOMAIN}`;
  return clean.length > suffix.length && clean.endsWith(suffix);
}
