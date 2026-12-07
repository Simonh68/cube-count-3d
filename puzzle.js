const minimumTotal = {3: 8, 4: 20, 5: 40, 7: 100};

function randomIndex(length) {
  return Math.floor(Math.random() * length);
}

// Sample a feasible quartet before choosing the answer, so its numerical rank gives no hint.
function nearbyCounts(size, initialTotal) {
  const offsets = [0];
  const maxGap = Math.ceil(size / 2);
  while (offsets.length < 4) {
    offsets.push(offsets[offsets.length - 1] + 1 + randomIndex(maxGap));
  }
  const lowest = Math.max(minimumTotal[size],
    Math.min(size ** 3 - offsets[3], initialTotal - offsets[randomIndex(4)]));
  return offsets.map(offset => lowest + offset);
}

// Adding or removing an exposed top cube preserves the solid, stepped stack at every edit.
function adjustStack(heights, difference) {
  const size = heights.length;
  const step = Math.sign(difference);
  for (let remaining = Math.abs(difference); remaining > 0; remaining--) {
    const corners = [];
    for (let x = 0; x < size; x++) {
      for (let z = 0; z < size; z++) {
        const height = heights[x][z];
        const editable = step > 0
          ? height < Math.min(heights[x - 1]?.[z] ?? size, heights[x][z - 1] ?? size)
          : height > Math.max(heights[x + 1]?.[z] ?? 0, heights[x][z + 1] ?? 0);
        if (editable) corners.push([x, z]);
      }
    }
    const [x, z] = corners[randomIndex(corners.length)];
    heights[x][z] += step;
  }
}

// Heights decrease away from the back corner. Every occupied column rests on the floor.
export function makePuzzle(size) {
  const heights = Array.from({length: size}, () => Array(size).fill(0));
  let initialTotal;
  do {
    initialTotal = 0;
    for (let x = 0; x < size; x++) {
      for (let z = 0; z < size; z++) {
        const cap = Math.min(x ? heights[x - 1][z] : size, z ? heights[x][z - 1] : size);
        heights[x][z] = Math.max(0, cap - randomIndex(size === 7 ? 3 : 2));
        initialTotal += heights[x][z];
      }
    }
  } while (initialTotal < minimumTotal[size]);

  const choices = nearbyCounts(size, initialTotal);
  const total = choices[randomIndex(choices.length)];
  adjustStack(heights, total - initialTotal);
  for (let i = choices.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }

  const cubes = [];
  const offset = (size - 1) / 2;
  heights.forEach((column, x) => column.forEach((height, z) => {
    for (let y = 0; y < height; y++) cubes.push([x - offset, y + 0.5, z - offset]);
  }));
  return {size, heights, total, cubes, choices};
}
