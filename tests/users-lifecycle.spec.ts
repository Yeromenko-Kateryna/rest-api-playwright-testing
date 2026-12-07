import { expect } from '@playwright/test';
import { scenario } from './helpers/lifecycle';

scenario('API-CRUD-001', 'should complete authenticated user lifecycle', async api => {
  const userData = {
    name: 'CRUD Lifecycle User',
    email: api.email('crud'),
    gender: 'female',
    status: 'active',
  };

  const createResponse = await api.create(userData);

  api.assertCreateStatus(createResponse);

  const createdUser = await createResponse.json();
  expect(createdUser).toHaveProperty('id');
  expect(typeof createdUser.id).toBe('number');

  const userId = createdUser.id;

  const getCreatedResponse = await api.get(`users/${userId}`);

  expect(getCreatedResponse.status()).toBe(200);

  const retrievedCreatedUser = await getCreatedResponse.json();

  expect(retrievedCreatedUser.id).toBe(userId);
  expect(retrievedCreatedUser.name).toBe(userData.name);
  expect(retrievedCreatedUser.email).toBe(userData.email);
  expect(retrievedCreatedUser.gender).toBe(userData.gender);
  expect(retrievedCreatedUser.status).toBe(userData.status);

  const updateData = {
    name: 'CRUD Lifecycle User Updated',
    status: 'inactive',
  };

  const patchResponse = await api.update('PATCH', userId, updateData);

  expect(patchResponse.status()).toBe(200);

  const updatedUser = await patchResponse.json();

  expect(updatedUser.name).toBe(updateData.name);
  expect(updatedUser.status).toBe(updateData.status);
  expect(updatedUser.email).toBe(userData.email);
  expect(updatedUser.gender).toBe(userData.gender);

  const getUpdatedResponse = await api.get(`users/${userId}`);

  expect(getUpdatedResponse.status()).toBe(200);

  const retrievedUpdatedUser = await getUpdatedResponse.json();

  expect(retrievedUpdatedUser.name).toBe(updateData.name);
  expect(retrievedUpdatedUser.status).toBe(updateData.status);
  expect(retrievedUpdatedUser.email).toBe(userData.email);
  expect(retrievedUpdatedUser.gender).toBe(userData.gender);

  const deleteResponse = await api.deleteOwned(userId);

  expect(deleteResponse.status()).toBe(204);

  const getDeletedResponse = await api.get(`users/${userId}`);

  expect(getDeletedResponse.status()).toBe(404);

  const deletedBody = await getDeletedResponse.json();

  expect(deletedBody).toHaveProperty('message');
  expect(deletedBody.message).toBe('Resource not found');
});
