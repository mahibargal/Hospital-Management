const STORAGE_KEY = 'medicare_completion_greetings_shown';

export function getShownCompletionIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function markCompletionGreetingShown(appointmentId) {
  if (!appointmentId) return;
  const ids = getShownCompletionIds();
  if (ids.includes(appointmentId)) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids, appointmentId]));
}

export function hasSeenCompletionGreeting(appointmentId) {
  return getShownCompletionIds().includes(appointmentId);
}
