const request = require('supertest');
const { expect } = require('chai');
const app = require('../../src/server');
const Exercise = require('../../src/entities/Exercise');

describe('API without MongoDB', () => {
  it('serves root and liveness', async () => {
    await request(app).get('/').expect(200);
    await request(app).get('/health/live').expect(200);
  });
  it('reports database unavailable truthfully', async () => {
    const res = await request(app).get('/health').expect(503);
    expect(res.body.status).to.equal('degraded');
  });
  it('rejects invalid registration before accessing DB', async () => {
    await request(app).post('/api/v1/users/register').send({ username: 'a', email: 'bad', password: 'weak' }).expect(422);
  });
  it('rejects unauthenticated workout requests', async () => {
    await request(app).get('/api/v1/workouts').expect(401);
  });
  it('validates exercise objects', () => {
    expect(new Exercise({name: 'Bodyweight squat', muscleGroup: ['Legs'], equipment: ['Bodyweight'], difficulty: 'Beginner'}).validateSync()).to.equal(undefined);
    expect(new Exercise({name: 'Bad', muscleGroup: ['Invalid'], difficulty: 'Unknown'}).validateSync()).to.exist;
  });
});
