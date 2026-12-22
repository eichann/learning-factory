// Original, scalable artwork. All graphics are embedded in the page.
const paths = {
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  books: "M4 4v16M8 4v16M12 7v13M16 4l4 16",
  review: "M3 10a9 9 0 1 1 1.5 7M3 4v6h6M12 7v5l3 2",
  chart: "M4 19v-6m7.5 6V5M19 19V9",
  search: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0zm-2 5 6 6",
  plus: "M12 5v14M5 12h14",
  right: "M5 12h14m-6-6 6 6-6 6",
  left: "M19 12H5m6 6-6-6 6-6",
  prev: "m14 6-6 6 6 6",
  next: "m10 6 6 6-6 6",
  close: "M6 6l12 12M6 18 18 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  layers: "m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  check: "m5 12 5 5L20 7",
  bookmark: "M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  calendar:
    "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4",
  flash: "m14 2-11 12h8l-1 8 11-13h-8z",
  spark: "M10 4Q9 12 2 13q7 1 8 9 1-8 8-9-7-1-8-9Zm9-2v6m-3-3h6",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.4M3 12h.4M3 18h.4",
  up: "M12 20V4M5 11l7-7 7 7",
  flag: "M5 21V4q4-2 8 0t7 0v10q-4 2-7 0t-8 0",
  upload: "M5 15v5h14v-5M12 15V4m-5 5 5-5 5 5",
  file: "M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6",
  focus: "M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.2",
};
function icon(name, size = 20, fill = "none") {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
const logo =
  '<svg viewBox="0 0 40 38" width="36" height="35" aria-hidden="true"><path fill="#184f3f" d="M1 7q11 0 17 7v22Q11 29 1 29zM39 7q-11 0-17 7v22q7-7 17-7z"/><path fill="#87b961" d="M9 0q11 1 12 12Q11 11 9 0"/><path fill="#428865" d="M23 11Q22 1 33 0q-1 8-10 11"/></svg>';
const sunrise =
  '<svg width="43" height="37" viewBox="0 0 48 40" aria-hidden="true"><path d="M9 28a15 15 0 0 1 30 0" fill="#ffc756"/><g stroke-width="2.7" stroke-linecap="round" fill="none" stroke="#f4ab32"><path d="M3 28h42M9 34h12m6 0h9M24 3v5M9 9l4 4M39 9l-4 4M3 18l4 1.5M45 18l-4 1.5"/></g></svg>';
const repeat = (count, fn) =>
  Array.from({ length: count }, (_, i) => fn(i)).join("");
let stamp = 0;
function frame(w, h, body, label = "", align = "xMidYMid slice") {
  const id = "paper" + stamp++;
  return `<svg ${label ? 'role="img" aria-label="' + label + '"' : 'aria-hidden="true"'} viewBox="0 0 ${w} ${h}" preserveAspectRatio="${align}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
 <defs><filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" stitchTiles="stitch"/></filter></defs>
 ${body}<rect width="100%" height="100%" filter="url(#${id})" opacity=".13" style="mix-blend-mode:multiply" pointer-events="none"/></svg>`;
}
function pine(x, y, h, color) {
  return `<g transform="translate(${x} ${y}) scale(${h / 100})" fill="${color}"><path d="M-2 0v-17h-18l12-22h-8l10-19h-6L0-100l12 42H6l10 19H8l12 22H2V0Z"/></g>`;
}
function ridge(x, y, length, h, color) {
  return repeat(Math.floor(length / 7), (i) =>
    pine(
      x + i * 7,
      y + Math.sin(i * 0.6) * 6 - i * 0.16,
      h * (0.55 + Math.sin(i * 31.5 + i * i) * 0.42),
      color,
    ),
  );
}
function landscape() {
  return frame(
    760,
    260,
    `
<rect width="760" height="260" fill="#dff1e8"/>
<circle cx="557" cy="75" r="43" fill="#ffca62"/>
<g fill="#fffdf2"><path d="M318 85q4-6 19-6 5-18 27-13 13-32 50-8 13-1 21 13 20-3 28 14z"/><path d="M570 55q7-8 25-6 9-23 35-13 18-28 46-8 10 8 11 15 29-7 41 12zM478 91q7-7 20-6 11-16 28-8 10-2 14 5 20 0 22 9z"/></g>
<path fill="#b3d6c8" d="m245 179 69-40 28 5 70-39 17 6 42-36 26 17 15 1 64 40 38 39v50H245z"/>
<path fill="#8bbbae" d="m394 161 42-41 15 2 20-47-5 45 17-14 16 25 6-5 53 33-48 26z"/>
<path fill="#fffcf0" d="m439 102 32-27 26 17 15 1 14 10-28-4-11 6-16-19-6 12-7-3-13 8z"/>
<path fill="#7eaea6" d="m479 161 79-52 14 1 55-59 20 10 12 18 10 1 50 40 41-27v111H470z"/>
<path fill="#568e87" d="m527 162 49-39 12-4 33-45 6-23 3 38 10 27 8-20 64 49 10 30z"/>
<path fill="#fffcef" d="m579 103 48-52 20 10 12 18 10 1 27 22-35-12-5 10-22-24-5 18-6-23-12 20-8-1-5 10-2-6z"/>
<path fill="#93b795" d="M228 175q59-47 109-47t126 31q55 19 119 10l65 55H228z"/>
<path fill="#679d81" d="M275 168q62-42 130-21t117 39l148-70 90-9v150H275z"/>
${ridge(349, 181, 137, 40, "#63997c")}${ridge(525, 161, 206, 47, "#397969")}
<path fill="#3a7a65" d="M464 191q76-43 146-50t150-38v131H464Z"/>
<path fill="#afcb76" d="M236 217q49-45 154-46t181 17l189-9v81H236z"/>
<path fill="#82b569" d="M294 223q108-67 247-51t219-31v119H294z"/>
<path fill="#cee184" d="M204 253q62-60 169-59 90 3 136 1 131-5 251-44v109H204z"/>
<path fill="#fff0bf" d="M593 166q-68 18-37 19c107 5 53 22-20 31q-72 9-31 17l84 27H441q-46-37 78-51c123-12 71-16 37-18q-51-3 37-25"/>
<g transform="translate(574 130)"><path fill="#f4d291" d="M0 36V17L13 3l14 14v19Z"/><path fill="#c57742" d="M26 17h34v19H26z"/><path fill="#ad4230" d="M42 0h6v13h-6zM-4 19 12 2h35l17 17H25L12 6 0 19Z"/><path fill="#513e31" d="M9 36V23h8v13zm23-13h7v7h-7zm15 0h7v7h-7z"/><path d="M45-4q-8-4 0-8t-2-8" fill="none" stroke="#fffaf0" stroke-width="3" stroke-linecap="round"/></g>
${pine(650, 176, 68, "#245c50")}${pine(674, 177, 91, "#34745f")}${pine(617, 185, 42, "#286750")}${pine(703, 190, 128, "#255947")}
<path d="M515 260q36-34 126-56t119-57v113z" fill="#65a25b"/><path d="M581 260q64-51 179-65v65z" fill="#347658"/>
${pine(740, 218, 187, "#164d42")}${pine(715, 240, 110, "#205c48")}${pine(674, 257, 107, "#255e49")}${pine(639, 259, 65, "#154c40")}${pine(758, 274, 122, "#0e4236")}
<path d="M193 260q117-70 268-48-66 16-80 48z" fill="#8ab965"/>
${pine(395, 221, 65, "#39785a")}${pine(372, 239, 108, "#286751")}${pine(348, 250, 65, "#327654")}${pine(418, 253, 93, "#1a5848")}${pine(390, 264, 57, "#124b3e")}
<path fill="#1a5544" d="M236 260q66-39 109-27t101 27z"/>
<g transform="translate(499 180) scale(.85)">
<ellipse cx="-6" cy="58" rx="23" ry="3" fill="#ad975f" opacity=".5"/>
<path d="m-3 31-6 24m11-23 6 23" fill="none" stroke="#203e38" stroke-width="6"/><path fill="#23352e" d="M-12 53h6l4 6h-12zm18-1 6 1 5 5H6z"/>
<circle cx="1" cy="6" r="7" fill="#493324"/><path fill="#e55e31" d="M-7 5q1-13 12-8l4 8z"/>
<path fill="#f4793f" d="M-9 14q7-6 15-2l6 9 8-2 1 4-11 5L7 25l2 9h-18z"/><path d="m21 17-3 38" stroke="#463727" stroke-width="2"/><rect x="-12" y="12" width="17" height="20" rx="5" fill="#1b5148"/><rect x="-11" y="21" width="15" height="8" rx="3" fill="#367a63"/><rect x="-13" y="11" width="19" height="5" rx="2" fill="#e8ae4a"/></g>
<g stroke="#245849" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M481 37q7-2 11 4 1-7 9-8m-56 16q5-1 9 4 3-6 8-6m41 13q4 0 7 3 1-4 6-6"/></g>
${repeat(44, (i) => `<circle cx="${550 + ((i * 23) % 207)}" cy="${248 - ((i * 23) % 207) * 0.22 + Math.sin(i * 7) * 10}" r="${(i % 3) * 0.52 + 1}" fill="${i % 2 ? "#efc65a" : "#fff3bb"}"/>`)}
<defs><linearGradient id="fade"><stop offset="0" stop-color="#dff1e8"/><stop offset="1" stop-color="#dff1e8" stop-opacity="0"/></linearGradient></defs>
<path d="M180 0h198v260H180z" fill="url(#fade)"/>
`,
    "",
    "xMaxYMid slice",
  );
}

function cube(x, y, s, a, b, c) {
  return `<g transform="translate(${x} ${y}) scale(${s})" stroke="#48397d" stroke-width="1.25" stroke-linejoin="round"><path d="m0-18 31 17-31 17L-31-1Z" fill="${a}"/><path d="M-31-1 0 16v35l-31-17Z" fill="${b}"/><path d="M31-1 0 16v35l31-17Z" fill="${c}"/></g>`;
}
function stars(x, y, s = 1, c = "#fff") {
  return `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0-10Q0 0 9 0 0 0 0 10 0 0-9 0 0 0 0-10"/>`;
}
function cover(i) {
  const art = [
    `<rect width="400" height="166" fill="#e1daf9"/>
<g stroke="#b8abe3" stroke-width=".75">${repeat(22, (k) => `<path d="M${k * 35 - 300} 166l304-166M${k * 35} 166l-304-166" fill="none"/>`)}</g>
<g fill="#b7a7e2"><path d="m70 119 120-65 133 63-105 49h-81z" opacity=".62"/></g>
<path d="M40 98 197 13l165 91M62 72l146 78 127-70M197 13v121" stroke="#7563b6" stroke-width="1.5" fill="none" stroke-dasharray="5 5"/>
${cube(200, 59, 1.08, "#d5cafa", "#7663c4", "#51439b")}
${cube(144, 87, 1.08, "#f9f6ff", "#c7b8eb", "#8d77ca")}
${cube(256, 87, 1.08, "#ffdc86", "#ffb954", "#e88e44")}
${cube(200, 97, 1.08, "#b4a0ef", "#967ce1", "#644bbe")}
${cube(200, 32, 0.92, "#c6b6ff", "#9d85e2", "#7356c0")}
${cube(100, 38, 0.36, "#f9f4ff", "#c1b0ec", "#9c80d4")}${cube(300, 53, 0.38, "#b6a1f6", "#9e82dc", "#7755cb")}
${stars(132, 55, 1.25)}${stars(283, 25, 0.8)}${stars(314, 124, 1.35)}<circle cx="70" cy="91" r="4" fill="#7d65ba"/>`,
    `<rect width="400" height="166" fill="#fce4c9"/><circle cx="228" cy="88" r="78" fill="#ffbd83"/>
<path d="M0 119q35-11 90 1t110 0 110-4 90-29v79H0" fill="#f6cb9b"/>
<path d="M0 136q61-20 134 7l178-25 88 15v33H0" fill="#ecad76"/>
<path d="M42 65h102q-4-9-20-8-14-21-34-7-10-2-19 8-21-1-29 7M255 84h112q-9-10-27-8-9-16-30-9-9-24-35-4z" fill="#fff6df"/>
<g stroke="#854734" stroke-linejoin="round" stroke-width="1.45" fill="#fff2d7">
<path d="M135 60h134v76H135z" fill="#bf704c"/>
${repeat(6, (k) => `<g transform="translate(${133 + 24 * k} 0)"><path d="M2 64h13l2 67H0z"/><path d="m10 65 2 65h4l-2-65" fill="#e8ab78" stroke="none"/><path d="M6 74v48M-2 60h21v8H-2zM-1 125h19v5H-1z"/></g>`)}
<path d="M122 49h159v11H122zM115 51l86-37 87 37z"/><path d="m141 44 60-24 60 24z" fill="#df9667"/><circle cx="201" cy="34" r="6"/>
<path d="M122 130h159v7H122zm-7 7h173v7H115zm-7 7h187v6H108z"/></g>
${repeat(7, (k) => `<path d="M${80 + k * 6} 146q-11-24 1-44 13 29-1 44" transform="rotate(${k * 13 - 43} ${80 + k * 6} 146)" fill="#9e5d3e"/><path d="M${297 + k * 6} 146q-9-29 3-51 11 32-3 51" fill="#b36b4b"/>`)}
<path fill="#9a573b" d="M0 160q17-21 51-11 12-18 35-12 11-7 28 13h180q15-37 46-15 18-15 60 9v22H0Z"/>
<path d="M71 39q6-3 12 4 4-7 11-6m191-5q8-1 11 4 2-6 10-7" fill="none" stroke="#91543c" stroke-width="2"/>`,
    `<rect width="400" height="166" fill="#cfe8fa"/>
<circle cx="201" cy="83" r="74" fill="#b2d8f2"/>
<g stroke="#91bddb" fill="none">${repeat(15, (k) => `<path d="M-12 ${105 + k * 6}Q65 ${35 + k * 11} 149 ${60 + k * 8}T297 ${104 + k * 6}T431 ${39 + k * 11}"/>`)}</g>
<g transform="translate(201 82)" stroke="#275e96" fill="none" stroke-width="1.9">${repeat(3, (k) => `<g transform="rotate(${k * 60 - 15})"><ellipse rx="89" ry="29"/><circle cx="${k === 1 ? -77 : 77}" cy="14.6" r="7.5" fill="${k === 2 ? "#ffbf56" : "#357ec4"}"/></g>`)}
<circle r="18" fill="#f4a044"/><path d="M-15 6a16 16 0 0 1 28-16Q8 7-15 6" stroke="none" fill="#ffcf61"/><circle cx="-6" cy="-6" r="4" fill="#fff3bc" stroke="none"/></g>
${stars(99, 45, 1.4, "#376ca1")}${stars(84, 105, 1.1)}${stars(287, 33, 0.95)}${stars(302, 116, 1.25, "#376ca1")}${stars(340, 78, 1.1)}${stars(262, 134, 0.9)}
<g fill="#4984bf"><circle cx="74" cy="61" r="3"/><circle cx="318" cy="52" r="3"/><circle cx="137" cy="127" r="4"/></g>`,
    `<rect width="400" height="166" fill="#e1efc7"/><circle cx="208" cy="82" r="73" fill="#fff5b4"/><g stroke="#235c42" stroke-width="2" stroke-linejoin="round"><path fill="#66ac76" d="M204 137Q121 139 106 39q85-3 98 98"/><path fill="#3c8964" d="M190 131Q187 14 303 20q-9 116-113 111"/><path d="M130 60q54 45 67 91 20-72 82-111m-65 68 4-37m7 18 39-10m-95 29-31-13" fill="none"/></g>${stars(130, 22, 1.2)}${stars(302, 112, 1.5)}`,
  ];
  return frame(400, 166, art[i]);
}
