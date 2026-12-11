import "server-only";

/** Email sending is shared with the auth package (Resend, or .dev-mail in development). */
export { emailLayout, sendEmail, type EmailMessage } from "@crackastore/auth/email";
