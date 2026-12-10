import type { Exercise, Food, DayPlan } from './types'

const ex = (id: string, name: string, muscle: Exercise['muscle'], bw = false): Exercise => ({ id, name, muscle, bw })

export const EXERCISES: Exercise[] = [
  // Chest
  ex('bench', 'Bench Press', 'Chest'),
  ex('incline_bench', 'Incline Bench Press', 'Chest'),
  ex('db_bench', 'Dumbbell Bench Press', 'Chest'),
  ex('incline_db', 'Incline Dumbbell Press', 'Chest'),
  ex('chest_fly', 'Cable Fly', 'Chest'),
  ex('dips', 'Dips', 'Chest', true),
  ex('pushup', 'Push-Up', 'Chest', true),
  // Back
  ex('deadlift', 'Deadlift', 'Back'),
  ex('pullup', 'Pull-Up', 'Back', true),
  ex('chinup', 'Chin-Up', 'Back', true),
  ex('bb_row', 'Barbell Row', 'Back'),
  ex('db_row', 'Dumbbell Row', 'Back'),
  ex('lat_pd', 'Lat Pulldown', 'Back'),
  ex('cable_row', 'Seated Cable Row', 'Back'),
  ex('tbar_row', 'T-Bar Row', 'Back'),
  ex('face_pull', 'Face Pull', 'Back'),
  // Legs
  ex('squat', 'Back Squat', 'Legs'),
  ex('front_squat', 'Front Squat', 'Legs'),
  ex('rdl', 'Romanian Deadlift', 'Legs'),
  ex('leg_press', 'Leg Press', 'Legs'),
  ex('lunge', 'Walking Lunge', 'Legs'),
  ex('bss', 'Bulgarian Split Squat', 'Legs'),
  ex('leg_ext', 'Leg Extension', 'Legs'),
  ex('leg_curl', 'Leg Curl', 'Legs'),
  ex('hip_thrust', 'Hip Thrust', 'Legs'),
  ex('calf_raise', 'Calf Raise', 'Legs'),
  // Shoulders
  ex('ohp', 'Overhead Press', 'Shoulders'),
  ex('db_ohp', 'Dumbbell Shoulder Press', 'Shoulders'),
  ex('lat_raise', 'Lateral Raise', 'Shoulders'),
  ex('rear_delt', 'Rear Delt Fly', 'Shoulders'),
  ex('arnold', 'Arnold Press', 'Shoulders'),
  ex('shrug', 'Barbell Shrug', 'Shoulders'),
  // Arms
  ex('bb_curl', 'Barbell Curl', 'Arms'),
  ex('db_curl', 'Dumbbell Curl', 'Arms'),
  ex('hammer', 'Hammer Curl', 'Arms'),
  ex('tri_pd', 'Tricep Pushdown', 'Arms'),
  ex('skull', 'Skull Crusher', 'Arms'),
  ex('cgbp', 'Close-Grip Bench', 'Arms'),
  // Core
  ex('plank', 'Weighted Plank', 'Core', true),
  ex('hlr', 'Hanging Leg Raise', 'Core', true),
  ex('cable_crunch', 'Cable Crunch', 'Core'),
  ex('ab_wheel', 'Ab Wheel', 'Core', true),
]

export const MAIN_LIFTS = ['bench', 'squat', 'deadlift', 'ohp']
export const MUSCLES: Exercise['muscle'][] = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core']

const d = (label: string, exIds: string[]): DayPlan => ({ label, exIds })
const REST = d('Rest', [])
const PUSH = d('Push', ['bench', 'ohp', 'incline_db', 'lat_raise', 'tri_pd'])
const PULL = d('Pull', ['deadlift', 'pullup', 'bb_row', 'face_pull', 'bb_curl'])
const LEGS = d('Legs', ['squat', 'rdl', 'leg_press', 'leg_curl', 'calf_raise'])
const UPPER = d('Upper', ['bench', 'bb_row', 'ohp', 'lat_pd', 'db_curl'])
const LOWER = d('Lower', ['squat', 'rdl', 'leg_press', 'calf_raise'])
const LOWER2 = d('Lower', ['deadlift', 'front_squat', 'bss', 'leg_curl'])
const FULL_A = d('Full Body A', ['squat', 'bench', 'bb_row', 'lat_raise'])
const FULL_B = d('Full Body B', ['deadlift', 'ohp', 'pullup', 'leg_press'])

