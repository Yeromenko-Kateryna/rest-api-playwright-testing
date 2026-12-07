import { expect } from '@playwright/test';
import { assertEmptyDeleteBody, scenario } from './helpers/lifecycle';

scenario('API-USERS-009', 'should create authenticated user', async api => {
  const userData = {
    name: 'Authenticated API User',
    email: api.email('authenticated'),
    gender: 'female',
    status: 'active',
  };

  const createResponse = await api.create(userData);

  api.assertCreateStatus(createResponse);

  const createdUser = await createResponse.json();
  expect(createdUser).toHaveProperty('id');
  expect(typeof createdUser.id).toBe('number');

  const userId = createdUser.id;

  expect(createdUser.name).toBe(userData.name);
  expect(createdUser.email).toBe(userData.email);
  expect(createdUser.gender).toBe(userData.gender);
  expect(createdUser.status).toBe(userData.status);

  const getResponse = await api.get(`users/${userId}`);

  expect(getResponse.status()).toBe(200);

  const retrievedUser = await getResponse.json();

  expect(retrievedUser.id).toBe(userId);
  expect(retrievedUser.name).toBe(userData.name);
  expect(retrievedUser.email).toBe(userData.email);
  expect(retrievedUser.gender).toBe(userData.gender);
  expect(retrievedUser.status).toBe(userData.status);
});

scenario('API-USERS-010', 'should partially update authenticated user', async api => {
  const userData = {
    name: 'PATCH API User',
    email: api.email('patch'),
    gender: 'female',
    status: 'active',
  };

  const createResponse = await api.create(userData);

  api.assertCreateStatus(createResponse);

  const createdUser = await createResponse.json();
  expect(createdUser).toHaveProperty('id');
  expect(typeof createdUser.id).toBe('number');

  const userId = createdUser.id;

  const updateData = {
    name: 'PATCH API User Updated',
    status: 'inactive',
  };

  const patchResponse = await api.update('PATCH', userId, updateData);

  expect(patchResponse.status()).toBe(200);

  const updatedUser = await patchResponse.json();

  expect(updatedUser.name).toBe(updateData.name);
  expect(updatedUser.status).toBe(updateData.status);
  expect(updatedUser.email).toBe(userData.email);
  expect(updatedUser.gender).toBe(userData.gender);

  const getResponse = await api.get(`users/${userId}`);

  expect(getResponse.status()).toBe(200);

  const retrievedUser = await getResponse.json();

  expect(retrievedUser.name).toBe(updateData.name);
  expect(retrievedUser.status).toBe(updateData.status);
  expect(retrievedUser.email).toBe(userData.email);
  expect(retrievedUser.gender).toBe(userData.gender);
});

scenario('API-USERS-011', 'should fully update authenticated user with PUT', async api => {
  const userData = {
    name: 'PUT API User',
    email: api.email('put'),
    gender: 'female',
    status: 'active',
  };

  const createResponse = await api.create(userData);

  api.assertCreateStatus(createResponse);

  const createdUser = await createResponse.json();
  expect(createdUser).toHaveProperty('id');
  expect(typeof createdUser.id).toBe('number');

  const userId = createdUser.id;

  const updatedUserData = {
    name: 'PUT API User Updated',
    email: api.email('put-updated'),
    gender: 'male',
    status: 'inactive',
  };

  const putResponse = await api.update('PUT', userId, updatedUserData);

  expect(putResponse.status()).toBe(200);

  const updatedUser = await putResponse.json();

  expect(updatedUser.name).toBe(updatedUserData.name);
  expect(updatedUser.email).toBe(updatedUserData.email);
  expect(updatedUser.gender).toBe(updatedUserData.gender);
  expect(updatedUser.status).toBe(updatedUserData.status);

  const getResponse = await api.get(`users/${userId}`);

  expect(getResponse.status()).toBe(200);

  const retrievedUser = await getResponse.json();

  expect(retrievedUser.name).toBe(updatedUserData.name);
  expect(retrievedUser.email).toBe(updatedUserData.email);
  expect(retrievedUser.gender).toBe(updatedUserData.gender);
  expect(retrievedUser.status).toBe(updatedUserData.status);
});

scenario('API-USERS-012', 'should delete authenticated user', async api => {
  const userData = {
    name: 'DELETE API User',
    email: api.email('delete'),
    gender: 'female',
    status: 'active',
  };

  const createResponse = await api.create(userData);

  api.assertCreateStatus(createResponse);

  const createdUser = await createResponse.json();
  expect(createdUser).toHaveProperty('id');
  expect(typeof createdUser.id).toBe('number');

  const userId = createdUser.id;

  const deleteResponse = await api.deleteOwned(userId);

  expect(deleteResponse.status()).toBe(204);

  await assertEmptyDeleteBody(deleteResponse);

  const getResponse = await api.get(`users/${userId}`);

  expect(getResponse.status()).toBe(404);

  const contentType = getResponse.headers()['content-type'];
  expect(contentType).toContain('application/json');

  const body = await getResponse.json();

  expect(body).toHaveProperty('message');
  expect(body.message).toBe('Resource not found');
});

