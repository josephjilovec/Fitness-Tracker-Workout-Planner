// Never point destructive integration tests at the application's database.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/fitness-tracker-test';
const url = new URL(process.env.MONGODB_URI);
if (!url.pathname.endsWith('-test')) throw new Error('Test database must end in -test');
