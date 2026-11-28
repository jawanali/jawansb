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
  [['chips'], 160], [['crackers'], 130], [['fries'], 365],
  // meals
  [['burrito bowl', 'chipotle bowl'], 650], [['nachos'], 600], [['enchiladas'], 550], [['fajitas'], 500], [['chips and salsa'], 300], [['salsa'], 20], [['guacamole', 'guac'], 230], [['queso'], 200],
  [['sushi', 'sushi roll', 'roll'], 300], [['sashimi'], 200], [['poke', 'poke bowl'], 550], [['pho'], 450], [['ramen bowl'], 500], [['pad thai'], 650], [['curry', 'thai curry', 'chicken curry'], 550],
  [['dal', 'daal', 'lentils'], 230], [['butter chicken', 'chicken tikka masala', 'tikka masala'], 490], [['samosa', 'samosas'], 260], [['pakora', 'pakoras'], 200], [['aloo gobi'], 250], [['saag', 'palak paneer'], 300], [['paneer'], 300], [['raita'], 70], [['qorma', 'korma'], 500],
  [['spaghetti', 'spaghetti and meatballs'], 650], [['mac and cheese', 'mac n cheese'], 500], [['lasagna'], 600], [['ravioli'], 450], [['alfredo', 'fettuccine alfredo'], 900], [['meatballs'], 300],
  [['caesar salad'], 450], [['grain bowl'], 550], [['stir fry'], 450], [['dumplings', 'gyoza', 'momos'], 350], [['spring rolls', 'egg rolls'], 300], [['orange chicken'], 500], [['lo mein', 'chow mein'], 550],
  [['shawarma'], 600], [['gyro'], 600], [['falafel'], 330], [['pita and hummus'], 400], [['chicken and rice', 'halal cart', 'halal'], 800], [['kebab plate'], 700],
  [['fried chicken', 'chicken tenders', 'tenders', 'nuggets', 'chicken nuggets'], 450], [['wings', 'chicken wings'], 600], [['grilled chicken'], 280], [['pork chop'], 350], [['ribs'], 700], [['brisket'], 450], [['meatloaf'], 400],
  [['fish', 'salmon fillet', 'cod', 'tilapia'], 250], [['fish and chips'], 900], [['tacos al pastor'], 450], [['grilled cheese'], 450], [['blt'], 450], [['club sandwich'], 600], [['sub', 'hoagie', 'subway'], 600],
  [['hot pocket'], 300], [['frozen pizza'], 900], [['instant noodles', 'cup noodles', 'cup of noodles'], 380], [['soup and sandwich'], 600], [['chili'], 350], [['stew'], 400],
  [['steamed vegetables', 'vegetables', 'veggies', 'broccoli'], 60], [['corn'], 90], [['mashed potatoes'], 240], [['sweet potato'], 115], [['baked potato'], 160], [['coleslaw'], 150], [['side salad'], 100],
  // snacks and sweets
  [['popcorn'], 250], [['pretzels'], 220], [['trail mix'], 290], [['candy', 'candy bar', 'snickers'], 250], [['gummies', 'gummy bears'], 140], [['ice cream'], 270], [['cake', 'slice of cake'], 350],
  [['brownie'], 230], [['pie', 'slice of pie'], 400], [['cupcake'], 250], [['cheesecake'], 400], [['churro'], 230], [['milkshake'], 600], [['frozen yogurt', 'froyo'], 250], [['protein cookie'], 200],
  [['string cheese'], 80], [['cheese and crackers'], 250], [['beef jerky', 'jerky'], 120], [['apple with peanut butter'], 285], [['rice cakes'], 70], [['edamame'], 190],
  // drinks
  [['beer'], 155], [['ipa'], 200], [['wine', 'glass of wine'], 125], [['cocktail', 'margarita'], 250], [['shot', 'shot of whiskey', 'whiskey', 'vodka', 'tequila'], 100], [['seltzer', 'hard seltzer', 'white claw'], 100],
  [['lemonade'], 120], [['sweet tea'], 90], [['boba', 'bubble tea', 'milk tea'], 350], [['kombucha'], 50], [['sports drink', 'gatorade'], 140], [['diet coke', 'diet soda', 'coke zero', 'water', 'sparkling water'], 0], [['soup'], 200], [['miso soup', 'miso'], 40], [['dosa'], 170], [['paratha'], 260], [['naan'], 260], [['roti', 'chapati'], 110], [['halwa puri'], 700], [['chana'], 270], [['nihari'], 600], [['kebab', 'kabab'], 250]
];
const XP_NUMS = {a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, half: .5, quarter: .25, couple: 2, 'a couple of': 2, 'a few': 3, few: 3, some: 1, double: 2, triple: 3};
const XP_FOOD_IDX = XP_FOODS.flatMap(([names, kcal]) => names.map(n => [n, kcal])).sort((a, b) => b[0].length - a[0].length);
const XP_FOOD_JOINED = XP_FOOD_IDX.map(([n]) => n).filter(n => / (and|with|n) /.test(n));   // dishes with "and" in the name stay one thing
function xpFood(text, manual = {}) {
  let low = (text || '').toLowerCase(); XP_FOOD_JOINED.forEach(n => { low = low.split(n).join(n.replace(/ /g, '_')); });
  const parts = low.split(/,|;|\n|\+|&|\band\b|\bwith\b|\bplus\b/).map(s => s.trim().replace(/_/g, ' ')).filter(Boolean);
  let drink = false;   // milk or cream right after coffee or tea is a splash, not a glass
  const items = parts.map(part => {
    if (manual[part] != null) return {part, kcal: manual[part], manual: true};
    let q = 1, s = part;
    const num = s.match(/^(\d+\s*\/\s*\d+|\d*\.?\d+)\s*(x\s+)?/);
    if (num) { q = num[1].includes('/') ? num[1].split('/').reduce((a, b) => +a / +b) : +num[1]; s = s.slice(num[0].length); }
    else { const w = Object.keys(XP_NUMS).sort((a, b) => b.length - a.length).find(w => s.startsWith(w + ' ')); if (w) { q = XP_NUMS[w]; s = s.slice(w.length + 1); } }
    s = ' ' + s.replace(/\b(an?|of|the|some|my|cups?|slices?|pieces?|bowls?|glass(es)?|mugs?|servings?|strips?|links?|large|small|medium|big|little|tbsp|tsp|scoops?)\b/g, ' ').replace(/\s+/g, ' ') + ' ';
    // the food named last is usually the dish ("chicken burrito" is a burrito); the longest name wins a tie
    let hit = null, end = -1;
    for (const f of XP_FOOD_IDX) { const n = f[0]; let i = s.lastIndexOf(' ' + n + ' '); if (i < 0) i = s.lastIndexOf(' ' + n + 's '); if (i < 0) continue; const e = i + n.length; if (e > end || (e === end && n.length > hit[0].length)) { hit = f; end = e; } }
    const splash = drink && hit && /^(milk|skim milk|oat milk|almond milk)$/.test(hit[0]) && !num;
    drink = !!hit && /coffee|tea|latte|espresso|cold brew/.test(hit[0]);
    return {part, kcal: hit ? (splash ? 20 : q * hit[1]) : null};
  });
  return {items, kcal: items.reduce((a, i) => a + (i.kcal || 0), 0)};
}
