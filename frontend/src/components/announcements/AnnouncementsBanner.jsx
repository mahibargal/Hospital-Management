import { useState, useEffect } from 'react';
import { Megaphone, X } from 'lucide-react';
import { miscAPI } from '../../services/api';
import { dismissAnnouncement, filterActiveAnnouncements } from '../../utils/announcements';

export default function AnnouncementsBanner() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    miscAPI.announcements()
      .then(({ data }) => setItems(filterActiveAnnouncements(data.data)))
      .catch(() => setItems([]));
  }, []);

  const handleDismiss = (id) => {
    dismissAnnouncement(id);
    setItems((prev) => prev.filter((a) => a.id !== id));
  };

  if (items.length === 0) return null;

  return (
    <div className="space-y-3 mb-6 animate-fade-in">
      {items.map((item) => (
        <div
          key={item.id}
          className="card p-4 border-primary-200 bg-primary-50 dark:bg-primary-950/30 dark:border-primary-900 flex gap-3"
        >
          <Megaphone className="w-5 h-5 text-primary-500 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <h4 className="font-semibold text-primary-900 dark:text-primary-100">{item.title}</h4>
            <p className="text-sm text-primary-800/80 dark:text-primary-200/80 mt-1">{item.content}</p>
          </div>
          <button
            type="button"
            onClick={() => handleDismiss(item.id)}
            className="p-1 rounded-lg text-primary-400 hover:text-primary-600 hover:bg-primary-100 dark:hover:bg-primary-900 shrink-0"
            aria-label="Dismiss announcement"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
