export function buildContentSecurityPolicy({
  nonce,
  isDevelopment,
}: {
  nonce: string;
  isDevelopment: boolean;
}): string {
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${
      isDevelopment ? " 'unsafe-eval'" : ""
    }`,
    `style-src 'self' ${
      isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`
    }`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://*.tosspayments.com https://*.toss.im",
    "frame-src 'self' https://*.tosspayments.com https://*.toss.im",
  ];

  if (!isDevelopment) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}
