import React from 'react';

/*
  Tấm bản vẽ thực vật (herbarium plate) dùng cho màn hình đăng nhập.
  Cây mọc theo đúng quy trình của DevPilot:
    1 rễ → Yêu cầu · 2 thân → User Story · 3 lá → Sprint & Task · 4 hoa → Bản phát hành
  Thuần SVG vector, không tải ảnh ngoài. Hiệu ứng "vẽ lên" chỉ chạy một lần khi mở trang
  và tự tắt khi người dùng bật prefers-reduced-motion.
*/

const LEAF = 'M0 0C14-22 48-27 76 0C48 23 14 21 0 0Z';
const VEIN = 'M3 0C26-3 50-3 71 0';
const SIDE_VEINS = 'M22-2.2L36-11M22 2.2L36 11M40-2.8L53-9M40 2.8L53 9';

const leaves = [
  { x: 178, y: 333, r: -160, s: 1.16, tone: 0 },
  { x: 181, y: 301, r: -22,  s: 1.08, tone: 1 },
  { x: 183, y: 268, r: -150, s: 1.0,  tone: 2 },
  { x: 180, y: 237, r: -30,  s: 0.94, tone: 0 },
  { x: 177, y: 209, r: -146, s: 0.82, tone: 1 },
  { x: 179, y: 182, r: -36,  s: 0.7,  tone: 2 },
  { x: 182, y: 152, r: -38,  s: 0.56, tone: 0 },
  { x: 181, y: 130, r: -142, s: 0.46, tone: 1 }
];
const tones = [
  ['#3F7A5C', '#173D32'],
  ['#2D6A50', '#173D32'],
  ['#6F9B6A', '#1E4A3A']
];

const petals = Array.from({ length: 8 }, (_, i) => i * 45 + 8);

