/**
 * @fileoverview Workout Planner Component
 * @description Create and manage workouts with exercise selection
 * @module components/WorkoutPlanner
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { format } from 'date-fns';
import { apiService } from '../services/api';
import useApi from '../hooks/useApi';
import LoadingSpinner from './LoadingSpinner';
import { readRoutineDraft } from '../utils/routineDraft.mjs';

/**
 * WorkoutPlanner component
 * Optimized with useMemo and useCallback
 */
const WorkoutPlanner = () => {
  const [selectedExercises, setSelectedExercises] = useState([]);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    duration: '',
    caloriesBurned: '',
  });
  const [date, setDate] = useState(new Date());
  const [routinePreview, setRoutinePreview] = useState(null);
  const [routineError, setRoutineError] = useState('');
  const [routineLoading, setRoutineLoading] = useState(false);

  // Fetch exercises
  const {
    data: exercisesData,
    loading: exercisesLoading,
    execute: fetchExercises,
  } = useApi(apiService.getExercises, { showErrorToast: true });

  // Create workout
  const {
    loading: createLoading,
    execute: createWorkout,
    reset: resetCreate,
  } = useApi(apiService.createWorkout, { showSuccessToast: true, showErrorToast: true });

  useEffect(() => {
    fetchExercises({ limit: 100 });
  }, [fetchExercises]);

  // Memoize exercises list
  const exercises = useMemo(() => {
    return exercisesData?.exercises || [];
  }, [exercisesData]);

  // Handle exercise toggle
  const handleExerciseToggle = useCallback((exerciseId) => {
    setSelectedExercises((prev) =>
      prev.includes(exerciseId)
        ? prev.filter((id) => id !== exerciseId)
        : [...prev, exerciseId],
    );
  }, []);

  // Handle form change
  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }, []);

  // Local JSON import: no network upload and no automatic workout creation.
  const handleRoutineImport = useCallback(async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setRoutineError('');
    setRoutineLoading(true);
    try {
      if (file.size > 5_000_000) throw new Error('Workout timing export exceeds 5 MB.');
      const preview = readRoutineDraft(JSON.parse(await file.text()));
      setFormData(preview.formData);
      setSelectedExercises([]);
      setRoutinePreview(preview);
    } catch (error) {
      setRoutineError(error instanceof SyntaxError ? 'Invalid JSON export.' : error.message);
    } finally {
      setRoutineLoading(false);
    }
  }, []);

  const clockLabel = (milliseconds) => {
    const seconds = Math.floor(milliseconds / 1000);
    const fraction = String(milliseconds % 1000).padStart(3, '0');
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${fraction}`;
  };

  // Handle form submission
  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      if (routineLoading || !formData.title || selectedExercises.length === 0) {
        return;
      }

      const workoutData = {
        title: formData.title,
        description: formData.description || '',
        exercises: selectedExercises,
        duration: parseInt(formData.duration, 10) || 0,
        caloriesBurned: parseInt(formData.caloriesBurned, 10) || 0,
        date: format(date, 'yyyy-MM-dd'),
      };

      const result = await createWorkout(workoutData);
      if (result.success) {
        // Reset form
        setFormData({
          title: '',
          description: '',
          duration: '',
          caloriesBurned: '',
        });
        setSelectedExercises([]);
        setDate(new Date());
        setRoutinePreview(null);
        setRoutineError('');
        resetCreate();
      }
    },
    [formData, selectedExercises, date, createWorkout, resetCreate, routineLoading],
  );

  if (exercisesLoading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-screen">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <h2 className="text-3xl font-bold text-blue-600 mb-6">Workout Planner</h2>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Workout Form */}
        <div className="bg-white shadow-md rounded-lg p-6">
          <h3 className="text-xl font-semibold mb-4">Create Workout</h3>
          <div className="mb-4 border rounded p-3">
            <label htmlFor="routine-timing-file" className="block font-semibold text-gray-700 mb-2">
              Import V9 timing export (JSON)
            </label>
            <input
              id="routine-timing-file"
              type="file"
              accept=".json,application/json"
              disabled={routineLoading || createLoading}
              onChange={handleRoutineImport}
              className="block w-full text-sm"
            />
            <p className="text-sm text-gray-600 mt-2">
              Replaces the unsaved title, description and duration; clears exercise and calorie fields.
              Review the timing, then select exercise-library items yourself. Nothing is saved by importing.
            </p>
            {routineError && <p role="alert" className="text-red-700 mt-2">{routineError}</p>}
            {routinePreview && (
              <details open className="mt-3">
                <summary className="font-semibold text-gray-700">
                  Imported timing preview ({routinePreview.cues.length} cues)
                </summary>
                <ul className="text-sm mt-2">
                  {routinePreview.blocks.map((block) => (
                    <li key={block.startMs}>
                      {clockLabel(block.startMs)}–{clockLabel(block.endMs)}: {block.heading}
                    </li>
                  ))}
                </ul>
                <ol className="max-h-48 overflow-y-auto border rounded p-2 text-sm mt-2">
                  {routinePreview.cues.map((cue) => (
                    <li key={cue.id} className="mb-2">
                      <strong>{clockLabel(cue.renderedStartMs)}:</strong> {cue.text}
                    </li>
                  ))}
                </ol>
                <p className="text-sm text-gray-600 mt-2">
                  Metadata only. Cue times, repetition wording and audio alignment need human review.
                  The saved tracker entry retains the standard form fields, not this detailed timeline.
                </p>
              </details>
            )}
          </div>
          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Title *</label>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                required
                className="w-full p-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                placeholder="Enter workout title"
              />
            </div>
            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Description</label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                className="w-full p-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                placeholder="Enter workout description"
                rows="3"
              />
            </div>
            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Duration (minutes)</label>
              <input
                type="number"
                name="duration"
                value={formData.duration}
                onChange={handleChange}
                min="0"
                className="w-full p-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                placeholder="Enter duration"
              />
            </div>
            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Calories Burned</label>
              <input
                type="number"
                name="caloriesBurned"
                value={formData.caloriesBurned}
                onChange={handleChange}
                min="0"
                className="w-full p-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                placeholder="Enter calories burned"
              />
            </div>
            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Select Exercises *</label>
              <div className="max-h-40 overflow-y-auto border rounded p-2">
                {exercises.length === 0 ? (
                  <p className="text-gray-500">No exercises available</p>
                ) : (
                  exercises.map((exercise) => (
                    <div key={exercise._id || exercise.id} className="flex items-center mb-2">
                      <input
                        type="checkbox"
                        checked={selectedExercises.includes(exercise._id || exercise.id)}
                        onChange={() => handleExerciseToggle(exercise._id || exercise.id)}
                        className="mr-2"
                      />
                      <span>
                        {exercise.name} ({exercise.difficulty})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
            <button
              type="submit"
              disabled={createLoading || routineLoading || !formData.title || selectedExercises.length === 0}
              className="w-full bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {createLoading ? (
                <span className="flex items-center justify-center">
                  <LoadingSpinner size="sm" className="mr-2" />
                  Creating...
                </span>
              ) : (
                'Create Workout'
              )}
            </button>
          </form>
        </div>

        {/* Calendar */}
        <div className="bg-white shadow-md rounded-lg p-6">
          <h3 className="text-xl font-semibold mb-4">Schedule Workout</h3>
          <Calendar onChange={setDate} value={date} className="border rounded w-full" />
          <p className="mt-4 text-gray-700">
            Selected Date: {format(date, 'MMMM d, yyyy')}
          </p>
        </div>
      </div>
    </div>
  );
};

export default WorkoutPlanner;