export const TEMPLATES: Record<string, DayPlan[]> = {
  PPL: [PUSH, PULL, LEGS, PUSH, PULL, LEGS, REST],
  'Upper/Lower': [UPPER, LOWER, REST, UPPER, LOWER2, REST, REST],
  'Bro Split': [
    d('Chest', ['bench', 'incline_bench', 'chest_fly', 'dips']),
    d('Back', ['deadlift', 'lat_pd', 'tbar_row', 'cable_row']),
    d('Shoulders', ['ohp', 'arnold', 'lat_raise', 'rear_delt', 'shrug']),
    d('Legs', ['squat', 'leg_press', 'leg_ext', 'leg_curl', 'calf_raise']),
    d('Arms', ['cgbp', 'bb_curl', 'skull', 'hammer']),
    REST,
    REST,
  ],
  'Full Body': [FULL_A, REST, FULL_B, REST, FULL_A, REST, REST],
}

// grams (and ml for foods measured by volume) in one serving, so foods can be logged in g, oz, cups, etc.
const WEIGHTS: Record<string, [number, number?]> = {
  egg: [100],
  egg_white: [243, 240],
  oats: [234, 240],
  greek_yog: [245, 240],
  banana: [118],
  apple: [182],
  blueberries: [148, 240],
  pb: [32, 30],
  toast: [64],
  bagel: [105],
  whey: [31],
  milk: [244, 240],
  almond_milk: [240, 240],
  coffee: [240, 240],
  chicken: [170],
  chicken_thigh: [170],
  beef: [170],
  steak: [227],
  salmon: [170],
  tuna: [142],
  turkey: [113],
  shrimp: [170],
  tofu: [200],
  rice: [158, 240],
  brown_rice: [195, 240],
  pasta: [280, 480],
  potato: [369],
  sweet_potato: [130],
  quinoa: [185, 240],
  tortilla: [70],
  broccoli: [91, 240],
  salad: [150],
  spinach: [60, 480],
  avocado: [100],
  olive_oil: [13.5, 15],
  almonds: [28],
  cheese: [28],
  cottage: [226, 240],
  pizza: [214],
  burger: [199],
  burrito: [350],
  sushi: [220],
  fries: [117],
  protein_bar: [60],
  rice_cakes: [18],
  granola: [61, 120],
  dark_choc: [28],
  ice_cream: [132, 240],
  beer: [356, 355],
  soda: [368, 355],
  orange_juice: [248, 240],
  hummus: [62, 60],
}
const f = (id: string, name: string, serving: string, kcal: number, p: number, c: number, fat: number): Food => {
  const [grams, ml] = WEIGHTS[id] ?? []
  return { id, name, serving, kcal, p, c, f: fat, grams, ml }
}

