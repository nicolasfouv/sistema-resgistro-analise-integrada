import ExcelJS from 'exceljs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(root, 'planilhas', 'dados_registro_digital_de_anamnese.xlsx');
const outDir = path.join(root, 'planilhas', 'abas');

function sanitize(name) {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim();
  return cleaned || 'aba';
}

function uniqueName(base, used) {
  let name = base;
  let n = 2;
  while (used.has(name.toLowerCase())) {
    name = `${base}_${n}`;
    n += 1;
  }
  used.add(name.toLowerCase());
  return name;
}

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(sourcePath);
await mkdir(outDir, { recursive: true });

const used = new Set();
const written = [];

for (const sheet of workbook.worksheets) {
  const fileBase = uniqueName(sanitize(sheet.name), used);
  const outBook = new ExcelJS.Workbook();
  const copy = outBook.addWorksheet(sheet.name);

  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const newRow = copy.getRow(rowNumber);
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      newRow.getCell(colNumber).value = cell.value;
    });
    if (row.height) newRow.height = row.height;
  });

  for (let col = 1; col <= sheet.columnCount; col += 1) {
    const width = sheet.getColumn(col).width;
    if (width) copy.getColumn(col).width = width;
  }

  const outPath = path.join(outDir, `${fileBase}.xlsx`);
  await outBook.xlsx.writeFile(outPath);
  written.push(outPath);
}

console.log(`${written.length} aba(s) gravada(s):`);
for (const file of written) console.log(file);
