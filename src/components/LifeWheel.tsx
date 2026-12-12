import React from "react";
import Svg, { Path, Text as SvgText, TSpan } from "react-native-svg";
import { LifeSection } from "../storage/profile";
const CENTER = 220,
  RADIUS = 170;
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
      viewBox="0 0 440 440"
      accessibilityLabel="Wheel of Life. Ten levels per section."
    >
      {sections.map((section, index) => {
        const start = -Math.PI / 2 + index * angle,
          label = point(RADIUS + 25, start + angle / 2);
        label.x = Math.max(50, Math.min(390, label.x));
        const words = section.name.trim() || `Section ${index + 1}`;
        const split =
          words.length > 14
            ? words.lastIndexOf(" ", 14) > 0
              ? words.lastIndexOf(" ", 14)
              : 14
            : words.length;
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
            <SvgText
              x={label.x}
              y={label.y - (split < words.length ? 5 : 0)}
              fill="#15213B"
              fontSize={11}
              fontWeight="600"
              textAnchor="middle"
            >
              <TSpan x={label.x}>{words.slice(0, split)}</TSpan>
              {split < words.length && (
                <TSpan x={label.x} dy={14}>
                  {words.slice(split).trim()}
                </TSpan>
              )}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