export const FOODS: Food[] = [
  f('egg', 'Eggs', '2 large', 143, 13, 1, 10),
  f('egg_white', 'Egg Whites', '1 cup', 126, 26, 2, 0),
  f('oats', 'Oatmeal', '1 cup cooked', 166, 6, 28, 4),
  f('greek_yog', 'Greek Yogurt (0%)', '1 cup', 130, 23, 9, 0),
  f('banana', 'Banana', '1 medium', 105, 1, 27, 0),
  f('apple', 'Apple', '1 medium', 95, 0, 25, 0),
  f('blueberries', 'Blueberries', '1 cup', 84, 1, 21, 0),
  f('pb', 'Peanut Butter', '2 tbsp', 190, 7, 7, 16),
  f('toast', 'Whole Wheat Toast', '2 slices', 160, 8, 28, 2),
  f('bagel', 'Bagel', '1 bagel', 270, 10, 53, 2),
  f('whey', 'Whey Protein Shake', '1 scoop', 120, 24, 3, 1),
  f('milk', 'Milk (2%)', '1 cup', 122, 8, 12, 5),
  f('almond_milk', 'Almond Milk', '1 cup', 39, 1, 3, 3),
  f('coffee', 'Coffee w/ Cream', '1 mug', 50, 1, 1, 5),
  f('chicken', 'Chicken Breast', '6 oz', 280, 53, 0, 6),
  f('chicken_thigh', 'Chicken Thigh', '6 oz', 350, 42, 0, 19),
  f('beef', 'Ground Beef 90/10', '6 oz', 340, 39, 0, 19),
  f('steak', 'Sirloin Steak', '8 oz', 460, 62, 0, 22),
  f('salmon', 'Salmon', '6 oz', 350, 38, 0, 21),
  f('tuna', 'Canned Tuna', '1 can', 120, 26, 0, 1),
  f('turkey', 'Turkey Breast', '4 oz', 135, 30, 0, 1),
  f('shrimp', 'Shrimp', '6 oz', 170, 34, 2, 2),
  f('tofu', 'Firm Tofu', '1/2 block', 180, 20, 4, 10),
  f('rice', 'White Rice', '1 cup cooked', 205, 4, 45, 0),
  f('brown_rice', 'Brown Rice', '1 cup cooked', 216, 5, 45, 2),
  f('pasta', 'Pasta', '2 cups cooked', 400, 14, 80, 2),
  f('potato', 'Potato', '1 large', 280, 7, 64, 0),
  f('sweet_potato', 'Sweet Potato', '1 medium', 112, 2, 26, 0),
  f('quinoa', 'Quinoa', '1 cup cooked', 222, 8, 39, 4),
  f('tortilla', 'Flour Tortilla', '1 large', 210, 6, 36, 5),
  f('broccoli', 'Broccoli', '1 cup', 55, 4, 11, 1),
  f('salad', 'Side Salad', '1 bowl', 80, 2, 8, 5),
  f('spinach', 'Spinach', '2 cups', 14, 2, 2, 0),
  f('avocado', 'Avocado', '1/2 fruit', 160, 2, 9, 15),
  f('olive_oil', 'Olive Oil', '1 tbsp', 119, 0, 0, 14),
  f('almonds', 'Almonds', '1 oz', 164, 6, 6, 14),
  f('cheese', 'Cheddar Cheese', '1 oz', 113, 7, 0, 9),
  f('cottage', 'Cottage Cheese', '1 cup', 206, 28, 8, 9),
  f('pizza', 'Pizza', '2 slices', 570, 24, 66, 22),
  f('burger', 'Cheeseburger', '1 burger', 535, 30, 40, 28),
  f('burrito', 'Chicken Burrito', '1 burrito', 750, 45, 80, 25),
  f('sushi', 'Sushi Roll', '8 pieces', 350, 14, 58, 7),
  f('fries', 'French Fries', 'medium', 365, 4, 48, 17),
  f('protein_bar', 'Protein Bar', '1 bar', 210, 20, 23, 7),
  f('rice_cakes', 'Rice Cakes', '2 cakes', 70, 2, 15, 0),
  f('granola', 'Granola', '1/2 cup', 300, 7, 37, 14),
  f('dark_choc', 'Dark Chocolate', '1 oz', 170, 2, 13, 12),
  f('ice_cream', 'Ice Cream', '1 cup', 275, 5, 31, 15),
  f('beer', 'Beer', '12 oz', 155, 2, 13, 0),
  f('soda', 'Soda', '12 oz', 140, 0, 39, 0),
  f('orange_juice', 'Orange Juice', '1 cup', 112, 2, 26, 0),
  f('hummus', 'Hummus', '1/4 cup', 100, 5, 9, 6),
]

export const TRASH_TALK = [
  'Is that your warm-up?',
  "You're not locked in. I am.",
  'Gym called, it misses you',
  'Bet. Watch this.',
  'Respect. Now get back to work',
  'GG coming soon',
  'Enjoy second place',
  "That's cute. Check my numbers.",
]
export const REACTIONS = ['🔥', '💪', '😤', '🐐', '😂', '👀']

export const AVATARS = ['🦁', '🐺', '🦍', '🐻', '🦅', '🐯', '🦈', '🐉', '🦊', '🐗', '🦬', '⚡']

export const MOCK_DISCOVER = [
  { id: 'u_noah', name: 'Noah Kim', handle: '@noahlifts', avatar: '🦅', color: '#60a5fa' },
  { id: 'u_lena', name: 'Lena Park', handle: '@lenasquats', avatar: '🦊', color: '#f472b6' },
  { id: 'u_omar', name: 'Omar Haddad', handle: '@omarpr', avatar: '🦬', color: '#facc15' },
]
