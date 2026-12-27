/**
 * @fileoverview Example Test File
 * @description Example test structure for backend tests
 * @module tests/example
 */

const { expect } = require('chai');
const request = require('supertest');
const app = require('../src/server');
const User = require('../src/entities/User');
const Workout = require('../src/entities/Workout');
const Exercise = require('../src/entities/Exercise');
const { connectDB, disconnectDB } = require('../src/database/connection');

describe('Example Test Suite', () => {
  before(async () => {
    // Connect to test database
    await connectDB();
  });

  after(async () => {
    if (require('mongoose').connection.readyState !== 1) return;
    // Clean up and disconnect
    await Workout.deleteMany({});
    await Exercise.deleteMany({});
    await User.deleteMany({});
    await disconnectDB();
  });

  beforeEach(async () => {
    // Clean up before each test
    await Workout.deleteMany({});
    await Exercise.deleteMany({});
    await User.deleteMany({});
  });

  describe('User Registration', () => {
    it('should register a new user successfully', async () => {
      const userData = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'TestPass123',
      };

      const res = await request(app)
        .post('/api/v1/users/register')
        .send(userData)
        .expect(201);

      expect(res.body.status).to.equal('success');
      expect(res.body.data.user).to.have.property('id');
      expect(res.body.data.user.username).to.equal(userData.username);
      expect(res.body.data).to.have.property('token');
    });

    it('should reject duplicate username', async () => {
      const userData = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'TestPass123',
      };

      // Create first user
      await request(app)
        .post('/api/v1/users/register')
        .send(userData)
        .expect(201);

      // Try to create duplicate
      const res = await request(app)
        .post('/api/v1/users/register')
        .send(userData)
        .expect(409);

      expect(res.body.status).to.equal('fail');
      expect(res.body.message).to.include('already exists');
    });

    it('should validate password requirements', async () => {
      const userData = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'weak', // Too weak
      };

      const res = await request(app)
        .post('/api/v1/users/register')
        .send(userData)
        .expect(422);

      expect(res.body.status).to.equal('fail');
      expect(res.body.errors).to.be.an('array');
    });
  });

  describe('User Login', () => {
    beforeEach(async () => {
      // Create test user
      const userData = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'TestPass123',
      };

      await request(app)
        .post('/api/v1/users/register')
        .send(userData);
    });

    it('should login with valid credentials', async () => {
      const credentials = {
        username: 'testuser',
        password: 'TestPass123',
      };

      const res = await request(app)
        .post('/api/v1/users/login')
        .send(credentials)
        .expect(200);

      expect(res.body.status).to.equal('success');
      expect(res.body.data).to.have.property('token');
      expect(res.body.data.user.username).to.equal(credentials.username);
    });

    it('should reject invalid credentials', async () => {
      const credentials = {
        username: 'testuser',
        password: 'WrongPassword',
      };

      const res = await request(app)
        .post('/api/v1/users/login')
        .send(credentials)
        .expect(401);

      expect(res.body.status).to.equal('fail');
      expect(res.body.message).to.include('Invalid credentials');
    });
  });

  it('creates, lists and deletes a real authenticated workout', async () => {
    const reg = await request(app).post('/api/v1/users/register').send({username: 'workoutuser', email: 'workout@example.com', password: 'TestPass123'}).expect(201);
    const token = `Bearer ${reg.body.data.token}`;
    const exercise = await Exercise.create({name:'Test squat', muscleGroup:['Legs'], equipment:['Bodyweight'], difficulty:'Beginner'});
    const library = await request(app).get('/api/v1/exercises').set('Authorization', token).expect(200);
    expect(library.body.data.exercises).to.have.lengthOf(1);
    const created = await request(app).post('/api/v1/workouts').set('Authorization', token).send({title:'Sample workout', exercises:[String(exercise._id)], duration:20}).expect(201);
    const id = created.body.data.workout.id;
    const list = await request(app).get('/api/v1/workouts').set('Authorization', token).expect(200);
    expect(list.body.data.workouts).to.have.lengthOf(1);
    await request(app).delete(`/api/v1/workouts/${id}`).set('Authorization', token).expect(200);
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const res = await request(app)
        .get('/api/health')
        .expect(200);

      expect(res.body.status).to.equal('ok');
      expect(res.body).to.have.property('database');
      expect(res.body).to.have.property('uptime');
    });
  });
});

