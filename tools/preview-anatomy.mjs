// Renders the body chart to a PNG so the geometry can be checked by eye.
import { writeFileSync } from 'node:fs';
import { bodySVG, muscleIds } from '../js/anatomy.js';

const lit = (all) => (id) => (all ? { fill: `hsl(${(id.length * 47) % 360} 70% 55%)`, opacity: 0.9 } : null);
const html = `<!doctype html><meta charset=utf-8><style>
body{margin:0;background:#0b0c11;display:flex;gap:10px;padding:10px;width:900px}
.body-svg{width:430px;height:auto;display:block}
.sil-o path{fill:#323955;stroke:#323955;stroke-width:2;stroke-linejoin:round}.sil-f path{fill:#12141c}
.mus path{fill:var(--mf,#191c28);fill-opacity:var(--mo,1);stroke:#2c3250;stroke-width:.5}
</style>
${bodySVG('front', lit(process.argv[2] === 'lit'))}${bodySVG('back', lit(process.argv[2] === 'lit'))}`;
const out = process.argv[3] || 'anatomy.html';
writeFileSync(out, html);
console.log('wrote', out, muscleIds('front').length, muscleIds('back').length);
