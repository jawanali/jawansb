/* ===== EXPRO: a rough calorie guess for what you ate, from a built-in list of common foods (no AI, nothing sent anywhere).
   You type something like "2 eggs, toast with butter, half an avocado". It splits that at commas / "and" / "with" / "+",
   reads a number in front ("2", "half", "a couple", "1/2"), finds the food, and multiplies by one usual serving.
   Anything it doesn't know gets a box where you type the calories yourself.
   Each entry: [names it answers to (longest match wins), calories in one usual serving]. --- */
const XP_FOODS = [
  [['egg', 'eggs'], 75], [['egg white', 'egg whites'], 17], [['omelet', 'omelette'], 250], [['scrambled eggs'], 180], [['fried egg'], 90], [['boiled egg', 'hard boiled egg'], 75],
  [['toast', 'slice of toast', 'slice of bread', 'bread'], 80], [['english muffin'], 135], [['bagel'], 280], [['croissant'], 230], [['muffin'], 380], [['biscuit'], 210], [['waffle', 'waffles'], 200],
  [['pancake', 'pancakes'], 90], [['french toast'], 230], [['tortilla'], 140], [['pita'], 165], [['english breakfast'], 800],
  [['butter'], 100], [['margarine'], 75], [['cream cheese'], 100], [['peanut butter', 'pb'], 190], [['almond butter'], 195], [['jam', 'jelly'], 50], [['honey'], 64], [['maple syrup', 'syrup'], 105], [['nutella'], 200],
  [['bacon', 'strip of bacon', 'bacon strips'], 45], [['sausage', 'sausages', 'sausage link'], 85], [['sausage patty'], 190], [['ham'], 70], [['turkey bacon'], 35], [['hash brown', 'hash browns'], 150], [['home fries'], 200],
  [['oatmeal', 'oats', 'porridge'], 160], [['overnight oats'], 300], [['cereal', 'bowl of cereal'], 200], [['granola'], 240], [['cheerios'], 140], [['corn flakes'], 150], [['grits'], 150],
  [['yogurt', 'yoghurt'], 150], [['greek yogurt'], 130], [['cottage cheese'], 110], [['smoothie'], 250], [['protein shake', 'shake'], 160], [['protein bar'], 210], [['granola bar'], 120],
  [['milk', 'glass of milk'], 120], [['skim milk'], 85], [['oat milk'], 120], [['almond milk'], 40], [['orange juice', 'oj', 'juice'], 110], [['apple juice'], 115],
  [['coffee', 'black coffee', 'cup of coffee'], 2], [['coffee with milk'], 30], [['coffee with cream', 'cream'], 50], [['latte'], 190], [['cappuccino'], 120], [['iced coffee'], 80], [['cold brew'], 5], [['espresso'], 3], [['mocha'], 290], [['frappuccino'], 380],
  [['tea', 'cup of tea'], 2], [['chai', 'chai latte'], 240], [['matcha', 'matcha latte'], 200], [['sugar', 'spoon of sugar', 'teaspoon of sugar'], 16], [['creamer'], 35], [['energy drink', 'red bull', 'monster'], 110], [['soda', 'coke', 'pepsi'], 140],
  [['banana', 'bananas'], 105], [['apple', 'apples'], 95], [['orange', 'oranges'], 60], [['avocado', 'avocados'], 240], [['berries', 'blueberries', 'strawberries', 'raspberries'], 70], [['grapes'], 100],
  [['mango'], 200], [['pear'], 100], [['peach'], 60], [['pineapple'], 80], [['melon', 'watermelon', 'cantaloupe'], 60], [['kiwi'], 45], [['dates'], 130], [['raisins'], 120], [['fruit', 'fruit cup', 'fruit salad'], 90],
  [['cheese', 'slice of cheese'], 110], [['cheddar'], 115], [['mozzarella'], 85], [['feta'], 75], [['parmesan'], 110],
  [['tomato', 'tomatoes'], 22], [['spinach'], 10], [['mushrooms'], 20], [['onion', 'onions'], 45], [['peppers', 'bell pepper'], 30], [['salad'], 150], [['beans', 'baked beans'], 200], [['potato', 'potatoes'], 160],
  [['rice'], 205], [['fried rice'], 330], [['noodles', 'ramen'], 380], [['pasta'], 220], [['leftovers', 'leftover'], 450], [['biryani'], 500], [['karahi'], 550], [['haleem'], 400],
  [['chicken', 'chicken breast'], 230], [['salmon'], 280], [['smoked salmon', 'lox'], 100], [['tuna'], 120], [['steak'], 450], [['ground beef'], 280], [['tofu'], 180], [['shrimp'], 100],
  [['nuts', 'almonds', 'walnuts', 'cashews', 'peanuts'], 170], [['chia seeds'], 140], [['flax'], 55], [['hummus'], 70],
  [['breakfast sandwich', 'egg sandwich', 'egg mcmuffin', 'mcmuffin'], 350], [['bacon egg and cheese', 'bec', 'bacon egg cheese'], 450], [['breakfast burrito'], 550], [['burrito'], 650], [['taco', 'tacos'], 200],
  [['sandwich'], 400], [['wrap'], 450], [['burger', 'hamburger', 'cheeseburger'], 550], [['pizza', 'slice of pizza', 'pizza slice'], 285], [['quesadilla'], 500], [['hot dog'], 290],
  [['donut', 'doughnut', 'doughnuts'], 260], [['danish', 'pastry'], 350], [['cinnamon roll'], 420], [['scone'], 400], [['pop tart', 'pop tarts'], 200], [['cookie', 'cookies'], 150], [['chocolate'], 210],
  [['chips'], 160], [['crackers'], 130], [['fries'], 365], [['soup'], 200], [['dosa'], 170], [['paratha'], 260], [['naan'], 260], [['roti', 'chapati'], 110], [['halwa puri'], 700], [['chana'], 270], [['nihari'], 600], [['kebab', 'kabab'], 250]
];
const XP_NUMS = {a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, half: .5, quarter: .25, couple: 2, 'a couple of': 2, 'a few': 3, few: 3, some: 1, double: 2, triple: 3};
const XP_FOOD_IDX = XP_FOODS.flatMap(([names, kcal]) => names.map(n => [n, kcal])).sort((a, b) => b[0].length - a[0].length);
function xpFood(text, manual = {}) {
  const parts = (text || '').toLowerCase().split(/,|;|\n|\+|&|\band\b|\bwith\b|\bplus\b/).map(s => s.trim()).filter(Boolean);
  let drink = false;   // milk or cream right after coffee or tea is a splash, not a glass
  const items = parts.map(part => {
    if (manual[part] != null) return {part, kcal: manual[part], manual: true};
    let q = 1, s = part;
    const num = s.match(/^(\d+\s*\/\s*\d+|\d*\.?\d+)\s*(x\s+)?/);
    if (num) { q = num[1].includes('/') ? num[1].split('/').reduce((a, b) => +a / +b) : +num[1]; s = s.slice(num[0].length); }
    else { const w = Object.keys(XP_NUMS).sort((a, b) => b.length - a.length).find(w => s.startsWith(w + ' ')); if (w) { q = XP_NUMS[w]; s = s.slice(w.length + 1); } }
    s = ' ' + s.replace(/\b(an?|of|the|some|my|cups?|slices?|pieces?|bowls?|glass(es)?|mugs?|servings?|strips?|links?|large|small|medium|big|little|tbsp|tsp|scoops?)\b/g, ' ').replace(/\s+/g, ' ') + ' ';
    const hit = XP_FOOD_IDX.find(([n]) => s.includes(' ' + n + ' ') || s.includes(' ' + n + 's '));
    const splash = drink && hit && /^(milk|skim milk|oat milk|almond milk)$/.test(hit[0]) && !num;
    drink = !!hit && /coffee|tea|latte|espresso|cold brew/.test(hit[0]);
    return {part, kcal: hit ? (splash ? 20 : q * hit[1]) : null};
  });
  return {items, kcal: items.reduce((a, i) => a + (i.kcal || 0), 0)};
}