export default function BotanicalPlate() {
  return (
    <figure className="bp-plate">
      <svg viewBox="0 0 360 520" role="img" aria-labelledby="bp-title" focusable="false">
        <title id="bp-title">Cây vẽ tay: rễ là yêu cầu, thân là User Story, lá là Sprint và Task, hoa là bản phát hành</title>

        {/* khung tờ giấy */}
        <rect className="bp-sheet" x="0" y="0" width="360" height="520" rx="3" />
        <rect className="bp-rule" x="13" y="13" width="334" height="494" rx="1.5" />
        <rect className="bp-rule bp-rule-thin" x="18" y="18" width="324" height="484" rx="1" />

        {/* các lớp đất, như đường đồng mức cắt ngang */}
        <g className="bp-strata">
          <path d="M19 372H341V502H19Z" className="bp-soil" />
          <path d="M19 396C90 386 150 404 220 392S316 394 341 389" />
          <path d="M19 424C80 416 160 432 232 420S318 424 341 417" />
          <path d="M19 454C96 446 170 462 246 450S320 452 341 446" />
          <path d="M19 484C70 476 150 490 230 480S316 482 341 476" />
        </g>
        <path className="bp-ground" d="M19 372C80 368 130 376 180 371S290 368 341 372" />

        {/* 1 · rễ */}
        <g className="bp-roots" fill="none" strokeLinecap="round">
          <path pathLength="1" className="bp-draw" style={{ '--d': '.15s', '--w': 3 }} d="M180 370C178 402 185 432 176 480" />
          <path pathLength="1" className="bp-draw" style={{ '--d': '.35s', '--w': 2 }} d="M179 386C160 394 140 402 118 428" />
          <path pathLength="1" className="bp-draw" style={{ '--d': '.5s', '--w': 2 }} d="M181 398C200 406 224 412 246 442" />
          <path pathLength="1" className="bp-draw" style={{ '--d': '.65s', '--w': 1.7 }} d="M178 422C160 430 150 444 144 474" />
          <path pathLength="1" className="bp-draw" style={{ '--d': '.78s', '--w': 1.7 }} d="M182 438C198 448 208 460 214 484" />
          <path pathLength="1" className="bp-draw bp-fine" style={{ '--d': '.9s', '--w': 1 }} d="M140 404C130 408 122 408 108 404M118 428C112 436 108 444 100 452M246 442C256 442 266 446 274 454M246 442C250 452 252 462 250 472M144 474C138 480 134 484 126 488M214 484C220 488 224 492 232 494M158 428C152 434 148 436 140 436" />
        </g>

        {/* 2 · thân */}
        <path pathLength="1" className="bp-draw bp-stem" style={{ '--d': '1.05s', '--w': 3.6 }} fill="none" strokeLinecap="round"
          d="M180 372C172 322 190 282 180 237C172 200 186 164 182 112" />

        {/* nhánh có nụ */}
        <g fill="none" strokeLinecap="round">
          <path pathLength="1" className="bp-draw bp-stem" style={{ '--d': '2.3s', '--w': 2 }} d="M180 168C160 156 146 138 139 114" />
        </g>
        <g transform="translate(139 112) rotate(-12)">
          <g className="bp-grow" style={{ '--d': '2.7s' }}>
            <path className="bp-bud" d="M0 0C-9-6-8-22 0-32C8-22 9-6 0 0Z" />
            <path className="bp-bud-line" d="M0-2V-26" />
            <path className="bp-calyx" d="M-7-3C-3 3 3 3 7-3C3-7-3-7-7-3Z" />
          </g>
        </g>

        {/* 3 · lá */}
        {leaves.map((l, i) => (
          <g key={i} transform={`translate(${l.x} ${l.y}) rotate(${l.r}) scale(${l.s})`}>
            <g className="bp-grow" style={{ '--d': `${1.65 + i * 0.12}s` }}>
              <path d={LEAF} fill={tones[l.tone][0]} stroke={tones[l.tone][1]} strokeWidth=".9" strokeLinejoin="round" />
              <path d={VEIN} className="bp-vein" />
              <path d={SIDE_VEINS} className="bp-vein bp-vein-side" />
            </g>
          </g>
        ))}

        {/* 4 · hoa */}
        <g transform="translate(182 110) rotate(6)">
          <g className="bp-grow" style={{ '--d': '2.85s' }}>
            {petals.map((a) => (
              <path key={a} className="bp-petal" transform={`rotate(${a})`} d="M0-4C-10-13-11-33 0-43C11-33 10-13 0-4Z" />
            ))}
            <circle className="bp-core" r="9" />
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <circle key={a} className="bp-seed" r="1.5" cx={Math.cos((a * Math.PI) / 180) * 5} cy={Math.sin((a * Math.PI) / 180) * 5} />
            ))}
          </g>
        </g>

        {/* chú thích đánh số, khớp với danh sách bên cạnh */}
        {[
          { n: 1, x: 282, y: 452, from: [252, 444], d: '1.2s' },
          { n: 2, x: 92,  y: 348, from: [173, 346], d: '1.9s' },
          { n: 3, x: 292, y: 196, from: [242, 205], d: '2.7s' },
          { n: 4, x: 262, y: 62,  from: [226, 82],  d: '3.5s' }
        ].map((m) => (
          <g key={m.n} className="bp-mark" style={{ '--d': m.d }}>
            <path className="bp-leader" d={`M${m.from[0]} ${m.from[1]}L${m.x + (m.x > m.from[0] ? -11 : 11)} ${m.y + (m.y > m.from[1] ? -3 : 3)}`} />
            <circle className="bp-mark-dot" cx={m.x} cy={m.y} r="11" />
            <text className="bp-mark-n" x={m.x} y={m.y + 4.6} textAnchor="middle">{m.n}</text>
          </g>
        ))}
      </svg>
      <figcaption>Hình 1. Một dự án, từ rễ đến hoa</figcaption>
    </figure>
  );
}
