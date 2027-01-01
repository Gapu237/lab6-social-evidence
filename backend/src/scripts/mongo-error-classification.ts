type SafeMongoError = { name?: string; code?: number | string; codeName?: string; message?: string; reason?: { servers?: Map<string, { error?: { code?: string; message?: string } }> }; cause?: { code?: string } };

export function classifyMongoError(error: unknown): { category: string; code: string } {
  const err = error as SafeMongoError;
  const nested = err?.reason?.servers?.values().next().value?.error;
  const codeValue = err?.code ?? err?.codeName ?? err?.cause?.code ?? nested?.code ?? 'none';
  const code = String(codeValue).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  const privateText = `${err?.message ?? ''} ${nested?.message ?? ''}`;

  if (err?.name === 'MongoParseError') return { category: 'uri-parse', code };
  if (code === '18' || /authentication failed|bad auth|authenticat\w* failed/i.test(privateText)) return { category: 'authentication-rejected', code };
  if (code === '13' || /not authorized|unauthorized/i.test(privateText)) return { category: 'database-authorization-rejected', code };
  if (code === '8000' && /auth|credential|password|user/i.test(privateText)) return { category: 'authentication-rejected', code };
  if (err?.name === 'MongoServerSelectionError') {
    if (/ENOTFOUND|ETIMEOUT|ECONNREFUSED/.test(String(err?.cause?.code ?? nested?.code))) return { category: 'dns-or-network', code };
    return { category: 'server-selection', code };
  }
  if (err?.name === 'MongoServerError' && code === '8000') return { category: 'atlas-server-rejected-auth-or-options', code };
  if (err?.name === 'MongoServerError') return { category: 'server-rejected', code };
  return { category: 'connection', code };
}
