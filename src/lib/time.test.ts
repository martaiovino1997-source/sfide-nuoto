import { formatTime, parseTime } from './time';

test.each([
  ['31,45', 3145],
  ['31.45', 3145],
  [' 1:02,30 ', 6230],
  ['31', 3100],
  ['31,4', 3140],
  ['61,00', 6100],
  ['1:02.3', 6230],
  ['9:59,99', 59999],
])('parseTime(%j) = %d', (s, cs) => {
  expect(parseTime(s)).toBe(cs);
});

test.each(['abc', '', '0', '0,00', '1:75,00', '12:00,00', '31,456', '-31,00', '31,,4', '1:2:3'])(
  'parseTime(%j) is null',
  (s) => {
    expect(parseTime(s)).toBeNull();
  },
);

test.each([
  [3145, '31,45'],
  [6230, '1:02,30'],
  [905, '9,05'],
  [6000, '1:00,00'],
])('formatTime(%d) = %s', (cs, s) => {
  expect(formatTime(cs)).toBe(s);
});
