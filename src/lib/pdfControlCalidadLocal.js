// PDF de prueba local: composición de la hoja original y superposiciones sobre un canvas.
// No se transmite la información a ningún servidor.
const TEMPLATE = '/control_calidad_auto_nuevo.png';
const W = 1224;
const H = 1584;
const FILAS = [390, 435, 481, 527, 573, 636, 683, 726, 770, 816, 890, 936, 984, 1031, 1081, 1129];
const COL_PREP = { cumple: 606, no_cumple: 701, na: 800 };
const COL_EJEC = { cumple: 912, no_cumple: 1007, na: 1102 };
const CLAVES = ['pintura', 'carroceria', 'cristales', 'llantas', 'rines', 'tapetes', 'tablero', 'pantalla', 'asientos', 'cajuela', 'manuales', 'accesorios', 'porta_placas', 'llaves', 'calcomania', 'combustible'];
const azul = '#173967';

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la plantilla original para el PDF.'));
    img.src = url;
  });
}
function fitText(ctx, str, x, y, maxWidth, font = 20) {
  let text = String(str ?? '').replace(/[\r\n]/g, ' ').trim();
  if (!text) return;
  let size = font;
  while (size > 13 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `600 ${size}px Arial`;
  }
  while (text && ctx.measureText(text).width > maxWidth) text = text.slice(0, -1);
  ctx.fillText(text, x, y);
}
function drawTick(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = azul;
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.lineTo(x - 2, y + 5);
  ctx.lineTo(x + 8, y - 8);
  ctx.stroke();
  ctx.restore();
}
function drawName(ctx, value, x, y, maxWidth) {
  let txt = String(value ?? '').trim();
  if (!txt) return;
  let font = 25;
  ctx.textAlign = 'center';
  while (font > 15) {
    ctx.font = `600 ${font}px Arial`;
    if (ctx.measureText(txt).width <= maxWidth) break;
    font -= 1;
  }
  while (txt && ctx.measureText(txt).width > maxWidth) txt = txt.slice(0, -1);
  ctx.fillText(txt, x, y);
  ctx.textAlign = 'left';
}
function drawNotes(ctx, str) {
  // CONTROL_CALIDAD_V8_TEXTOS: texto bajo las instrucciones, dentro del recuadro.
  const text = String(str ?? '').trim().slice(0, 240);
  if (!text) return;
  const left = 139, top = 1342, maxWidth = 470, lineHeight = 24, maxLines = 6;
  ctx.save(); ctx.font = '18px Arial'; ctx.fillStyle = azul; ctx.textAlign = 'left';
  const lines = []; let current = '';
  for (const token of text.split(/\s+/)) {
    let rest = token;
    while (rest && lines.length < maxLines) {
      let piece = rest;
      while (piece.length > 1 && ctx.measureText(piece).width > maxWidth) piece = piece.slice(0, -1);
      const candidate = current ? `${current} ${piece}` : piece;
      if (current && ctx.measureText(candidate).width > maxWidth) {
        lines.push(current); current = '';
      }
      if (lines.length >= maxLines) break;
      current = current ? `${current} ${piece}` : piece;
      rest = rest.slice(piece.length);
      if (rest) { lines.push(current); current = ''; }
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  lines.slice(0, maxLines).forEach((line, i) => ctx.fillText(line, left, top + i * lineHeight));
  ctx.restore();
}
function fechaMx(fecha) {
  if (!fecha) return '';
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return String(fecha);
  return d.toLocaleString('es-MX', {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true});
}
function hora12(value) {
  if (!value) return '';
  const [hour, minute='00'] = String(value).split(':');
  const h = Number(hour);
  if (!Number.isFinite(h)) return String(value);
  return `${String(h % 12 || 12).padStart(2,'0')}:${minute.slice(0,2)} ${h >= 12 ? 'PM' : 'AM'}`;
}
function bytesLatin1(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) bytes[i] = str.charCodeAt(i) & 255;
  return bytes;
}
function jpegPdfBlob(jpegUrl) {
  const base64 = jpegUrl.split(',')[1];
  const binary = atob(base64);
  const jpeg = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) jpeg[i] = binary.charCodeAt(i);
  const segments = [];
  let total = 0;
  const offsets = [0];
  const put = (value) => {
    const bytes = typeof value === 'string' ? bytesLatin1(value) : value;
    segments.push(bytes); total += bytes.length;
  };
  const obj = (id, content) => {
    offsets[id] = total;
    put(`${id} 0 obj\n${content}\nendobj\n`);
  };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4] = total;
  put(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  put(jpeg);
  put('\nendstream\nendobj\n');
  const content = 'q\n612 0 0 792 0 0 cm\n/Im0 Do\nQ\n';
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}endstream`);
  const xref = total;
  put('xref\n0 6\n0000000000 65535 f \n');
  for (let id = 1; id <= 5; id += 1) put(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(segments, {type: 'application/pdf'});
}
export async function generarPdfControlCalidadLocal(entrega, datos) {
  const img = await loadImage(TEMPLATE);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx) throw new Error('Este navegador no pudo generar el PDF.');
  ctx.drawImage(img, 0, 0, W, H);
  ctx.fillStyle = azul;
  ctx.font = '600 20px Arial';
  const campos = [
    [entrega?.cliente?.nombre, 225, 67, 468],
    [entrega?.modelo_version, 130, 108, 220],
    [entrega?.color, 466, 108, 220],
    [entrega?.vin, 150, 146, 530],
    [fechaMx(entrega?.fecha_hora_entrega), 364, 186, 320],
    [entrega?.asesor_ventas, 282, 225, 399],
  ];
  for (const [v, x, y, width] of campos) {
    ctx.font = '600 20px Arial';
    fitText(ctx, v, x, y, width);
  }
  CLAVES.forEach((key, index) => {
    const valueP = datos.respuestas_preparador?.[key];
    const valueE = datos.respuestas_ejecutivo?.[key];
    if (COL_PREP[valueP]) drawTick(ctx, COL_PREP[valueP], FILAS[index]);
    if (COL_EJEC[valueE]) drawTick(ctx, COL_EJEC[valueE], FILAS[index]);
  });
  ctx.fillStyle = azul;
  drawNotes(ctx, datos.observaciones);
  if (datos.recibido_a_tiempo !== null) drawTick(ctx, datos.recibido_a_tiempo ? 907 : 1028, 1223);
  ctx.font = '600 20px Arial';
  fitText(ctx, hora12(datos.hora_recepcion), 1050, 1257, 130, 19);
  drawName(ctx, datos.nombre_preparador, 951, 1328, 330);
  drawName(ctx, datos.nombre_ejecutivo, 951, 1442, 330);
  const pdf = jpegPdfBlob(canvas.toDataURL('image/jpeg', 0.94));
  const url = URL.createObjectURL(pdf);
  const a = document.createElement('a');
  a.href = url;
  a.download = `control_calidad_borrador_entrega_${entrega?.id ?? 'local'}.pdf`;
  document.body.appendChild(a);
  a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
