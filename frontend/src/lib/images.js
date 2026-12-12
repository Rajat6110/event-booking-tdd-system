// Events have no image field in the API, so each one gets a bundled photo
// chosen by its category, varied by id. Credits: public/images/CREDITS.md.

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre']

export function imageForEvent(event) {
  const category = CATEGORIES.includes(event.category) ? event.category : 'concert'
  return `/images/${category}-${(event.id % 3) + 1}.webp`
}

export const CATEGORY_LABELS = {
  concert: 'Concert',
  conference: 'Conference',
  sports: 'Sports',
  theatre: 'Theatre',
}
