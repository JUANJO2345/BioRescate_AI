const OFFLINE_QUEUE_KEY = 'biorescate_offline_reports';

export function getOfflineReportQueue() {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineReport(report) {
  const queue = getOfflineReportQueue();
  const clientOfflineId =
    report.clientOfflineId || `OFF-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const item = {
    ...report,
    clientOfflineId,
    queuedAt: new Date().toISOString(),
  };
  queue.push(item);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  return item;
}

export function removeOfflineReport(clientOfflineId) {
  const next = getOfflineReportQueue().filter(
    (item) => item.clientOfflineId !== clientOfflineId
  );
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
  return next;
}
