// Real photos for the menu dishes, by dish name.
// Source: Wikimedia Commons (free licences, e.g. CC BY-SA). Credit is shown
// under the menu. A dish without a photo here (e.g. one the manager adds)
// falls back to its emoji.
const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/thumb/';

// [folder/file] as stored on Wikimedia Commons
const FILES = {
  'Chicken Corn Soup': '4/4b/Corn_soup.jpg',
  'Samosa Platter': "c/c4/Samosas%2C_snack_food_at_Wikipedia%27s_16th_Birthday_celebration_in_Chittagong_%2801%29.jpg",
  'Dynamite Prawns': '7/75/2016-07-07._Red_Lobster._%2827653546223%29.jpg',
  'Garlic Bread': '5/59/Garlicbread.jpg',
  'Chicken Karahi': 'b/be/Punjabi_Chicken_Karahi.JPG',
  'Mutton Biryani': '5/5a/%22Hyderabadi_Dum_Biryani%22.jpg',
  'Beef Burger': '0/0b/RedDot_Burger.jpg',
  'Fajita Pizza': '9/91/Pizza-3007395.jpg',
  'Grilled Fish': '1/19/Fish_stuffed_with_Thai_herbs.jpg',
  'Alfredo Pasta': '9/91/Fettuccine_Alfredo_originals.jpg',
  'Gulab Jamun': 'c/c1/Gulab-jamun-wallpaper-1.jpg',
  'Molten Lava Cake': '6/6b/Chocolate_Fondant.jpg',
  Kheer: '4/46/Kheer.jpg',
  'Mint Margarita': 'b/b7/Lemon_%26_Mint.jpg',
  'Kashmiri Chai': '4/4e/The_Great_Kashmiri_Salt_tea.png',
  'Mango Lassi': 'f/f1/Salt_lassi.jpg',
};

// Returns a 330px-wide photo URL for the dish, or null if we have none.
export function photoFor(name) {
  const path = FILES[name];
  if (!path) return null;
  const file = path.split('/').pop();
  return `${COMMONS}${path}/330px-${file}`;
}

export const PHOTO_CREDIT = 'Food photos: Wikimedia Commons (CC licences)';
