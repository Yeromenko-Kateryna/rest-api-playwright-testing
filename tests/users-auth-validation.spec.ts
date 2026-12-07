import { expect } from '@playwright/test';
import { scenario } from './helpers/lifecycle';

scenario('API-AUTH-001', 'should reject user creation without authentication', async api => {
  const userData = {
    name: 'Unauthenticated API User',
    email: api.email('unauth'),
    gender: 'female',
    status: 'active',
  };

  const response = await api.create(userData);

  api.assertCreateStatus(response);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(body).toHaveProperty('message');
  expect(body.message).toBe('Authentication failed');
});

scenario('API-AUTH-002', 'should reject user creation with invalid bearer token', async api => {
  const userData = {
    name: 'Invalid Token API User',
    email: api.email('invalid-token'),
    gender: 'female',
    status: 'active',
  };

  const response = await api.create(userData);

  api.assertCreateStatus(response);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');
});

scenario('API-USERS-007', 'should reject user creation without required email', async api => {
  const userData = {
    name: 'Missing Email API User',
    gender: 'female',
    status: 'active',
  };

  const response = await api.create(userData);

  api.assertCreateStatus(response);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(Array.isArray(body)).toBe(true);
  expect(body).toContainEqual({
    field: 'email',
    message: "can't be blank",
  });
});

scenario('API-USERS-008', 'should reject user creation with invalid gender value', async api => {
  const userData = {
    name: 'Invalid Gender API User',
    email: api.email('invalid-gender'),
    gender: 'invalid-value',
    status: 'active',
  };

  const response = await api.create(userData);

  api.assertCreateStatus(response);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(Array.isArray(body)).toBe(true);
  expect(body).toContainEqual({
    field: 'gender',
    message: "can't be blank, can be male of female",
  });
});

