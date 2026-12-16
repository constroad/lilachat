import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from './testMongo.js';
import { buildApp } from './app.js';
import { UserModel } from './models.js';
import { signSession } from './sessions.js';

/** «Fondo del chat» (José 15/12): each person's own, kept on the server so the APK and the web show the same one. */
let mongo: MongoMemoryServer;
const app = buildApp();
let ana: Types.ObjectId;
let beto: Types.ObjectId;
const jwtOf = (userId: Types.ObjectId) => signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' });
const PATH = '/api/me/chat-background';

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await UserModel.deleteMany({});
  [ana, beto] = (await UserModel.create([{ phone: '51900000911', name: 'Ana' }, { phone: '51900000912', name: 'Beto' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
});

describe('GET/PUT /api/me/chat-background', () => {
  it('someone who never chose gets «Degradado»', async () => {
    // Act
    const response = await request(app).get(PATH).set('Authorization', `Bearer ${jwtOf(ana)}`).expect(200);
    // Assert
    expect(response.body).toEqual({ id: 'degradado' });
  });

  it('a choice is kept for that person only', async () => {
    // Act
    await request(app).put(PATH).set('Authorization', `Bearer ${jwtOf(ana)}`).send({ id: 'topografico' }).expect(200, { id: 'topografico' });
    // Assert
    expect((await request(app).get(PATH).set('Authorization', `Bearer ${jwtOf(ana)}`).expect(200)).body).toEqual({ id: 'topografico' });
    expect((await request(app).get(PATH).set('Authorization', `Bearer ${jwtOf(beto)}`).expect(200)).body).toEqual({ id: 'degradado' });
  });

  it('refuses an id outside the catalog, or none, and keeps the previous one', async () => {
    // Arrange
    await request(app).put(PATH).set('Authorization', `Bearer ${jwtOf(ana)}`).send({ id: 'liso' }).expect(200);
    // Act
    const unknown = await request(app).put(PATH).set('Authorization', `Bearer ${jwtOf(ana)}`).send({ id: '<script>' });
    const missing = await request(app).put(PATH).set('Authorization', `Bearer ${jwtOf(ana)}`).send({});
    // Assert
    expect(unknown.status).toBe(400);
    expect(missing.status).toBe(400);
    expect((await UserModel.findById(ana).lean())?.chatBackground).toBe('liso');
  });

  it('an id that left the catalog reads as the default, never as an empty chat', async () => {
    // Arrange
    await UserModel.updateOne({ _id: ana }, { $set: { chatBackground: 'retirado' } });
    // Act
    const response = await request(app).get(PATH).set('Authorization', `Bearer ${jwtOf(ana)}`).expect(200);
    // Assert
    expect(response.body).toEqual({ id: 'degradado' });
  });

  it('needs a session', async () => {
    await request(app).get(PATH).expect(401);
    await request(app).put(PATH).send({ id: 'liso' }).expect(401);
  });
});
