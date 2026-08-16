const STORAGE_KEY = 'hms_dismissed_announcements';

export function getDismissedAnnouncementIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function dismissAnnouncement(id) {
  const ids = getDismissedAnnouncementIds();
  if (!ids.includes(id)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids, id]));
  }
}

export function filterActiveAnnouncements(announcements) {
  const dismissed = new Set(getDismissedAnnouncementIds());
  return (announcements || []).filter((a) => !dismissed.has(a.id));
}
