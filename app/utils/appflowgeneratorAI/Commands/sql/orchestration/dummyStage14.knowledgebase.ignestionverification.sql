--Check ignestion run 
SELECT *
FROM knowledge_ingestion_runs
ORDER BY ingestion_id DESC
LIMIT 5;

----Check the source files associated with the latest run
SELECT
    irs.ingestion_id,
    ks.source_id,
    ks.source_file,
    ks.source_stage,
    COUNT(kr.record_id) AS current_records
FROM knowledge_ingestion_run_sources irs
JOIN knowledge_sources ks
    ON ks.source_id = irs.source_id
LEFT JOIN knowledge_records kr
    ON kr.source_id = ks.source_id
WHERE irs.ingestion_id = (
    SELECT MAX(ingestion_id)
    FROM knowledge_ingestion_runs
)
GROUP BY
    irs.ingestion_id,
    ks.source_id,
    ks.source_file,
    ks.source_stage
ORDER BY ks.source_file;

--Verify historical record counts by run

SELECT
    ingestion_id,
    COUNT(*) AS historical_records,
    COUNT(DISTINCT source_file) AS source_files
FROM knowledge_ingestion_run_records
GROUP BY ingestion_id
ORDER BY ingestion_id;

--Verify historical relationship counts by run

SELECT
    ingestion_id,
    COUNT(*) AS historical_relationships,
    COUNT(*) FILTER (
        WHERE target_record_id IS NOT NULL
    ) AS resolved_relationships,
    COUNT(*) FILTER (
        WHERE target_record_id IS NULL
    ) AS unresolved_relationships
FROM knowledge_ingestion_run_relationships
GROUP BY ingestion_id
ORDER BY ingestion_id;
