// Verifique se as planilhas fontes estão citadas corretamente na declaração "const sources"
// Utilize "npm run migracao:split" na raiz do projeto para rodar o script

import ExcelJS from 'exceljs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

//  Remove caracteres inválidos para nomes de arquivo
function cleanName(name) {
  const cleaned = name
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_') // caracteres proibidos em nomes de arquivo
    .replace(/[. ]+$/g, '') // pontos e espaços no final
    .trim();
  return cleaned || 'aba';
}

// Garante que o nome do arquivo seja único dentro do conjunto já utilizado
function uniqueName(base, used) {
  let name = base.trim().replace(/[ ]/g, '_');
  let n = 2;
  while (used.has(name.toLowerCase())) {
    name = `${base}_${n}`;
    n += 1;
  }
  used.add(name.toLowerCase());
  return name;
}

async function run() {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const outDir = path.join(root, 'planilhas', 'abas');

  // Planilhas (.xlsx) a serem processadas
  const sources = [
    'dados_registro_digital_de_anamnese.xlsx',
    ''
  ];

  // Cria a pasta de destino caso ela ainda não exista
  await mkdir(outDir, { recursive: true });

  for (const source of sources) {
    const workbook = new ExcelJS.Workbook();
    const sourcePath = path.join(root, 'planilhas', source);
    try {
      await workbook.xlsx.readFile(sourcePath);
    } catch (error) {
      console.error(`Erro ao ler a planilha "${source}": ${error}`);
      continue;
    }

    const used = new Set();    // controla nomes já utilizados para evitar duplicatas
    const written = [];        // lista dos arquivos gerados (para exibir ao final)

    // Itera sobre cada aba da planilha
    for (const sheet of workbook.worksheets) {
      // Gera um nome de arquivo seguro e único baseado no nome da aba
      const fileBase = uniqueName(cleanName(sheet.name), used);

      // Determina o número total de colunas da planilha
      const totalCols = sheet.columnCount || 1;

      // Converte um valor de célula em string
      function cellToString(cell, isHeader = false) {
        if (cell.value === null || cell.value === undefined) return '';
        let val;
        if (typeof cell.value === 'object' && cell.value !== null) {
          if (cell.value.hyperlink !== undefined) {
            // Em hiperlinks, grava a URL real em vez do texto exibido.
            val = String(cell.value.hyperlink).replace(/^mailto:/i, '');
          } else if (cell.value.formula !== undefined && /^\s*HYPERLINK\s*\(/i.test(cell.value.formula)) {
            const m = cell.value.formula.match(/^\s*HYPERLINK\s*\(\s*"((?:[^"]|"")*)"/i);
            val = m ? m[1].replace(/""/g, '"') : String(cell.value.result ?? '');
          } else if (cell.value.result !== undefined) {
            // Em células com fórmula, usa o resultado calculado
            val = String(cell.value.result ?? '');
          } else if (cell.value instanceof Date) {
            val = cell.value.toISOString().slice(0, 10);
          } else if (cell.value.text !== undefined) {
            // Em células com formatação de texto (negrito, itálico, etc.), usa o texto
            val = String(cell.value.text);
          } else {
            val = String(cell.value);
          }
        } else if (cell.value instanceof Date) {
          val = cell.value.toISOString().slice(0, 10);
        } else {
          val = String(cell.value);
        }
        // No nome das colunas, remove possíveis ocorrências de ' ou "
        if (isHeader) val = val.replace(/['"]/g, '').trim();
        // Envolve em aspas duplas se contiver vírgula, aspas ou quebra de linha
        if (val.includes('"') || val.includes(',') || val.includes('\n') || val.includes('\r')) {
          val = '"' + val.replace(/"/g, '""') + '"';
        }
        return val;
      }

      const csvLines = [];
      sheet.eachRow({ includeEmpty: true }, (row) => {
        const cols = [];
        for (let c = 1; c <= totalCols; c++) {
          cols.push(cellToString(row.getCell(c), row.number === 1));
        }
        csvLines.push(cols.join(','));
      });

      // Remove linhas completamente vazias no final do arquivo
      while (csvLines.length > 1 && csvLines[csvLines.length - 1].replace(/,/g, '').trim() === '') {
        csvLines.pop();
      }

      // Salva como .csv em Latin-1
      const csvContent = csvLines.join('\r\n');
      const outPath = path.join(outDir, `${fileBase}.csv`);
      await writeFile(outPath, csvContent, { encoding: 'latin1' });
      written.push(outPath);
    }

    // Exibe o resumo dos arquivos gerados
    console.log(`${written.length} aba(s) da planilha ${source} gravada(s):`);
    for (const file of written) console.log(file);
  }
}

run();