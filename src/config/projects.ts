export const PROJECT_SECTORS = ['roads', 'water', 'health', 'education', 'electricity', 'sanitation', 'markets', 'agriculture', 'other'] as const;
export type ProjectSector = typeof PROJECT_SECTORS[number];
export const SECTOR_LABELS: Record<ProjectSector, string> = {
  roads: 'Roads & transport', water: 'Water', health: 'Health', education: 'Education', electricity: 'Electricity',
  sanitation: 'Sanitation', markets: 'Markets', agriculture: 'Agriculture', other: 'Other',
};

export const PROJECT_STATUSES = ['planned', 'ongoing', 'completed', 'stalled'] as const;
export type ProjectStatus = typeof PROJECT_STATUSES[number];
export const STATUS_LABELS: Record<ProjectStatus, string> = { planned: 'Planned', ongoing: 'Ongoing', completed: 'Completed', stalled: 'Stalled' };
export const STATUS_STYLES: Record<ProjectStatus, string> = {
  planned: 'bg-sky-500/15 text-sky-300', ongoing: 'bg-amber-500/15 text-amber-300',
  completed: 'bg-green-500/15 text-green-300', stalled: 'bg-red-500/15 text-red-300',
};

// A project not re-checked for this long is flagged on the page so readers know the figures may be old.
export const STALE_AFTER_DAYS = 90;
