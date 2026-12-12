import React from "react";
import Svg, { G, Path, Text as SvgText, TSpan } from "react-native-svg";
import { LifeSection } from "../storage/profile";
const CENTER = 240,
  RADIUS = 180;
function wrapLabel(name: string, limit: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of name.split(/\s+/)) {
    if (line && line.length + word.length + 1 > limit) {
      lines.push(line);
      line = "";
    }
    let rest = word;
    const chunkSize = Math.ceil(word.length / Math.ceil(word.length / limit));
    while (rest.length > limit) {
      lines.push(rest.slice(0, chunkSize));
      rest = rest.slice(chunkSize);
    }
    line = line ? `${line} ${rest}` : rest;
  }
  if (line) lines.push(line);
  return lines;
}
function point(radius: number, angle: number) {
  return {
    x: CENTER + radius * Math.cos(angle),
    y: CENTER + radius * Math.sin(angle),
  };
}
function cell(start: number, end: number, inner: number, outer: number) {
  const a = point(outer, start),
    b = point(outer, end),
    c = point(inner, end),
    d = point(inner, start);
  return inner === 0
    ? `M ${CENTER} ${CENTER} L ${a.x} ${a.y} A ${outer} ${outer} 0 0 1 ${b.x} ${b.y} Z`
    : `M ${a.x} ${a.y} A ${outer} ${outer} 0 0 1 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 0 0 ${d.x} ${d.y} Z`;
}
export function LifeWheel({
  sections,
  onScore,
}: {
  sections: LifeSection[];
  onScore?: (id: string, score: number) => void;
}) {
  const angle = (Math.PI * 2) / sections.length;
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 480 480"
      accessibilityLabel="Wheel of Life. Ten levels per section."
    >
      {sections.map((section, index) => {
        const start = -Math.PI / 2 + index * angle,
          middle = start + angle / 2;
        const words = section.name.trim() || `Section ${index + 1}`;
        // Fit each title within its segment's share of the rim, with room for
        // wrapped lines outside the rings. Keep bottom-half titles upright.
        const available = 2 * (RADIUS + 18) * Math.sin(angle / 2) - 12;
        const longestWord = Math.max(
          ...words.split(/\s+/).map((word) => word.length),
        );
        const labelSize = Math.min(
          13,
          Math.max(10.5, available / (longestWord * 0.65)),
        );
        const lineHeight = labelSize + 2;
        const lines = wrapLabel(
          words,
          Math.max(8, Math.floor((available + 0.01) / (labelSize * 0.65))),
        );
        const label = point(
          RADIUS + 8 + (lines.length * lineHeight) / 2,
          middle,
        );
        let rotation = ((((middle * 180) / Math.PI + 90) % 360) + 360) % 360;
        if (rotation > 90 && rotation < 270) rotation -= 180;
        return (
          <React.Fragment key={section.id}>
            {Array.from({ length: 10 }, (_, ring) => (
              <Path
                key={ring}
                d={cell(
                  start,
                  start + angle,
                  (ring * RADIUS) / 10,
                  ((ring + 1) * RADIUS) / 10,
                )}
                fill={ring < section.score ? section.color : "#FFFFFF85"}
                stroke="#344D6E"
                strokeWidth={0.65}
                onPress={
                  onScore ? () => onScore(section.id, ring + 1) : undefined
                }
                accessibilityLabel={`${section.name}, level ${ring + 1} of 10`}
              />
            ))}
            <G
              transform={`translate(${label.x} ${label.y}) rotate(${rotation})`}
              pointerEvents="none"
            >
              <SvgText
                x={0}
                y={0}
                fill="#15213B"
                fontSize={labelSize}
                fontWeight="600"
                textAnchor="middle"
              >
                {lines.map((line, lineIndex) => (
                  <TSpan
                    key={lineIndex}
                    x={0}
                    y={
                      (lineIndex - (lines.length - 1) / 2) * lineHeight +
                      labelSize * 0.35
                    }
                  >
                    {line}
                  </TSpan>
                ))}
              </SvgText>
            </G>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
