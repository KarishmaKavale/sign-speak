// Single source of truth for every gesture SignSpeak understands.
// type: "static"  -> one hand, held still
//       "dynamic" -> one hand, moving (wave, circle, wag, shake)
//       "two"     -> both hands together
// `how` is the short instruction shown to the user in the gesture library.

export const CATEGORIES = [
  "Essentials",
  "Greetings",
  "Needs",
  "Feelings",
  "Actions",
  "People",
  "Numbers",
  "Two Hands",
];

export const GESTURES = [
  // ───────── Essentials (original 7 + question words)
  { id: "HELLO", emoji: "✋", category: "Greetings", type: "static", how: "Open hand, fingers up" },
  { id: "STOP", emoji: "✊", category: "Essentials", type: "static", how: "Closed fist, thumb tucked" },
  { id: "HELP", emoji: "☝️", category: "Essentials", type: "static", how: "Index finger straight up" },
  { id: "YES", emoji: "👍", category: "Essentials", type: "static", how: "Fist, thumb pointing up" },
  { id: "NO", emoji: "👎", category: "Essentials", type: "static", how: "Fist, thumb pointing down" },
  { id: "THANK YOU", emoji: "✌️", category: "Greetings", type: "static", how: "Index + middle finger up, spread apart" },
  { id: "I LOVE YOU", emoji: "🤟", category: "Feelings", type: "static", how: "Thumb, index and pinky out" },
  { id: "MAYBE", emoji: "🤷", category: "Essentials", type: "static", how: "Fist, thumb pointing sideways" },
  { id: "QUESTION", emoji: "❓", category: "Essentials", type: "static", how: "Index finger hooked, pointing up" },
  { id: "OK", emoji: "👌", category: "Essentials", type: "static", how: "Thumb touches index, other 3 fingers up" },
  { id: "PROMISE", emoji: "🤙", category: "Essentials", type: "static", how: "Only pinky finger up" },
  { id: "DON'T", emoji: "☝️", category: "Essentials", type: "dynamic", how: "Index finger up, wag left-right" },

  // ───────── Greetings
  { id: "GOODBYE", emoji: "👋", category: "Greetings", type: "dynamic", how: "Open hand, wave left-right" },
  { id: "WELCOME", emoji: "🙌", category: "Greetings", type: "static", how: "Flat hand sideways, thumb across palm" },
  { id: "PLEASE", emoji: "🙏", category: "Greetings", type: "dynamic", how: "Open hand, draw a circle" },
  { id: "SORRY", emoji: "😔", category: "Greetings", type: "dynamic", how: "Fist, draw a circle" },
  { id: "WAIT", emoji: "🖐️", category: "Greetings", type: "static", how: "Open hand held sideways" },
  { id: "CALM DOWN", emoji: "😌", category: "Greetings", type: "static", how: "Open hand, fingers pointing down" },
  { id: "CALL ME", emoji: "📞", category: "Greetings", type: "static", how: "Thumb + pinky out (shaka), held sideways" },
  { id: "COOL", emoji: "🤘", category: "Greetings", type: "static", how: "Index + pinky up, thumb tucked" },
  { id: "RELAX", emoji: "🤙", category: "Greetings", type: "static", how: "Thumb + pinky out (shaka), pointing up" },
  { id: "GOOD LUCK", emoji: "🤞", category: "Greetings", type: "static", how: "Index + middle crossed / touching" },

  // ───────── Needs
  { id: "WATER", emoji: "💧", category: "Needs", type: "static", how: "Three fingers up (W), pinky folded" },
  { id: "DRINK", emoji: "🥤", category: "Needs", type: "static", how: "Three fingers (W) pointing sideways" },
  { id: "THIRSTY", emoji: "🥵", category: "Needs", type: "static", how: "Three fingers (W) pointing down" },
  { id: "EAT", emoji: "🍽️", category: "Needs", type: "static", how: "All fingertips bunched to thumb, pointing up" },
  { id: "FOOD", emoji: "🍛", category: "Needs", type: "static", how: "All fingertips bunched to thumb, pointing down" },
  { id: "MORE", emoji: "➕", category: "Needs", type: "static", how: "All fingertips bunched to thumb, pointing sideways" },
  { id: "HUNGRY", emoji: "🤤", category: "Needs", type: "static", how: "Curved claw hand pointing down" },
  { id: "BATHROOM", emoji: "🚻", category: "Needs", type: "static", how: "Three fingers up with thumb stretched out" },
  { id: "SLEEP", emoji: "😴", category: "Needs", type: "static", how: "Thumb + pinky out (shaka), pointing down" },
  { id: "TIRED", emoji: "🥱", category: "Needs", type: "static", how: "Closed fist hanging down" },
  { id: "GIVE", emoji: "🤲", category: "Needs", type: "static", how: "Cupped hand, fingers together" },
  { id: "LITTLE", emoji: "🤏", category: "Needs", type: "static", how: "Pinch thumb + index, others folded" },
  { id: "NEED", emoji: "🙋", category: "Needs", type: "static", how: "L-shape: index up, thumb out" },
  { id: "PAIN", emoji: "🤕", category: "Needs", type: "two", how: "Both hands: index fingers pointing at each other" },

  // ───────── Feelings
  { id: "ANGRY", emoji: "😠", category: "Feelings", type: "static", how: "Spread claw hand, pointing up" },
  { id: "BAD", emoji: "👿", category: "Feelings", type: "static", how: "Index + pinky (horns) pointing down" },
  { id: "STRONG", emoji: "💪", category: "Feelings", type: "static", how: "Fist held sideways" },
  { id: "UNDERSTAND", emoji: "💡", category: "Feelings", type: "dynamic", how: "Fist, shake up-and-down" },

  // ───────── Actions
  { id: "GO", emoji: "➡️", category: "Actions", type: "static", how: "L-shape pointing sideways" },
  { id: "COME", emoji: "🫴", category: "Actions", type: "static", how: "Index finger hooked, pointing sideways" },
  { id: "WALK", emoji: "🚶", category: "Actions", type: "static", how: "Index + middle (V) pointing down" },
  { id: "LOOK", emoji: "👀", category: "Actions", type: "static", how: "V-fingers pointing sideways" },
  { id: "SEE", emoji: "🔍", category: "Actions", type: "static", how: "V-fingers pointing at the camera" },
  { id: "SIT", emoji: "🪑", category: "Actions", type: "static", how: "Flat hand down, thumb across palm" },

  // ───────── People
  { id: "ME", emoji: "🫵", category: "People", type: "static", how: "Index finger pointing at the camera" },
  { id: "YOU", emoji: "👉", category: "People", type: "static", how: "Index finger pointing sideways" },
  { id: "HERE", emoji: "👇", category: "People", type: "static", how: "Index finger pointing down" },
  { id: "FAMILY", emoji: "👨‍👩‍👧", category: "People", type: "two", how: "Both hands: I-love-you sign" },
  { id: "US", emoji: "🧑‍🤝‍🧑", category: "People", type: "two", how: "Both hands: index fingers up, side by side" },
  { id: "EVERYONE", emoji: "🌍", category: "People", type: "two", how: "Both open hands up, held wide apart" },
  { id: "TOGETHER", emoji: "🤝", category: "People", type: "two", how: "Both fists touching" },

  // ───────── Numbers
  { id: "THREE", emoji: "3️⃣", category: "Numbers", type: "static", how: "Thumb, index and middle out" },
  { id: "FOUR", emoji: "4️⃣", category: "Numbers", type: "static", how: "Four fingers up, thumb across palm" },
  { id: "SEVEN", emoji: "7️⃣", category: "Numbers", type: "static", how: "Thumb touches ring finger, others up" },
  { id: "EIGHT", emoji: "8️⃣", category: "Numbers", type: "static", how: "Thumb touches middle finger, others up" },

  // ───────── Two Hands
  { id: "NAMASTE", emoji: "🙏", category: "Two Hands", type: "two", how: "Both open hands up, palms pressed together" },
  { id: "GREAT", emoji: "👍👍", category: "Two Hands", type: "two", how: "Both thumbs up" },
  { id: "TERRIBLE", emoji: "👎👎", category: "Two Hands", type: "two", how: "Both thumbs down" },
  { id: "PEACE", emoji: "☮️", category: "Two Hands", type: "two", how: "Both hands: V sign" },
  { id: "PERFECT", emoji: "👌👌", category: "Two Hands", type: "two", how: "Both hands: OK sign" },
  { id: "TIME OUT", emoji: "⏸️", category: "Two Hands", type: "two", how: "Both open hands sideways, close together" },
];

export const GESTURE_BY_ID = Object.fromEntries(GESTURES.map((g) => [g.id, g]));

export const TOTAL_GESTURES = GESTURES.length;
