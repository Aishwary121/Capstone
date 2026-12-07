import { useId } from "react";

const TERRACOTTA = "#a75442";
const CREAM = "#ffeacb";

function Arch({ x, y, width = 11, height = 17, pale = false }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M-2 ${height + 2}V${width / 2}Q-2 0 ${width / 2} -3Q${width + 2} 0 ${width + 2} ${width / 2}V${height + 2}Z`}
        fill={pale ? "#efe1c1" : CREAM}
      />
      <path
        d={`M0 ${height}V${width / 2}Q0 2 ${width / 2} 0Q${width} 2 ${width} ${width / 2}V${height}Z`}
        fill={pale ? "#aa8367" : TERRACOTTA}
      />
      <path
        d={`M${width / 2} 3V${height}M1 ${height - 5}H${width - 1}`}
        stroke={pale ? "#dbc79f" : "#e6a488"}
        strokeWidth=".8"
      />
      <path
        d={`M-3 ${height + 3}H${width + 3}M-2 ${height + 5}H${width + 2}`}
        stroke={pale ? "#c6aa7e" : "#f8cfaa"}
        strokeWidth="1.3"
      />
    </g>
  );
}

function Palm({ x, y, scale = 1, flip = false }) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}
    >
      <path d="M0 64Q7 34 1 3" fill="none" stroke="#ac9470" strokeWidth="4.5" />
      <path
        d="M1 5Q-13-12-29 1Q-10-2 1 5M1 5Q-18 0-27 19Q-12 8 1 5M1 5Q-8-18 4-22Q0-7 1 5M1 5Q15-15 30-4Q11-3 1 5M1 5Q20-3 32 16Q15 7 1 5M1 5Q10 13 12 30Q6 16 1 5"
        fill="#819578"
      />
      <path
        d="M1 5Q-12-4-25 2M1 5Q15-4 28-2M1 5Q18 6 28 14"
        fill="none"
        stroke="#657f65"
        strokeWidth=".8"
      />
    </g>
  );
}

function Palace() {
  const bays = [
    [96, 108],
    [130, 87],
    [164, 66],
    [198, 45],
    [232, 24],
    [266, 45],
    [300, 66],
    [334, 87],
    [368, 108],
  ];
  return (
    <g>
      <path
        d="M38 182V147H65V133H95V155H112V182M351 182V143H384V126H406V148H426V182"
        fill="#ebc5ac"
        opacity=".65"
      />
      <path
        d="M59 183V132H79V112H113V91H147V70H181V49H215V28H249V49H283V70H317V91H351V112H385V132H405V183Z"
        fill="#e99880"
      />
      <path d="M59 167H405V182H59Z" fill="#d87d68" />
      {bays.map(([x, top], index) => (
        <g key={x}>
          <path
            d={`M${x - 15} 181V${top + 9}H${x + 15}V181`}
            fill={index % 2 ? "#e69a81" : "#eeaa8c"}
            stroke="#d5806b"
            strokeWidth=".8"
          />
          <path
            d={`M${x - 17} ${top + 10}Q${x - 16} ${top + 4} ${x - 11} ${top + 3}Q${x - 9} ${top - 6} ${x} ${top - 10}Q${x + 9} ${top - 6} ${x + 11} ${top + 3}Q${x + 16} ${top + 4} ${x + 17} ${top + 10}Z`}
            fill="#f2b396"
            stroke={CREAM}
            strokeWidth="1.5"
          />
          <path
            d={`M${x} ${top - 15}V${top - 9}M${x - 17} ${top + 12}H${x + 17}`}
            stroke={CREAM}
            strokeWidth="1.5"
          />
          <circle cx={x} cy={top - 16} r="1.4" fill="#c99c67" />
          <path
            d={`M${x - 12} ${top + 15}V178M${x + 12} ${top + 15}V178`}
            stroke="#ffd8b6"
            strokeWidth="1"
          />
          {Array.from({ length: Math.floor((164 - top) / 26) }, (_, row) => (
            <g key={row}>
              <Arch x={x - 4.5} y={top + 19 + row * 26} width={9} height={14} />
              <path
                d={`M${x - 15} ${top + 39 + row * 26}H${x + 15}`}
                stroke={CREAM}
                strokeWidth="1.2"
              />
              <path
                d={`M${x - 10} ${top + 18 + row * 26}h1M${x + 9} ${top + 18 + row * 26}h1`}
                stroke="#c37359"
                strokeWidth="1.5"
              />
            </g>
          ))}
          <path
            d={`M${x - 14} 175H${x + 14}`}
            stroke={CREAM}
            strokeWidth="1.5"
          />
        </g>
      ))}
      <path d="M55 180H409V185H55Z" fill="#c57c61" />
      <path d="M72 158H392M72 161H392" stroke="#fbd6b1" strokeWidth="1.2" />
      {[83, 116, 149, 182, 282, 315, 348, 381].map((x) => (
        <Arch key={x} x={x - 4} y={164} width={8} height={13} />
      ))}
      <path
        d="M212 180V158Q212 141 232 137Q252 141 252 158V180Z"
        fill="#fbd5b3"
      />
      <path
        d="M218 180V159Q218 147 232 144Q246 147 246 159V180Z"
        fill="#ab5f4c"
      />
      <path d="M232 147V180M221 165H243" stroke="#d69472" strokeWidth="1.2" />
      <path
        d="M211 182H253M208 185H256M204 188H260"
        stroke="#d5a388"
        strokeWidth="2"
      />
      <Palm x={47} y={114} scale={1.08} />
      <Palm x={420} y={129} scale={0.85} flip />
      <path d="M22 185Q40 175 70 185M382 185Q413 174 441 185" fill="#94a183" />
    </g>
  );
}

function Fort() {
  return (
    <g>
      <path
        d="M0 198Q62 142 113 131Q196 81 277 116Q351 132 460 197Z"
        fill="#b2b38d"
      />
      <path
        d="M0 200Q89 155 162 148Q251 112 324 157Q388 167 460 196Z"
        fill="#8f9d7d"
      />
      <path
        d="M66 154V105H95V87H119V99H158V70H179V60H198V76H227V54H280V70H309V83H347V106H393V159Z"
        fill="#d5ad79"
      />
      <path
        d="M66 105H95V87H119V99H158V70H179V60H198V76H227V54H280V70H309V83H347V106H393"
        fill="none"
        stroke="#f4dbad"
        strokeWidth="5"
      />
      {[
        69, 82, 98, 111, 160, 173, 184, 231, 244, 257, 270, 311, 324, 337, 350,
        365, 380,
      ].map((x, i) => (
        <rect
          key={x}
          x={x}
          y={
            i < 2
              ? 99
              : i < 4
                ? 80
                : i < 7
                  ? 61
                  : i < 11
                    ? 46
                    : i < 14
                      ? 76
                      : 99
          }
          width="7"
          height="9"
          rx="1"
          fill="#ddb885"
        />
      ))}
      <path
        d="M105 99V151M167 75V142M289 73V145M344 105V153"
        stroke="#b78e60"
        strokeWidth="2"
      />
      <path
        d="M68 122H158M179 95H310M308 125H390"
        stroke="#edcc98"
        strokeWidth="3"
      />
      {[83, 126, 144, 186, 207, 294, 315, 367, 381].map((x, i) => (
        <Arch
          key={x}
          x={x}
          y={i < 3 || i > 5 ? 129 : 105}
          width={7}
          height={12}
          pale
        />
      ))}
      <path d="M220 157V119Q220 98 245 91Q270 98 270 119V155Z" fill="#f0ce99" />
      <path
        d="M230 158V122Q230 108 245 103Q260 108 260 122V158Z"
        fill="#977456"
      />
      <path d="M245 159Q220 177 236 200H285Q256 176 258 158" fill="#d7c8a2" />
      <path
        d="M152 93V66Q152 58 165 53Q178 58 178 66V93"
        fill="none"
        stroke="#efd5a5"
        strokeWidth="1.5"
      />
      <path d="M151 65H179L165 52Z" fill="#d0a473" />
      <path d="M165 51V42M251 52V32" stroke="#967653" strokeWidth="1.5" />
      <path d="M252 33L268 38L252 42Z" fill="#d99572" />
      <path
        d="M28 181Q46 171 68 175M323 180Q353 162 387 176M113 188Q141 172 159 186"
        fill="none"
        stroke="#75886c"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </g>
  );
}

function City() {
  return (
    <g>
      <path
        d="M43 184V121H104V103H158V77H304V103H357V121H419V184Z"
        fill="#eddbb8"
      />
      <path d="M145 94H317V184H145Z" fill="#f6e8cd" />
      <path
        d="M199 184V72H263V184Z"
        fill="#f6e8cd"
        stroke="#d8be93"
        strokeWidth="1"
      />
      <path
        d="M194 72Q194 57 207 55Q210 31 231 26Q252 31 255 55Q268 57 268 72Z"
        fill="#e3cba5"
      />
      <path
        d="M194 73H268M191 77H271M231 26V16"
        stroke="#bca17a"
        strokeWidth="2"
      />
      <circle cx="231" cy="15" r="2.5" fill="#bb9670" />
      {[91, 161, 301, 372].map((x) => (
        <g key={x}>
          <path
            d={`M${x - 16} 182V94H${x + 16}V182`}
            fill="#f8eace"
            stroke="#ddc6a0"
            strokeWidth="1"
          />
          <path
            d={`M${x - 20} 95Q${x - 19} 77 ${x} 71Q${x + 19} 77 ${x + 20} 95Z`}
            fill="#dfc59e"
          />
          <path
            d={`M${x} 71V63M${x - 22} 96H${x + 22}M${x - 17} 100H${x + 17}`}
            stroke="#bba07c"
            strokeWidth="1.5"
          />
          <Arch x={x - 5} y={110} width={10} height={18} pale />
          <Arch x={x - 5} y={144} width={10} height={18} pale />
        </g>
      ))}
      {[55, 115, 181, 271, 331, 397].map((x) => (
        <Arch key={x} x={x} y={145} width={10} height={22} pale />
      ))}
      {[216, 235].map((x) => (
        <Arch key={x} x={x} y={91} width={10} height={20} pale />
      ))}
      <path
        d="M210 184V151Q210 130 231 124Q252 130 252 151V184Z"
        fill="#d9bd96"
      />
      <path
        d="M217 184V151Q217 137 231 132Q245 137 245 151V184Z"
        fill="#a98d6b"
      />
      <path
        d="M44 177H419M44 181H419M107 130H199M263 130H356"
        stroke="#ceb188"
        strokeWidth="2"
      />
      <path d="M204 187H258M198 191H264" stroke="#d3bb96" strokeWidth="2" />
      <Palm x={36} y={122} scale={0.9} />
      <Palm x={427} y={120} scale={0.95} flip />
    </g>
  );
}

export default function TravelArt({ kind = "palace", className = "" }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      className={className}
      viewBox="0 0 460 200"
      fill="none"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      style={{ width: "100%", height: "100%", display: "block" }}
    >
      <defs>
        <linearGradient
          id={`${id}-sky`}
          x1="230"
          y1="0"
          x2="230"
          y2="200"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#e6f0ed" stopOpacity=".2" />
          <stop offset="1" stopColor="#fff0d9" stopOpacity=".75" />
        </linearGradient>
        <radialGradient id={`${id}-sun`}>
          <stop stopColor="#f7d9a2" />
          <stop offset="1" stopColor="#f7dfb7" stopOpacity=".65" />
        </radialGradient>
      </defs>
      <path
        d="M0 35Q101-1 231 15Q367-9 460 43V200H0Z"
        fill={`url(#${id}-sky)`}
      />
      <circle cx="357" cy="51" r="32" fill={`url(#${id}-sun)`} />
      <path
        d="M31 56H86Q78 45 67 49Q52 34 39 49Q29 47 24 56ZM374 90H433Q427 81 415 83Q404 68 391 80Q380 77 374 90Z"
        fill="#fffdf6"
        opacity=".75"
      />
      <path
        d="M30 147Q75 120 126 145Q179 107 229 133Q304 98 358 135Q418 115 460 144V190H0V157Z"
        fill="#d7dfc9"
        opacity=".45"
      />
      <path
        d="M80 37Q84 32 88 36Q92 31 96 34M384 27Q388 23 392 27Q396 23 400 26"
        stroke="#a8b1a0"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {kind === "fort" ? <Fort /> : kind === "city" ? <City /> : <Palace />}
      <path
        d="M17 190Q100 186 177 191M286 192Q368 187 443 191"
        stroke="#c1c5a8"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity=".6"
      />
    </svg>
  );
}
