export const initial = {
  name: "Mounting plate",
  length: 60,
  width: 24,
  height: 4,
  holes: 2,
  diameter: 4,
};
export function plate(p) {
  const { length: l, width: w, height: h, holes: n, diameter: d } = p;
  if ([l, w, h].some((v) => !Number.isFinite(v) || v <= 0 || v > 2000))
    throw Error("Use positive dimensions up to 2000 mm.");
  if (n && (d <= 0 || d >= Math.min(l, w) / 2))
    throw Error(
      "Those holes would overlap or break through the edge. Try a smaller diameter.",
    );
  const x = l / 4,
    y = w / 4;
  const points = {
    0: [],
    1: [[0, 0]],
    2: [
      [-x, 0],
      [x, 0],
    ],
    4: [
      [-x, -y],
      [x, -y],
      [-x, y],
      [x, y],
    ],
  }[n];
  return (
    'units("mm")\nmount = box(' +
    [l, w, h].join(", ") +
    ")" +
    (n
      ? "\n  | cut(cyl(" +
        d / 2 +
        ", " +
        (h + 2) +
        "), at=[" +
        points.map(([a, b]) => "(" + a + ", " + b + ", 0)").join(", ") +
        "])"
      : "")
  );
}
export function interpret(text, current) {
  const t = text.toLowerCase().trim().replace(/[.!]$/, "");
  const match = t.match(
    /^(?:(?:make|create|build)\s+)?(?:a\s+)?(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:mm\s*)?(?:mounting )?(plate|box)(?: with (0|1|2|4) holes?)?$/,
  );
  if (match)
    return {
      ...initial,
      name: match[4] === "box" ? "Box" : "Mounting plate",
      length: +match[1],
      width: +match[2],
      height: +match[3],
      holes: +(match[5] || 0),
    };
  if (!current) return null;
  const p = { ...current };
  const dim = t.match(
    /^(?:(?:make|set) (?:it |the plate )?(?:to )?)?(\d+(?:\.\d+)?)\s*(?:mm\s*)?(thick|wide|long)$/,
  );
  const holes = t.match(
    /^(?:add|use|set) (one|two|four|1|2|4)(?: mounting)? holes?$/,
  );
  const dia = t.match(
    /^make (?:the )?holes (\d+(?:\.\d+)?)\s*mm(?: wide| in diameter)?$/,
  );
  if (dim)
    p[{ thick: "height", wide: "width", long: "length" }[dim[2]]] = +dim[1];
  else if (holes) p.holes = { one: 1, two: 2, four: 4 }[holes[1]] || +holes[1];
  else if (dia) p.diameter = +dia[1];
  else if (t === "remove holes" || t === "remove the holes") p.holes = 0;
  else return null;
  return p;
}
