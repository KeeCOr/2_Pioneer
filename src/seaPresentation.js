// Display-only values: never change movement, fuel or arrival calculations.
export function seaStyle(weatherId, latitude = 50) {
 const rough = weatherId === 'roughsea' || weatherId === 'rainy';
 return { rough, drift: rough ? 9 : 3, foam: rough ? .55 : .35,
  tint: rough ? '30,64,79' : latitude > 57 ? '32,117,125' : '24,73,112' };
}

export function wakeStyle(capacity = 25, speed = 0) {
 const size = Math.max(.8, Math.min(1.8, Math.sqrt(Math.max(1, capacity) / 55)));
 const pace = Math.max(0, Math.min(1.6, speed / .04));
 return { beam: 6 * size, length: (22 + pace * 27) * size,
  strength: Math.min(.75, .25 + pace * .22), lifetime: 6 + size * 2 };
}

export function wakeOpacity(age, lifetime) {
 return Math.max(0, Math.min(1, 1 - Math.max(0, age) / lifetime));
}
