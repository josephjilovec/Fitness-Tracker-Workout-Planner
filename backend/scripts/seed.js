const { connectDB, disconnectDB } = require('../src/database/connection');
const Exercise = require('../src/entities/Exercise');
const exercises = [
  {name: 'Bodyweight squat', muscleGroup: ['Legs'], equipment: ['Bodyweight'], difficulty: 'Beginner'},
  {name: 'Wall push-up', muscleGroup: ['Chest', 'Arms'], equipment: ['Bodyweight'], difficulty: 'Beginner'},
  {name: 'Glute bridge', muscleGroup: ['Legs', 'Core'], equipment: ['Bodyweight'], difficulty: 'Beginner'},
  {name: 'Bird dog', muscleGroup: ['Core', 'Back'], equipment: ['Bodyweight'], difficulty: 'Beginner'},
  {name: 'Dumbbell row', muscleGroup: ['Back', 'Arms'], equipment: ['Dumbbells'], difficulty: 'Beginner'}
];
(async () => {
  try {
    await connectDB();
    for (const data of exercises) {
      await new Exercise(data).validate();
      await Exercise.updateOne({name: data.name}, {$setOnInsert: data}, {upsert: true, runValidators: true});
    }
    console.log('Starter exercise library ready.');
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally { await disconnectDB(); }
})();
