import { expect } from '@playwright/test';
import { scenario } from './helpers/lifecycle';

scenario('API-USERS-001', 'should retrieve users collection', async api => {
  const response = await api.get('users');

  expect(response.status()).toBe(200);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(Array.isArray(body)).toBe(true);
  expect(body.length).toBeGreaterThan(0);

  for (const user of body) {
    expect(user).toHaveProperty('id');
    expect(user).toHaveProperty('name');
    expect(user).toHaveProperty('email');
    expect(user).toHaveProperty('gender');
    expect(user).toHaveProperty('status');
  }

  const headers = response.headers();

  expect(headers).toHaveProperty('x-pagination-page');
  expect(headers).toHaveProperty('x-pagination-limit');
  expect(headers).toHaveProperty('x-pagination-total');
  expect(headers).toHaveProperty('x-pagination-pages');
});

scenario('API-USERS-002', 'should retrieve existing user by ID', async api => {
  const usersResponse = await api.get('users');

  expect(usersResponse.status()).toBe(200);

  const users = await usersResponse.json();

  expect(Array.isArray(users)).toBe(true);
  expect(users.length).toBeGreaterThan(0);

  const existingUserId = users[0].id;

  const response = await api.get(`users/${existingUserId}`);

  expect(response.status()).toBe(200);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const user = await response.json();

  expect(user).toHaveProperty('id');
  expect(user).toHaveProperty('name');
  expect(user).toHaveProperty('email');
  expect(user).toHaveProperty('gender');
  expect(user).toHaveProperty('status');

  expect(user.id).toBe(existingUserId);
});

scenario('API-USERS-003', 'should return 404 for nonexistent user', async api => {
  const userData = {
    name: 'Nonexistent User Verification',
    email: api.email('nonexistent'),
    gender: 'female',
    status: 'active',
  };

  const createResponse = await api.create(userData);

  api.assertCreateStatus(createResponse);

  const createdUser = await createResponse.json();
  expect(createdUser).toHaveProperty('id');
  expect(typeof createdUser.id).toBe('number');

  const nonexistentUserId = createdUser.id;

  const deleteResponse = await api.deleteOwned(nonexistentUserId);

  expect(deleteResponse.status()).toBe(204);

  const response = await api.get(`users/${nonexistentUserId}`);

  expect(response.status()).toBe(404);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(body).toHaveProperty('message');
  expect(body.message).toBe('Resource not found');
});

scenario('API-USERS-004', 'should retrieve users with pagination parameters', async api => {
  const response = await api.get('users?page=2&per_page=3');

  expect(response.status()).toBe(200);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(Array.isArray(body)).toBe(true);
  expect(body.length).toBe(3);

  const headers = response.headers();

  expect(headers['x-pagination-page']).toBe('2');
  expect(headers['x-pagination-limit']).toBe('3');
  expect(headers).toHaveProperty('x-pagination-total');
  expect(headers).toHaveProperty('x-pagination-pages');
});

scenario('API-USERS-005', 'should filter users by active status', async api => {
  const response = await api.get('users?status=active&per_page=5');

  expect(response.status()).toBe(200);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(Array.isArray(body)).toBe(true);
  expect(body.length).toBeGreaterThan(0);

  for (const user of body) {
    expect(user.status).toBe('active');
  }

  const headers = response.headers();
  expect(headers['x-pagination-limit']).toBe('5');
});

scenario('API-USERS-006', 'should filter users by female gender', async api => {
  const response = await api.get('users?gender=female&per_page=5');

  expect(response.status()).toBe(200);

  const contentType = response.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await response.json();

  expect(Array.isArray(body)).toBe(true);
  expect(body.length).toBeGreaterThan(0);

  for (const user of body) {
    expect(user.gender).toBe('female');
  }

  const headers = response.headers();
  expect(headers['x-pagination-limit']).toBe('5');
});

