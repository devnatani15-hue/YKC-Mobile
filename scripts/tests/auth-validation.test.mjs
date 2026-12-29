import test from 'node:test';
import assert from 'node:assert/strict';
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from '../../packages/validation/src/index.ts';

test('login requires a valid email and password', () => {
  assert.equal(loginSchema.safeParse({ email: 'maya@example.com', password: 'secret123' }).success, true);
  assert.equal(loginSchema.safeParse({ email: 'not-an-email', password: 'secret123' }).success, false);
  assert.equal(loginSchema.safeParse({ email: 'maya@example.com', password: '' }).success, false);
});

test('register requires name, username, email, password and role', () => {
  const valid = { fullName: 'Maya Chen', nickname: 'maya_c', email: 'maya@example.com', password: 'secret123', role: 'volunteer', mobile: '+14165550123', address: 'Toronto', confirmAge13Plus: true };
  assert.equal(registerSchema.safeParse(valid).success, true);
  assert.equal(registerSchema.safeParse({ ...valid, nickname: 'no' }).success, false);
  assert.equal(registerSchema.safeParse({ ...valid, password: 'short' }).success, false);
  assert.equal(registerSchema.safeParse({ ...valid, confirmAge13Plus: false }).success, false);
  assert.equal(registerSchema.safeParse({ ...valid, mobile: '' }).success, false);
  assert.equal(registerSchema.safeParse({ ...valid, address: '' }).success, false);
});

test('forgot and reset password schemas validate recovery input', () => {
  assert.equal(forgotPasswordSchema.safeParse({ email: 'maya@example.com' }).success, true);
  assert.equal(resetPasswordSchema.safeParse({ password: 'secret123', confirmPassword: 'secret123' }).success, true);
  assert.equal(resetPasswordSchema.safeParse({ password: 'secret123', confirmPassword: 'different' }).success, false);
});
