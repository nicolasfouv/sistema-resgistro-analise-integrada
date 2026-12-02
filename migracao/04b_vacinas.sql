-- !!! ALTERE QUALQUER OCORRENCIA DE NOME_DO_BANCO PARA O NOME DO BANCO DE DADOS !!!
USE mig_auxiliar;

-- Reestruturação da planilha: cada célula com data nas colunas G a K vira uma linha
-- Células vazias ou com qualquer valor que não seja uma data (AAAA-MM-DD) são ignoradas
-- Colunas G, H e I (Data 1°, 2° e 3° V8) = vacina "V8" (carrega o protocolo da coluna D para definir o tipo)
-- Colunas J e K (Data RAIVA 2025 e 2026) = vacina "Raiva" (sem tipo de aplicação)
DROP TABLE IF EXISTS vacinas_aplicacoes;

CREATE TABLE vacinas_aplicacoes AS
SELECT a.ID_Animal, a.Nome_Animal, 'V8' AS vacina, a.`Protocolo V8` AS protocolo, trim(a.`Data 1° V8`) AS data_aplicacao FROM vacinas a
WHERE trim(a.`Data 1° V8`) REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
UNION ALL
SELECT a.ID_Animal, a.Nome_Animal, 'V8', a.`Protocolo V8`, trim(a.`Data 2° V8`) FROM vacinas a
WHERE trim(a.`Data 2° V8`) REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
UNION ALL
SELECT a.ID_Animal, a.Nome_Animal, 'V8', a.`Protocolo V8`, trim(a.`Data 3° V8`) FROM vacinas a
WHERE trim(a.`Data 3° V8`) REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
UNION ALL
SELECT a.ID_Animal, a.Nome_Animal, 'Raiva', NULL, trim(a.`Data RAIVA 2025`) FROM vacinas a
WHERE trim(a.`Data RAIVA 2025`) REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
UNION ALL
SELECT a.ID_Animal, a.Nome_Animal, 'Raiva', NULL, trim(a.`Data RAIVA 2026`) FROM vacinas a
WHERE trim(a.`Data RAIVA 2026`) REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

-- Migração para o banco de dados
-- id_animal_vivo: animal com ID é buscado somente pelo código; animal sem ID, somente pelo nome
-- id_vacina: "V8" ou "Raiva", conforme a coluna em que a data aparece
-- id_visita_veterinaria: NULL (informação não disponível, campo opcional)
-- id_responsavel: 0 (responsável "_nao_identificado_" criado na etapa 2)
-- data: valor da célula acrescido de "T12:00:00"
-- id_tipo_vacina: "Reforço" somente para a V8 quando a coluna D contém "Reforço"; NULL nos demais casos
START TRANSACTION;

INSERT INTO NOME_DO_BANCO.aplicacao_vacina (id_animal_vivo, id_vacina, id_visita_veterinaria, id_responsavel, data, id_tipo_vacina)
SELECT
	b.id,
	v.id,
	NULL,
	0,
	concat(r.data_aplicacao, 'T12:00:00'),
	t.id
FROM vacinas_aplicacoes r
INNER JOIN NOME_DO_BANCO.animal_vivo b
	ON (
		nullif(trim(r.ID_Animal), '') IS NOT NULL
		AND lower(replace(b.codigo, ' ', '')) = lower(replace(r.ID_Animal, ' ', ''))
	)
	OR (
		nullif(trim(r.ID_Animal), '') IS NULL
		AND lower(trim(b.nome)) = lower(trim(r.Nome_Animal))
	)
INNER JOIN NOME_DO_BANCO.vacina v
	ON lower(trim(v.nome)) = lower(r.vacina)
LEFT JOIN NOME_DO_BANCO.enum_tipo_vacina t
	ON lower(trim(t.nome)) = lower(trim(r.protocolo));

-- Conferência: os dois valores devem ser iguais
-- Menos registros inseridos que o esperado = animal ou vacina sem correspondência
-- Mais registros inseridos que o esperado = nome de animal sem ID correspondendo a mais de um animal
SELECT
	(SELECT count(*) FROM vacinas_aplicacoes) AS registros_esperados,
	row_count() AS registros_inseridos;

-- Se os valores forem iguais, executar COMMIT; caso contrário, executar ROLLBACK;