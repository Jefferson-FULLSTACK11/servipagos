import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

/** Íconos 3D del canvas 8.1 (SVG con degradados, tal cual). */
export function ChestIcon({ size = 54 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="cba" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#27C47F" />
          <Stop offset="1" stopColor="#0A5C36" />
        </LinearGradient>
        <LinearGradient id="cla" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#6BE8B0" />
          <Stop offset="1" stopColor="#16A862" />
        </LinearGradient>
        <LinearGradient id="cga" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFE7A0" />
          <Stop offset="1" stopColor="#D99A1E" />
        </LinearGradient>
      </Defs>
      <Ellipse cx="32" cy="57" rx="22" ry="4" fill="#0B1F17" opacity={0.18} />
      <Rect x="9" y="28" width="46" height="25" rx="6" fill="url(#cba)" />
      <Path d="M9 31Q9 11 32 11Q55 11 55 31Z" fill="url(#cla)" />
      <Rect x="9" y="27" width="46" height="5" fill="url(#cga)" />
      <Rect x="18" y="32" width="4" height="21" fill="url(#cga)" opacity={0.8} />
      <Rect x="42" y="32" width="4" height="21" fill="url(#cga)" opacity={0.8} />
      <Rect x="26.5" y="24" width="11" height="14" rx="3.5" fill="url(#cga)" stroke="#B57E12" strokeWidth={1} />
      <Circle cx="32" cy="30.5" r="2" fill="#7A5208" />
      <Path d="M14 22Q18 15 28 13.5" stroke="#fff" strokeOpacity={0.55} strokeWidth={2.5} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function BellIcon3D({ size = 54, count }: { size?: number; count?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="bba" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFD27A" />
          <Stop offset="1" stopColor="#E08A12" />
        </LinearGradient>
        <RadialGradient id="bra" cx="0.35" cy="0.3" r="0.5">
          <Stop offset="0" stopColor="#FF8A93" />
          <Stop offset="1" stopColor="#C8212E" />
        </RadialGradient>
      </Defs>
      <Ellipse cx="32" cy="57" rx="18" ry="3.5" fill="#0B1F17" opacity={0.18} />
      <Circle cx="32" cy="49" r="5.5" fill="#B8650A" />
      <Path d="M32 9c-10 0-16 7.5-16 17v9l-5 8h42l-5-8v-9c0-9.5-6-17-16-17z" fill="url(#bba)" />
      <Rect x="29" y="5" width="6" height="6" rx="3" fill="#E08A12" />
      <Path d="M21 22Q23 14 31 13" stroke="#fff" strokeOpacity={0.6} strokeWidth={3} fill="none" strokeLinecap="round" />
      {count ? (
        <>
          <Circle cx="49" cy="15" r="10" fill="url(#bra)" />
          <SvgText x="49" y="19.5" textAnchor="middle" fontFamily="Inter_700Bold" fontWeight="700" fontSize="13" fill="#fff">
            {count > 9 ? '9+' : String(count)}
          </SvgText>
        </>
      ) : null}
    </Svg>
  );
}

export function ShieldIcon3D({ size = 54 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="sba" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#A89BFF" />
          <Stop offset="1" stopColor="#4C2FC7" />
        </LinearGradient>
        <LinearGradient id="ssa" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#fff" stopOpacity={0.55} />
          <Stop offset="1" stopColor="#fff" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Ellipse cx="32" cy="58" rx="17" ry="3.5" fill="#0B1F17" opacity={0.18} />
      <Path d="M32 6l20 7v15c0 13-8.5 22-20 26C20.5 50 12 41 12 28V13z" fill="url(#sba)" />
      <Path d="M32 9l17 6v13c0 4-1 8-3 11L32 9z" fill="url(#ssa)" opacity={0.5} />
      <Rect x="23" y="27" width="18" height="14" rx="3" fill="#FFE7A0" />
      <Path d="M26.5 27v-3.5a5.5 5.5 0 0 1 11 0V27" stroke="#FFE7A0" strokeWidth={3} fill="none" />
      <Circle cx="32" cy="33.5" r="2.2" fill="#8A5300" />
    </Svg>
  );
}
