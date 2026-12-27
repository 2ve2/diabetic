import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { colors, radius, resultColors } from '@/lib/theme';

// The drawings of the photo tips screen. Each one is a 120 x 120 tile.
// The foot is teal on purpose: it stands for no skin tone and cannot be read as a wound.
const LINE = 2.8;
const INK = colors.ink;
const TILE = resultColors.no_signs.bg;
const CREAM = resultColors.inconclusive.bg;
const FOOT = colors.primaryOnDark;

type ShapeProps = { fill?: string; stroke?: string; width?: number; dash?: string };

function Line({ d, fill = 'none', stroke = INK, width = LINE, dash }: ShapeProps & { d: string }) {
  return (
    <Path
      d={d}
      fill={fill}
      stroke={stroke}
      strokeWidth={width}
      strokeDasharray={dash}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

function Box({ x, y, w, h, r, fill = 'none', stroke = INK, width = LINE, dash }: ShapeProps & Record<'x' | 'y' | 'w' | 'h' | 'r', number>) {
  return (
    <Rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={r}
      fill={fill}
      stroke={stroke}
      strokeWidth={width}
      strokeDasharray={dash}
      strokeLinecap="round"
    />
  );
}

/** Thick rounded strokes with one outline around all of them: fingers, hands and sleeves. */
function Limb({ parts, fill }: { parts: [d: string, width: number][]; fill: string }) {
  return (
    <>
      {parts.map(([d, width]) => (
        <Line key={`outline ${d}`} d={d} width={width + 2 * LINE} />
      ))}
      {parts.map(([d, width]) => (
        <Line key={d} d={d} stroke={fill} width={width} />
      ))}
    </>
  );
}

const SOLE = 'M8 42C6 30 19 25 33 26C48 27 60 36 58 51C57 63 50 69 48 79C46 92 40 99 30 99C19 99 14 91 16 80C18 68 10 56 8 42Z';
const TOES = [
  [15, 14, 8.6, 10.5],
  [30.5, 11.5, 6, 8],
  [41.5, 15, 5.2, 7],
  [50.5, 21, 4.6, 6],
  [57.5, 29, 4, 5],
] as const;

type FootProps = { x: number; y: number; scale?: number; rotate?: number; fill?: string; stroke?: string; width?: number; creases?: boolean };

function Foot({ x, y, scale = 1, rotate = 0, fill = FOOT, stroke = INK, width = LINE, creases = true }: FootProps) {
  const line = width / scale;
  return (
    <G transform={`translate(${x} ${y}) rotate(${rotate} 30 50) scale(${scale})`}>
      {TOES.map(([cx, cy, rx, ry]) => (
        <Ellipse key={cx} cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={line} />
      ))}
      <Line d={SOLE} fill={fill} stroke={stroke} width={line} />
      {creases && (
        <G opacity={0.55}>
          <Line d="M22 44C26 37 42 38 46 47M24 86C27 91 34 91 37 86" stroke={colors.primaryDark} width={line * 0.9} />
        </G>
      )}
    </G>
  );
}

function Sparkle({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <Line
      d={`M${x} ${y - size}Q${x} ${y} ${x + size} ${y}Q${x} ${y} ${x} ${y + size}Q${x} ${y} ${x - size} ${y}Q${x} ${y} ${x} ${y - size}Z`}
      fill={colors.surface}
      width={2}
    />
  );
}

const WINDOW = 'M14 76V36C14 20 24 10 38 10C52 10 62 20 62 36V76Z';

const TIP_ART = {
  // Daylight from a window falls on the foot.
  sun: (
    <>
      <Path d="M14 74L60 74L122 122L40 122Z" fill={CREAM} />
      <Line d={WINDOW} fill={colors.primary} />
      <Line d="M38 10V76M14 60H62" stroke={colors.primaryDark} width={3} />
      <Circle cx={38} cy={39} r={10.5} fill={CREAM} />
      <Line
        d="M38 23.5v-2.5M27 28l-1.8-1.8M49 28l1.8-1.8M22.5 39h-2.5M53.5 39h2.5M27 50l-1.8 1.8M49 50l1.8 1.8"
        stroke={CREAM}
        width={3}
      />
      <Line d={WINDOW} />
      <Box x={7} y={74} w={62} h={7} r={3} fill={colors.surface} />
      <Foot x={66} y={42} scale={0.72} rotate={12} />
    </>
  ),
  // One hand span between the phone and the foot, as the tip says.
  distance: (
    <>
      <Line d="M92 25C96 20 103 24 103 32C103 45 107 55 116 58L132 60L132 96L101 96C92 96 89 91 91 83C93 73 93 66 91 56C89 45 88 31 92 25Z" fill={FOOT} />
      <Box x={6} y={24} w={12} h={68} r={5} fill={INK} />
      <Box x={16} y={32} w={5} h={13} r={2.4} fill={colors.primary} />
      <Line d="M27 22H83" width={2.6} dash="0.1 6.2" />
      <Line d="M31 17L26 22L31 27M79 17L84 22L79 27" width={2.6} />
      <Limb
        fill={CREAM}
        parts={[
          ['M55 122V88', 25],
          ['M50 90C42 86 34 78 26 70', 9.5],
          ['M47 82L42 50', 8.6],
          ['M54 80L53 43', 8.6],
          ['M61 82L65 48', 8.6],
          ['M60 90C68 84 76 76 84 67', 8.6],
        ]}
      />
      <Box x={39.5} y={110} w={31} h={14} r={3} fill={colors.primary} />
    </>
  ),
  // The area fills the dashed frame of the camera screen.
  frame: (
    <>
      <Box x={25} y={5} w={70} h={110} r={13} fill={INK} />
      <Rect x={31} y={12} width={58} height={96} rx={7} fill={colors.primaryDark} />
      <Foot x={37.2} y={28.5} scale={0.73} />
      <Rect x={31} y={91} width={58} height={17} fill={INK} />
      <Box x={36} y={26} w={48} h={48} r={8} stroke={colors.surface} width={3.6} dash="7 6" />
      <Circle cx={60} cy={100} r={5} fill={colors.surface} />
    </>
  ),
  // Both hands on the phone, arms resting on a table.
  steady: (
    <>
      <Rect x={0} y={103} width={120} height={17} fill={colors.border} />
      <Line d="M0 103H120" />
      <Limb fill={colors.primary} parts={[['M13 101L30 68', 17]]} />
      <Limb fill={colors.primary} parts={[['M107 101L90 68', 17]]} />
      <Box x={32} y={12} w={56} h={80} r={10} fill={INK} />
      <Rect x={38} y={20} width={44} height={62} rx={5} fill={colors.surface} />
      <Foot x={43.5} y={24} scale={0.56} width={2.4} />
      <Limb fill={CREAM} parts={[['M28 66L31 52', 11], ['M30 49H37', 6.6], ['M30 57.5H37', 6.6], ['M30 66H37', 6.6]]} />
      <Limb fill={CREAM} parts={[['M92 66L89 52', 11], ['M90 49H83', 6.6], ['M90 57.5H83', 6.6], ['M90 66H83', 6.6]]} />
    </>
  ),
  // A cloth wipes the camera on the back of the phone.
  lens: (
    <>
      <Box x={-14} y={16} w={86} h={130} r={17} fill={INK} />
      <Box x={6} y={28} w={56} h={56} r={15} fill={colors.primaryDark} stroke={FOOT} width={2.4} />
      <Circle cx={34} cy={56} r={19.5} fill={INK} stroke={colors.surface} strokeWidth={3} />
      <Circle cx={34} cy={56} r={10.5} fill={colors.primary} />
      <Circle cx={29} cy={50.5} r={4} fill={colors.surface} />
      <Line d="M52 60L84 45C90 43 95 46 97 51L111 82L94 90L88 103L72 99L58 106L55 90L44 80Z" fill={FOOT} />
      <Line d="M60 68L70 92M69 63L80 90" stroke={colors.primaryDark} width={2.4} />
      <Limb
        fill={CREAM}
        parts={[
          ['M128 98L112 84', 22],
          ['M108 72L87 61', 9.4],
          ['M107 81L82 73', 9.4],
          ['M108 90L86 85', 9.4],
        ]}
      />
      <Line d="M18 22C30 10 52 9 65 20" stroke={FOOT} width={3} />
      <Sparkle x={88} y={22} size={10} />
      <Sparkle x={107} y={37} size={6} />
    </>
  ),
};

function Badge({ good }: { good: boolean }) {
  return (
    <>
      <Circle
        cx={97.5}
        cy={97.5}
        r={16}
        fill={good ? resultColors.no_signs.fg : resultColors.attention.fg}
        stroke={colors.surface}
        strokeWidth={3.5}
      />
      <Line d={good ? 'M89 98.5l6 6l11-12' : 'M91 91l13 13M104 91l-13 13'} stroke={colors.surface} width={4.4} />
    </>
  );
}

// Soft edges without an SVG filter: the same foot, drawn with thinner and thinner outlines.
const BLUR_WIDTHS = Array.from({ length: 13 }, (_, i) => 25 - 2 * i);

const PHOTO_EXAMPLES = {
  clear: (
    <>
      <Foot x={27} y={10} />
      <Badge good />
    </>
  ),
  dark: (
    <>
      <Rect width={120} height={120} fill={INK} />
      <Foot x={27} y={10} fill="#1C4658" stroke="#0D2236" creases={false} />
      <Badge good={false} />
    </>
  ),
  blurry: (
    <>
      {BLUR_WIDTHS.map((width) => (
        <G key={width} opacity={0.1}>
          <Foot x={27} y={10} stroke={FOOT} width={width} creases={false} />
        </G>
      ))}
      <Badge good={false} />
    </>
  ),
};

export type TipArtName = keyof typeof TIP_ART;

/** Decorative: hidden from screen readers. The text of the tips carries the meaning. */
function Tile({ size, children }: { size: number | '100%'; children: ReactNode }) {
  return (
    <View style={[styles.tile, { width: size }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 120 120">
        {children}
      </Svg>
    </View>
  );
}

export function TipArt({ name, size = 84 }: { name: TipArtName; size?: number }) {
  return <Tile size={size}>{TIP_ART[name]}</Tile>;
}

/** Three example photos in a row: clear, too dark and blurry. */
export function PhotoExamples() {
  return (
    <View style={styles.examples}>
      {(['clear', 'dark', 'blurry'] as const).map((name) => (
        <View key={name} style={styles.example}>
          <Tile size="100%">{PHOTO_EXAMPLES[name]}</Tile>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { aspectRatio: 1, borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: TILE },
  examples: { flexDirection: 'row', gap: 10 },
  example: { flex: 1 },
});
