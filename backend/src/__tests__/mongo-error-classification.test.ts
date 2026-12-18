import { describe, expect, it } from 'vitest';
import { classifyMongoError } from '../scripts/mongo-error-classification.js';

describe('sanitized MongoDB error classification', () => {
  it('classifies Atlas code 8000 authentication rejection without exposing message', () => {
    expect(classifyMongoError({ name: 'MongoServerError', code: 8000, message: 'bad auth: Authentication failed for secret-user' })).toEqual({ category: 'authentication-rejected', code: '8000' });
  });
  it('keeps other code 8000 failures distinct', () => {
    expect(classifyMongoError({ name: 'MongoServerError', code: 8000, message: 'unrecognized server option' })).toEqual({ category: 'atlas-server-rejected-auth-or-options', code: '8000' });
  });
  it('identifies URI parse and authorization failures', () => {
    expect(classifyMongoError({ name: 'MongoParseError', code: 'none' }).category).toBe('uri-parse');
    expect(classifyMongoError({ name: 'MongoServerError', code: 13, message: 'not authorized' }).category).toBe('database-authorization-rejected');
  });
});
