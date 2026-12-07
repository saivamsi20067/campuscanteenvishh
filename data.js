export const DISHES = [
  {
    id: 'masala-dosa',
    name: 'Crispy Masala Dosa',
    category: 'South Indian Breakfast',
    price: 75,
    waitMinutes: 7,
    image: './assets/dishes/masala-dosa.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(253, 186, 116, 0.44) 100%)',
    description: 'Golden fermented rice-lentil crepe stuffed with spiced potato masala, served with coconut chutney & hot sambar.',
    ingredients: ['Parboiled Rice', 'Urad Dal', 'Potato Masala', 'Fresh Coconut', 'Toor Dal Sambar', 'Mustard Seeds', 'Curry Leaves', 'Ghee'],
    allergens: ['Dairy', 'Mustard'],
    dietary: ['Vegetarian']
  },
  {
    id: 'ghee-podi-idli',
    name: 'Ghee Podi Idli (3 pcs)',
    category: 'South Indian Breakfast',
    price: 60,
    waitMinutes: 4,
    image: './assets/dishes/ghee-podi-idli.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(254, 240, 138, 0.42) 100%)',
    description: 'Steamed fluffy rice-lentil cakes tossed in warm clarified butter, roasted gunpowder lentil podi & curry leaves.',
    ingredients: ['Steamed Idli Batter', 'Pure Cow Ghee', 'Roasted Chana & Urad Podi', 'Dry Red Chilies', 'Sesame Oil', 'Curry Leaves'],
    allergens: ['Dairy', 'Sesame'],
    dietary: ['Vegetarian', 'Gluten-Free']
  },
  {
    id: 'medu-vada',
    name: 'Medu Vada & Sambar (2 pcs)',
    category: 'South Indian Breakfast',
    price: 55,
    waitMinutes: 5,
    image: './assets/dishes/medu-vada.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(167, 243, 208, 0.44) 100%)',
    description: 'Crisp black-gram lentil doughnuts spiced with crushed black pepper and ginger, paired with drumstick sambar.',
    ingredients: ['Black Urad Dal', 'Black Peppercorns', 'Fresh Ginger', 'Green Chilies', 'Toor Dal Sambar', 'Coconut Chutney'],
    allergens: ['Mustard'],
    dietary: ['Vegan', 'Gluten-Free']
  },
  {
    id: 'filter-coffee',
    name: 'Kumbakonam Filter Coffee',
    category: 'Beverages',
    price: 35,
    waitMinutes: 2,
    image: './assets/dishes/filter-coffee.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.58) 0%, rgba(226, 232, 240, 0.46) 100%)',
    description: 'First-press Chikmagalur Arabica-chicory decoction poured high into frothy farm milk in a steel davara.',
    ingredients: ['80/20 Coffee-Chicory Decoction', 'Whole Milk', 'Cane Sugar'],
    allergens: ['Dairy'],
    dietary: ['Vegetarian', 'Gluten-Free']
  },
  {
    id: 'uttapam',
    name: 'Rava Onion Uttapam',
    category: 'South Indian Breakfast',
    price: 80,
    waitMinutes: 7,
    image: './assets/dishes/uttapam.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(187, 247, 208, 0.44) 100%)',
    description: 'Thick golden semolina-rice griddle pancake studded with caramelized onions, coriander, and green chilies.',
    ingredients: ['Bombay Rava (Semolina)', 'Rice Flour', 'Curd', 'Red Onions', 'Coriander', 'Green Chilies', 'Coconut Chutney'],
    allergens: ['Gluten', 'Dairy'],
    dietary: ['Vegetarian']
  },
  {
    id: 'bisi-bele-bath',
    name: 'Bisi Bele Bath Bowl',
    category: 'Rice & Mains',
    price: 85,
    waitMinutes: 6,
    image: './assets/dishes/bisi-bele-bath.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(254, 205, 211, 0.44) 100%)',
    description: 'Warm Karnataka-style spiced lentil & rice medley finished with ghee, roasted cashews & crunchy khara boondi.',
    ingredients: ['Sona Masoori Rice', 'Toor Dal', 'Tamarind Pulp', 'Bisi Bele Spice Blend', 'Cashew Nuts', 'Ghee', 'Besan Boondi'],
    allergens: ['Dairy', 'Tree Nuts'],
    dietary: ['Vegetarian', 'Gluten-Free']
  },
  {
    id: 'curd-rice',
    name: 'Tempered Curd Rice Bowl',
    category: 'Rice & Mains',
    price: 70,
    waitMinutes: 4,
    image: './assets/dishes/curd-rice.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(254, 215, 170, 0.44) 100%)',
    description: 'Cooling creamy yogurt rice tempered with mustard seeds, curry leaves, fresh pomegranate rubies & mango pickle.',
    ingredients: ['Steamed Rice', 'Fresh Curd (Yogurt)', 'Milk', 'Pomegranate Arils', 'Mustard Seeds', 'Curry Leaves', 'Mango Pickle'],
    allergens: ['Dairy', 'Mustard'],
    dietary: ['Vegetarian', 'Gluten-Free']
  },
  {
    id: 'malabar-parotta',
    name: 'Malabar Parotta & Veg Kurma',
    category: 'Rice & Mains',
    price: 105,
    waitMinutes: 9,
    image: './assets/dishes/malabar-parotta.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(254, 226, 226, 0.44) 100%)',
    description: 'Two flaky, multi-layered Kerala parottas served with rich coconut-cashew mixed vegetable kurma.',
    ingredients: ['Refined Wheat Flour', 'Coconut Milk', 'Cashew Paste', 'Carrots & Green Peas', 'Fennel & Cardamom', 'Curry Leaves'],
    allergens: ['Gluten', 'Tree Nuts'],
    dietary: ['Vegan']
  },
  {
    id: 'paneer-roll',
    name: 'Paneer Chettinad Kathi Roll',
    category: 'Quick Bites',
    price: 95,
    waitMinutes: 8,
    image: './assets/dishes/paneer-roll.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(254, 215, 170, 0.46) 100%)',
    description: 'Tawa-seared peppery Chettinad cottage cheese, mint-coriander chutney & pickled onions wrapped in warm paratha.',
    ingredients: ['Whole-Wheat Paratha', 'Fresh Paneer', 'Chettinad Pepper Spice', 'Mint Chutney', 'Pickled Red Onion', 'Yogurt'],
    allergens: ['Dairy', 'Gluten'],
    dietary: ['Vegetarian', 'High Protein']
  },
  {
    id: 'bun-maska-chai',
    name: 'Bun Maska & Masala Chai',
    category: 'Quick Bites',
    price: 50,
    waitMinutes: 4,
    image: './assets/dishes/bun-maska-chai.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(254, 243, 199, 0.46) 100%)',
    description: 'Warm toasted sweet milk bun slathered with salted butter alongside cardamom-ginger kadak masala chai.',
    ingredients: ['Milk Brioche Bun', 'Salted Butter', 'Assam Tea Leaves', 'Whole Milk', 'Fresh Ginger', 'Green Cardamom'],
    allergens: ['Gluten', 'Dairy'],
    dietary: ['Vegetarian']
  },
  {
    id: 'rose-badam-milk',
    name: 'Chilled Rose Badam Milk',
    category: 'Beverages',
    price: 65,
    waitMinutes: 3,
    image: './assets/dishes/rose-badam-milk.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(254, 215, 170, 0.44) 100%)',
    description: 'Chilled saffron-almond milk infused with Damask rose syrup and topped with crushed pistachios.',
    ingredients: ['Chilled Milk', 'Blanched Almonds', 'Pistachios', 'Rose Syrup', 'Cardamom', 'Dried Rose Petals'],
    allergens: ['Dairy', 'Tree Nuts'],
    dietary: ['Vegetarian', 'Gluten-Free']
  },
  {
    id: 'gulab-jamun',
    name: 'Warm Gulab Jamun Bowl (2 pcs)',
    category: 'Quick Bites',
    price: 60,
    waitMinutes: 3,
    image: './assets/dishes/gulab-jamun.jpg',
    gradient: 'linear-gradient(145deg, rgba(255, 255, 255, 0.56) 0%, rgba(253, 230, 138, 0.44) 100%)',
    description: 'Melt-in-mouth khoya dumplings soaked in warm saffron-cardamom syrup, finished with toasted cashews & pistachios.',
    ingredients: ['Milk Solids (Khoya)', 'Refined Flour', 'Cardamom Sugar Syrup', 'Saffron', 'Cashews & Pistachios', 'Ghee'],
    allergens: ['Dairy', 'Gluten', 'Tree Nuts'],
    dietary: ['Vegetarian']
  }
];

export const ALLERGENS = ['Dairy', 'Gluten', 'Tree Nuts', 'Sesame', 'Mustard'];

export const PICKUP_SLOTS = [
  { id: 'asap', label: 'ASAP (Live Kitchen Queue)', offsetMinutes: null },
  { id: 'slot-20', label: 'In 20 mins (Short Break)', offsetMinutes: 20 },
  { id: 'slot-45', label: 'In 45 mins (After Lecture)', offsetMinutes: 45 },
  { id: 'slot-90', label: 'In 90 mins (Lunch Slot)', offsetMinutes: 90 }
];
