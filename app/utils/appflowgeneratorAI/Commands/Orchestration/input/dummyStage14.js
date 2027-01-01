
'use strict';

/**
 * knowledgeBaseIngestion.js
 *
 * Knowledge-base ingestion with:
 *
 * 1. Source registration.
 * 2. Ingestion run tracking.
 * 3. Run-to-source mapping.
 * 4. Current-state record replacement.
 * 5. Search indexing.
 * 6. Relationship extraction and resolution.
 * 7. Catalogue rebuilding.
 * 8. IMMUTABLE historical record snapshots.
 * 9. IMMUTABLE historical relationship snapshots.
 * 10. Atomic ingestion and snapshot transaction.
 *
 * CURRENT STATE:
 *   knowledge_records
 *   knowledge_search
 *   knowledge_relationships
 *   knowledge_catalogue
 *
 * HISTORICAL STATE:
 *   knowledge_ingestion_run_sources
 *   knowledge_ingestion_run_records
 *   knowledge_ingestion_run_relationships
 *
 * Run:
 * node app/utils/appflowgeneratorAI/commands/knowledgeBaseIngestion.js
 *
 * Baseline filename:
 * process.argv[4] (or process.argv[2] as fallback)
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

// ============================================================
// 1. CONFIGURATION
// ============================================================

const CONFIG_PATH = path.resolve(
    __dirname,
    '../../../../../config/config.json'
);

const OUTPUT_DIR = path.resolve(__dirname, '../aiOutput');

const ENVIRONMENT = process.env.NODE_ENV || 'development';
const BATCH_SIZE = 100;

let BASELINE_PATH;

function log(message) {
    console.log(
        `[KB INGESTION] ${new Date().toISOString()} ${message}`
    );
}

function sha256(value) {
    return crypto
        .createHash('sha256')
        .update(value)
        .digest('hex');
}

function stableJson(value) {
    if (value === null || typeof value !== 'object') {
        return JSON.stringify(value);
    }

    if (Array.isArray(value)) {
        return `[${value.map(stableJson).join(',')}]`;
    }

    return `{${Object.keys(value).sort().map(key =>
        `${JSON.stringify(key)}:${stableJson(value[key])}`
    ).join(',')}}`;
}

// ============================================================
// 2. DATABASE CONFIGURATION
// ============================================================

function loadDatabaseConfig() {
    if (!fs.existsSync(CONFIG_PATH)) {
        throw new Error(
            `Database config not found: ${CONFIG_PATH}`
        );
    }

    const config = JSON.parse(
        fs.readFileSync(CONFIG_PATH, 'utf8')
    );

    const db = config[ENVIRONMENT];

    if (!db) {
        throw new Error(
            `Environment "${ENVIRONMENT}" not found in config.json`
        );
    }

    return {
        host: db.host,
        port: Number(db.port || 5432),
        user: db.username,
        password: db.password,
        database: db.database,
        ssl: false,
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
    };
}

// ============================================================
// 3. LOAD BASELINE
// ============================================================

function resolveBaselinePath() {
    const filename = process.argv[4] || process.argv[2];

    if (!filename) {
        throw new Error(
            'Baseline filename missing. Expected process.argv[4] or process.argv[2].'
        );
    }

    const resolved = path.isAbsolute(filename)
        ? path.resolve(filename)
        : path.resolve(OUTPUT_DIR, filename);

    if (!fs.existsSync(resolved)) {
        throw new Error(
            `Baseline file not found: ${resolved}`
        );
    }

    return resolved;
}

function isKnowledgeRecord(value) {
    return Boolean(
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        typeof value.id === 'string' &&
        typeof value.source_stage === 'string' &&
        typeof value.source_file === 'string' &&
        typeof value.section === 'string' &&
        typeof value.record_type === 'string' &&
        Object.prototype.hasOwnProperty.call(value, 'content')
    );
}

function extractKnowledgeRecords(root) {
    const records = [];

    function visit(value) {
        if (!value || typeof value !== 'object') {
            return;
        }

        if (isKnowledgeRecord(value)) {
            records.push(value);
            return;
        }

        if (Array.isArray(value)) {
            value.forEach(visit);
            return;
        }

        Object.values(value).forEach(visit);
    }

    visit(root);

    return records;
}

function loadBaseline() {
    BASELINE_PATH = resolveBaselinePath();

    log(`Baseline path: ${BASELINE_PATH}`);

    const raw = fs.readFileSync(BASELINE_PATH, 'utf8');
    const parsed = JSON.parse(raw);

    const records = extractKnowledgeRecords(parsed);

    if (!records.length) {
        throw new Error(
            'No valid knowledge records found in baseline.'
        );
    }

    const unique = new Set();

    for (const record of records) {
        const key = `${record.source_file}::${record.id}`;

        if (unique.has(key)) {
            throw new Error(
                `Duplicate source record detected: ${key}`
            );
        }

        unique.add(key);
    }

    log(`Records discovered: ${records.length}`);

    return {
        raw,
        parsed,
        records,
        sourceHash: sha256(raw)
    };
}

// ============================================================
// 4. SEMANTIC CLASSIFICATION
// ============================================================

function deriveSemanticCategory(sourceStage, section) {
    const stage = String(sourceStage || '')
        .trim()
        .toUpperCase();

    const normalized = String(section || '')
        .trim()
        .toLowerCase();

    if (stage === 'STAGE_1_OBJECTS') {

        if (normalized.startsWith('business objects'))
            return 'BUSINESS_OBJECT';

        if (normalized.includes('business operating model > participants'))
            return 'BUSINESS_PARTICIPANT';

        if (normalized.includes('monetization streams'))
            return 'MONETIZATION_STREAM';

        if (normalized.includes('value creation monetization'))
            return 'BUSINESS_MONETIZATION_MODEL';

        if (normalized === 'business operating model')
            return 'BUSINESS_OPERATING_MODEL';

        if (normalized.startsWith('derived lifecycle'))
            return 'BUSINESS_LIFECYCLE_STAGE';

        if (normalized.includes('alternative operating models'))
            return 'ALTERNATIVE_OPERATING_MODEL';

        if (normalized.includes('evidence gaps'))
            return 'EVIDENCE_GAP';

        if (normalized.includes('key assumptions'))
            return 'BUSINESS_ASSUMPTION';

        if (normalized.includes('unresolved dependencies'))
            return 'UNRESOLVED_DEPENDENCY';

        if (normalized === 'document content')
            return 'SOURCE_DOCUMENT_CONTENT';

        return 'UNCLASSIFIED';
    }

    if (stage === 'STAGE_2_ACTORS') {
        return normalized.startsWith('document content')
            ? 'ACTOR_DEFINITION'
            : 'UNCLASSIFIED';
    }

    if (stage === 'STAGE_3_RESPONSIBILITIES') {

        if (normalized.startsWith('actor responsibilities'))
            return 'ACTOR_RESPONSIBILITY';

        if (normalized.includes('business functions'))
            return 'BUSINESS_FUNCTION';

        if (normalized.includes('business outcomes'))
            return 'BUSINESS_OUTCOME';

        if (normalized.includes('customer and business participants'))
            return 'BUSINESS_PARTICIPANT';

        if (normalized.includes('products and services'))
            return 'BUSINESS_PRODUCT_SERVICE';

        if (normalized === 'business context')
            return 'BUSINESS_CONTEXT';

        return 'UNCLASSIFIED';
    }

    if (stage === 'STAGE_4_RELATIONSHIPS') {
        return normalized.startsWith(
            'actor business object relationships'
        )
            ? 'ACTOR_BUSINESS_OBJECT_RELATIONSHIP'
            : 'UNCLASSIFIED';
    }

    if (stage === 'STAGE_5_ACTIVITIES') {
        return normalized.startsWith('business activities')
            ? 'BUSINESS_ACTIVITY'
            : 'UNCLASSIFIED';
    }

    if (stage === 'STAGE_7_MERGED_INFORMATION_REQUIREMENTS') {
        return normalized.startsWith('information requirements')
            ? 'INFORMATION_REQUIREMENT'
            : 'UNCLASSIFIED';
    }

    if (stage === 'STAGE_8_VALIDATION_INFORMATION_REQUIREMENTS') {

        if (normalized.startsWith('reference findings'))
            return 'REFERENCE_FINDING';

        if (normalized.startsWith('structural findings'))
            return 'STRUCTURAL_FINDING';

        if (normalized.startsWith('validation findings'))
            return 'VALIDATION_FINDING';

        if (normalized.startsWith('source inventory'))
            return 'SOURCE_INVENTORY';

        if (normalized.startsWith('validation summary'))
            return 'VALIDATION_SUMMARY';

        if (normalized === 'validation metadata')
            return 'VALIDATION_METADATA';

        return 'UNCLASSIFIED';
    }

    return 'UNCLASSIFIED';
}

// ============================================================
// 5. SEARCHABLE TEXT AND RECORD PREPARATION
// ============================================================

function flattenText(value, output = []) {
    if (value === null || value === undefined) {
        return output;
    }

    if (['string', 'number', 'boolean'].includes(typeof value)) {
        output.push(String(value));
        return output;
    }

    if (Array.isArray(value)) {
        value.forEach(item => flattenText(item, output));
        return output;
    }

    if (typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) {
            if (key !== 'searchable_text') {
                flattenText(child, output);
            }
        }
    }

    return output;
}

function buildSearchableText(record, category) {
    const originalSearchText =
        typeof record.searchable_text === 'string'
            ? record.searchable_text.trim()
            : '';

    return [
        record.id,
        record.source_stage,
        record.source_file,
        record.section,
        category,
        originalSearchText,
        flattenText(record.content).join(' ')
    ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function prepareRecord(record) {
    const category = deriveSemanticCategory(
        record.source_stage,
        record.section
    );

    const recordId = `rec_${sha256(
        `${record.source_file}::${record.id}`
    )}`;

    return {
        recordId,
        originalId: record.id,
        sourceStage: record.source_stage,
        sourceFile: record.source_file,
        section: record.section,
        recordType: record.record_type,
        semanticCategory: category,
        searchableText: buildSearchableText(record, category),
        content: record,
        contentHash: sha256(stableJson(record)),
        recordMetadata: {
            original_id: record.id,
            original_record_type: record.record_type,
            semantic_category: category,
            source_stage: record.source_stage,
            source_file: record.source_file,
            section: record.section,
            line_start: record.line_start ?? null,
            line_end: record.line_end ?? null
        }
    };
}

// ============================================================
// 6. DATABASE SCHEMA
// ============================================================

async function createSchema(client) {
    await client.query(`
        CREATE TABLE IF NOT EXISTS knowledge_sources (
            source_id BIGSERIAL PRIMARY KEY,
            source_file TEXT NOT NULL UNIQUE,
            source_stage TEXT,
            source_format TEXT,
            file_extension TEXT,
            raw_content JSONB,
            character_count BIGINT DEFAULT 0,
            content_hash TEXT,
            source_metadata JSONB DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS knowledge_records (
            record_id TEXT PRIMARY KEY,
            record_type TEXT NOT NULL,
            source_id BIGINT REFERENCES knowledge_sources(source_id),
            source_stage TEXT,
            source_file TEXT,
            section TEXT,
            content JSONB NOT NULL,
            searchable_text TEXT,
            content_hash TEXT,
            record_metadata JSONB DEFAULT '{}'::jsonb,
            semantic_category TEXT NOT NULL DEFAULT 'UNCLASSIFIED',
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        ALTER TABLE knowledge_records
            ADD COLUMN IF NOT EXISTS semantic_category TEXT
            NOT NULL DEFAULT 'UNCLASSIFIED';

        CREATE TABLE IF NOT EXISTS knowledge_search (
            record_id TEXT PRIMARY KEY
                REFERENCES knowledge_records(record_id) ON DELETE CASCADE,
            searchable_text TEXT NOT NULL,
            search_vector TSVECTOR GENERATED ALWAYS AS (
                to_tsvector('english', COALESCE(searchable_text, ''))
            ) STORED,
            indexed_fields JSONB DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS knowledge_relationships (
            relationship_id BIGSERIAL PRIMARY KEY,
            from_record_id TEXT NOT NULL
                REFERENCES knowledge_records(record_id) ON DELETE CASCADE,
            relationship_type TEXT NOT NULL,
            target_value TEXT NOT NULL,
            target_record_id TEXT
                REFERENCES knowledge_records(record_id) ON DELETE SET NULL,
            source_field TEXT NOT NULL,
            relationship_metadata JSONB DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            UNIQUE (
                from_record_id,
                relationship_type,
                target_value,
                source_field
            )
        );

        CREATE TABLE IF NOT EXISTS knowledge_catalogue (
            catalogue_id BIGSERIAL PRIMARY KEY,
            record_type TEXT NOT NULL,
            field_path TEXT NOT NULL,
            observed_data_type TEXT,
            occurrence_count INTEGER DEFAULT 0,
            sample_record_id TEXT
                REFERENCES knowledge_records(record_id) ON DELETE SET NULL,
            field_metadata JSONB DEFAULT '{}'::jsonb,
            discovered_at TIMESTAMPTZ DEFAULT NOW(),
            UNIQUE (record_type, field_path)
        );

        CREATE TABLE IF NOT EXISTS knowledge_ingestion_runs (
            ingestion_id BIGSERIAL PRIMARY KEY,
            source_file TEXT,
            source_hash TEXT,
            ingestion_status TEXT NOT NULL
                CHECK (
                    ingestion_status IN (
                        'RUNNING',
                        'COMPLETED',
                        'FAILED'
                    )
                ),
            records_expected INTEGER DEFAULT 0,
            records_imported INTEGER DEFAULT 0,
            relationships_created INTEGER DEFAULT 0,
            catalogue_fields_created INTEGER DEFAULT 0,
            error_count INTEGER DEFAULT 0,
            error_details JSONB DEFAULT '[]'::jsonb,
            started_at TIMESTAMPTZ DEFAULT NOW(),
            completed_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT NOW()
        );

        -- ----------------------------------------------------
        -- Run-to-source mapping
        -- ----------------------------------------------------

        CREATE TABLE IF NOT EXISTS knowledge_ingestion_run_sources (
            ingestion_id BIGINT NOT NULL
                REFERENCES knowledge_ingestion_runs(ingestion_id)
                ON DELETE CASCADE,

            source_id BIGINT NOT NULL
                REFERENCES knowledge_sources(source_id)
                ON DELETE CASCADE,

            PRIMARY KEY (ingestion_id, source_id)
        );

        -- ----------------------------------------------------
        -- NEW: Immutable historical record snapshots
        --
        -- No FK to knowledge_records.
        -- Current records can be deleted without deleting history.
        -- ----------------------------------------------------

        CREATE TABLE IF NOT EXISTS knowledge_ingestion_run_records (
            ingestion_id BIGINT NOT NULL
                REFERENCES knowledge_ingestion_runs(ingestion_id)
                ON DELETE CASCADE,

            record_id TEXT NOT NULL,
            source_id BIGINT,
            source_file TEXT,
            source_stage TEXT,
            section TEXT,
            record_type TEXT,
            semantic_category TEXT,

            content JSONB,
            searchable_text TEXT,
            content_hash TEXT,
            record_metadata JSONB,

            captured_at TIMESTAMPTZ DEFAULT NOW(),

            PRIMARY KEY (ingestion_id, record_id)
        );

        -- ----------------------------------------------------
        -- NEW: Immutable historical relationship snapshots
        --
        -- No FK to current records or relationships.
        -- Target IDs remain available even if records change.
        -- ----------------------------------------------------

        CREATE TABLE IF NOT EXISTS knowledge_ingestion_run_relationships (
            ingestion_id BIGINT NOT NULL
                REFERENCES knowledge_ingestion_runs(ingestion_id)
                ON DELETE CASCADE,

            relationship_id BIGINT NOT NULL,
            from_record_id TEXT NOT NULL,
            relationship_type TEXT,
            target_value TEXT,
            target_record_id TEXT,
            source_field TEXT,
            relationship_metadata JSONB,

            captured_at TIMESTAMPTZ DEFAULT NOW(),

            PRIMARY KEY (ingestion_id, relationship_id)
        );

        -- ----------------------------------------------------
        -- Indexes
        -- ----------------------------------------------------

        CREATE INDEX IF NOT EXISTS idx_kb_records_source_stage
            ON knowledge_records(source_stage);

        CREATE INDEX IF NOT EXISTS idx_kb_records_section
            ON knowledge_records(section);

        CREATE INDEX IF NOT EXISTS idx_kb_records_semantic_category
            ON knowledge_records(semantic_category);

        CREATE INDEX IF NOT EXISTS idx_kb_records_source_file
            ON knowledge_records(source_file);

        CREATE INDEX IF NOT EXISTS idx_kb_search_vector
            ON knowledge_search USING GIN(search_vector);

        CREATE INDEX IF NOT EXISTS idx_kb_relationship_target
            ON knowledge_relationships(target_record_id);

        CREATE INDEX IF NOT EXISTS idx_kb_relationship_source
            ON knowledge_relationships(from_record_id);

        CREATE INDEX IF NOT EXISTS idx_kb_run_sources_source
            ON knowledge_ingestion_run_sources(source_id);

        CREATE INDEX IF NOT EXISTS idx_kb_run_records_category
            ON knowledge_ingestion_run_records(
                ingestion_id,
                semantic_category
            );

        CREATE INDEX IF NOT EXISTS idx_kb_run_records_source
            ON knowledge_ingestion_run_records(
                ingestion_id,
                source_file
            );

        CREATE INDEX IF NOT EXISTS idx_kb_run_relationships_source
            ON knowledge_ingestion_run_relationships(
                ingestion_id,
                from_record_id
            );

        CREATE INDEX IF NOT EXISTS idx_kb_run_relationships_target
            ON knowledge_ingestion_run_relationships(
                ingestion_id,
                target_record_id
            );
    `);

    log('Database schema ready.');
}

// ============================================================
// 7. INGESTION RUN TRACKING
// ============================================================

async function createIngestionRun(
    client,
    baseline,
    recordCount
) {
    const result = await client.query(
        `
        INSERT INTO knowledge_ingestion_runs (
            source_file,
            source_hash,
            ingestion_status,
            records_expected,
            started_at
        )
        VALUES ($1, $2, 'RUNNING', $3, NOW())
        RETURNING ingestion_id
        `,
        [
            path.basename(BASELINE_PATH),
            baseline.sourceHash,
            recordCount
        ]
    );

    return result.rows[0].ingestion_id;
}

async function completeIngestionRun(
    client,
    ingestionId,
    stats
) {
    await client.query(
        `
        UPDATE knowledge_ingestion_runs
        SET
            ingestion_status = 'COMPLETED',
            records_imported = $2,
            relationships_created = $3,
            catalogue_fields_created = $4,
            error_count = 0,
            error_details = '[]'::jsonb,
            completed_at = NOW()
        WHERE ingestion_id = $1
        `,
        [
            ingestionId,
            stats.recordsImported,
            stats.relationshipsCreated,
            stats.catalogueFieldsCreated
        ]
    );
}

async function failIngestionRun(
    client,
    ingestionId,
    error
) {
    if (!ingestionId) return;

    await client.query(
        `
        UPDATE knowledge_ingestion_runs
        SET
            ingestion_status = 'FAILED',
            error_count = 1,
            error_details = $2::jsonb,
            completed_at = NOW()
        WHERE ingestion_id = $1
        `,
        [
            ingestionId,
            JSON.stringify([{
                message: error.message,
                stack: error.stack
            }])
        ]
    );
}

// ============================================================
// 8. SOURCE REGISTRATION
// ============================================================

async function registerSources(
    client,
    records,
    baseline
) {
    const groups = new Map();

    for (const record of records) {
        if (!groups.has(record.source_file)) {
            groups.set(record.source_file, {
                sourceFile: record.source_file,
                sourceStage: record.source_stage,
                records: []
            });
        }

        groups.get(record.source_file).records.push(record);
    }

    const sourceIds = new Map();

    for (const group of groups.values()) {
        const sourceMetadata = {
            baseline_file: path.basename(BASELINE_PATH),
            source_stage: group.sourceStage,
            records_in_baseline: group.records.length
        };

        const result = await client.query(
            `
            INSERT INTO knowledge_sources (
                source_file,
                source_stage,
                source_format,
                file_extension,
                raw_content,
                character_count,
                content_hash,
                source_metadata,
                updated_at
            )
            VALUES (
                $1, $2, 'json', '.json', $3::jsonb,
                $4, $5, $6::jsonb, NOW()
            )
            ON CONFLICT (source_file)
            DO UPDATE SET
                source_stage = EXCLUDED.source_stage,
                source_format = EXCLUDED.source_format,
                file_extension = EXCLUDED.file_extension,
                raw_content = EXCLUDED.raw_content,
                character_count = EXCLUDED.character_count,
                content_hash = EXCLUDED.content_hash,
                source_metadata = EXCLUDED.source_metadata,
                updated_at = NOW()
            RETURNING source_id
            `,
            [
                group.sourceFile,
                group.sourceStage,
                JSON.stringify({
                    baseline_file: path.basename(BASELINE_PATH)
                }),
                group.records.reduce(
                    (sum, item) =>
                        sum + JSON.stringify(item).length,
                    0
                ),
                baseline.sourceHash,
                JSON.stringify(sourceMetadata)
            ]
        );

        sourceIds.set(
            group.sourceFile,
            result.rows[0].source_id
        );
    }

    return sourceIds;
}

async function registerRunSources(
    client,
    ingestionId,
    sourceIds
) {
    for (const sourceId of sourceIds.values()) {
        await client.query(
            `
            INSERT INTO knowledge_ingestion_run_sources (
                ingestion_id,
                source_id
            )
            VALUES ($1, $2)
            ON CONFLICT DO NOTHING
            `,
            [ingestionId, sourceId]
        );
    }

    log(
        `Run-to-source mappings created: ${sourceIds.size}`
    );
}

// ============================================================
// 9. RECORD AND SEARCH INSERTION
// ============================================================

async function insertRecords(
    client,
    records,
    sourceIds
) {
    let imported = 0;

    for (
        let offset = 0;
        offset < records.length;
        offset += BATCH_SIZE
    ) {
        const batch = records.slice(
            offset,
            offset + BATCH_SIZE
        );

        for (const record of batch) {
            const sourceId = sourceIds.get(
                record.sourceFile
            );

            if (!sourceId) {
                throw new Error(
                    `Missing source_id for ${record.sourceFile}`
                );
            }

            await client.query(
                `
                INSERT INTO knowledge_records (
                    record_id,
                    record_type,
                    source_id,
                    source_stage,
                    source_file,
                    section,
                    content,
                    searchable_text,
                    content_hash,
                    record_metadata,
                    semantic_category,
                    updated_at
                )
                VALUES (
                    $1, $2, $3, $4, $5, $6,
                    $7::jsonb, $8, $9, $10::jsonb, $11, NOW()
                )
                ON CONFLICT (record_id)
                DO UPDATE SET
                    record_type = EXCLUDED.record_type,
                    source_id = EXCLUDED.source_id,
                    source_stage = EXCLUDED.source_stage,
                    source_file = EXCLUDED.source_file,
                    section = EXCLUDED.section,
                    content = EXCLUDED.content,
                    searchable_text = EXCLUDED.searchable_text,
                    content_hash = EXCLUDED.content_hash,
                    record_metadata = EXCLUDED.record_metadata,
                    semantic_category = EXCLUDED.semantic_category,
                    updated_at = NOW()
                `,
                [
                    record.recordId,
                    record.recordType,
                    sourceId,
                    record.sourceStage,
                    record.sourceFile,
                    record.section,
                    JSON.stringify(record.content),
                    record.searchableText,
                    record.contentHash,
                    JSON.stringify(record.recordMetadata),
                    record.semanticCategory
                ]
            );

            await client.query(
                `
                INSERT INTO knowledge_search (
                    record_id,
                    searchable_text,
                    indexed_fields,
                    updated_at
                )
                VALUES ($1, $2, $3::jsonb, NOW())
                ON CONFLICT (record_id)
                DO UPDATE SET
                    searchable_text = EXCLUDED.searchable_text,
                    indexed_fields = EXCLUDED.indexed_fields,
                    updated_at = NOW()
                `,
                [
                    record.recordId,
                    record.searchableText,
                    JSON.stringify({
                        source_stage: record.sourceStage,
                        source_file: record.sourceFile,
                        section: record.section,
                        record_type: record.recordType,
                        semantic_category: record.semanticCategory
                    })
                ]
            );

            imported++;
        }

        log(
            `Records imported: ${imported}/${records.length}`
        );
    }

    return imported;
}

// ============================================================
// 10. RELATIONSHIP INSERTION
// ============================================================

const RELATIONSHIP_FIELD_PATTERN =
    /(actor|object|activity|requirement|process|stage|module|parent|child|related|reference|dependency|source|target|entity|id)/i;

function extractRelationshipCandidates(record) {
    const candidates = [];

    function visit(value, fieldPath = '') {
        if (!value || typeof value !== 'object') {
            return;
        }

        if (Array.isArray(value)) {
            value.forEach((item, index) => {
                visit(item, `${fieldPath}[${index}]`);
            });

            return;
        }

        for (const [key, child] of Object.entries(value)) {
            const nextPath = fieldPath
                ? `${fieldPath}.${key}`
                : key;

            if (
                RELATIONSHIP_FIELD_PATTERN.test(key) &&
                typeof child === 'string' &&
                child.trim()
            ) {
                candidates.push({
                    relationshipType: key,
                    targetValue: child.trim(),
                    sourceField: nextPath
                });
            }

            visit(child, nextPath);
        }
    }

    visit(record.content);

    return candidates;
}

async function insertRelationships(
    client,
    records
) {
    const idLookup = new Map();

    for (const record of records) {
        idLookup.set(
            record.originalId,
            record.recordId
        );

        idLookup.set(
            record.recordId,
            record.recordId
        );
    }

    let created = 0;

    for (const record of records) {
        const candidates = extractRelationshipCandidates(
            record
        );

        for (const candidate of candidates) {
            const targetRecordId =
                idLookup.get(candidate.targetValue) || null;

            await client.query(
                `
                INSERT INTO knowledge_relationships (
                    from_record_id,
                    relationship_type,
                    target_value,
                    target_record_id,
                    source_field,
                    relationship_metadata
                )
                VALUES ($1, $2, $3, $4, $5, $6::jsonb)
                ON CONFLICT (
                    from_record_id,
                    relationship_type,
                    target_value,
                    source_field
                )
                DO UPDATE SET
                    target_record_id = EXCLUDED.target_record_id,
                    relationship_metadata = EXCLUDED.relationship_metadata
                `,
                [
                    record.recordId,
                    candidate.relationshipType,
                    candidate.targetValue,
                    targetRecordId,
                    candidate.sourceField,
                    JSON.stringify({
                        resolution_status: targetRecordId
                            ? 'RESOLVED'
                            : 'UNRESOLVED',
                        semantic_category: record.semanticCategory
                    })
                ]
            );

            created++;
        }
    }

    return created;
}

// ============================================================
// 11. CATALOGUE
// ============================================================

function getValueType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object') return 'object';

    return typeof value;
}

function extractFieldCatalogue(record) {
    const fields = [];

    function visit(value, fieldPath = '') {
        if (Array.isArray(value)) {
            fields.push({
                fieldPath,
                dataType: 'array'
            });

            value.forEach((item, index) => {
                visit(item, `${fieldPath}[${index}]`);
            });

            return;
        }

        if (value && typeof value === 'object') {
            if (fieldPath) {
                fields.push({
                    fieldPath,
                    dataType: 'object'
                });
            }

            for (const [key, child] of Object.entries(value)) {
                visit(
                    child,
                    fieldPath ? `${fieldPath}.${key}` : key
                );
            }

            return;
        }

        if (fieldPath) {
            fields.push({
                fieldPath,
                dataType: getValueType(value),
                sampleValue: value
            });
        }
    }

    visit(record.content);

    return fields;
}

async function populateCatalogue(
    client,
    records
) {
    const catalogue = new Map();

    for (const record of records) {
        for (const field of extractFieldCatalogue(record)) {
            const key =
                `${record.recordType}::${field.fieldPath}`;

            if (!catalogue.has(key)) {
                catalogue.set(key, {
                    recordType: record.recordType,
                    fieldPath: field.fieldPath,
                    dataType: field.dataType,
                    count: 0,
                    sampleRecordId: record.recordId,
                    sampleValue: field.sampleValue
                });
            }

            catalogue.get(key).count++;
        }
    }

    for (const item of catalogue.values()) {
        await client.query(
            `
            INSERT INTO knowledge_catalogue (
                record_type,
                field_path,
                observed_data_type,
                occurrence_count,
                sample_record_id,
                field_metadata
            )
            VALUES ($1, $2, $3, $4, $5, $6::jsonb)
            ON CONFLICT (record_type, field_path)
            DO UPDATE SET
                observed_data_type = EXCLUDED.observed_data_type,
                occurrence_count = EXCLUDED.occurrence_count,
                sample_record_id = EXCLUDED.sample_record_id,
                field_metadata = EXCLUDED.field_metadata,
                discovered_at = NOW()
            `,
            [
                item.recordType,
                item.fieldPath,
                item.dataType,
                item.count,
                item.sampleRecordId,
                JSON.stringify({
                    sample_value: item.sampleValue
                })
            ]
        );
    }

    return catalogue.size;
}

// ============================================================
// 12. HISTORICAL SNAPSHOT CAPTURE
// ============================================================

/**
 * Captures immutable copies of all records and relationships
 * belonging to the current ingestion run.
 *
 * IMPORTANT:
 * These snapshots do not reference current records or
 * relationships through foreign keys.
 *
 * Therefore, subsequent deletion/replacement of current
 * knowledge records cannot delete historical snapshots.
 *
 * Must execute inside the active ingestion transaction.
 */

async function captureRunSnapshot(
    client,
    ingestionId
) {
    log(
        `Capturing historical snapshot for run ${ingestionId}`
    );

    // --------------------------------------------------------
    // 1. Snapshot records
    // --------------------------------------------------------

    const recordResult = await client.query(
        `
        INSERT INTO knowledge_ingestion_run_records (
            ingestion_id,
            record_id,
            source_id,
            source_file,
            source_stage,
            section,
            record_type,
            semantic_category,
            content,
            searchable_text,
            content_hash,
            record_metadata
        )
        SELECT
            $1,
            kr.record_id,
            kr.source_id,
            kr.source_file,
            kr.source_stage,
            kr.section,
            kr.record_type,
            kr.semantic_category,
            kr.content,
            kr.searchable_text,
            kr.content_hash,
            kr.record_metadata
        FROM knowledge_ingestion_run_sources irs
        JOIN knowledge_records kr
            ON kr.source_id = irs.source_id
        WHERE irs.ingestion_id = $1
        ON CONFLICT (ingestion_id, record_id)
        DO NOTHING
        `,
        [ingestionId]
    );

    const recordsCaptured = recordResult.rowCount;

    // --------------------------------------------------------
    // 2. Snapshot relationships
    // --------------------------------------------------------

    const relationshipResult = await client.query(
        `
        INSERT INTO knowledge_ingestion_run_relationships (
            ingestion_id,
            relationship_id,
            from_record_id,
            relationship_type,
            target_value,
            target_record_id,
            source_field,
            relationship_metadata
        )
        SELECT
            $1,
            rel.relationship_id,
            rel.from_record_id,
            rel.relationship_type,
            rel.target_value,
            rel.target_record_id,
            rel.source_field,
            rel.relationship_metadata
        FROM knowledge_ingestion_run_sources irs
        JOIN knowledge_records kr
            ON kr.source_id = irs.source_id
        JOIN knowledge_relationships rel
            ON rel.from_record_id = kr.record_id
        WHERE irs.ingestion_id = $1
        ON CONFLICT (ingestion_id, relationship_id)
        DO NOTHING
        `,
        [ingestionId]
    );

    const relationshipsCaptured =
        relationshipResult.rowCount;

    log(`Historical records captured: ${recordsCaptured}`);

    log(
        `Historical relationships captured: ${relationshipsCaptured}`
    );

    return {
        recordsCaptured,
        relationshipsCaptured
    };
}

// ============================================================
// 13. INGESTION VALIDATION
// ============================================================

async function validateRunSnapshot(
    client,
    ingestionId,
    expectedRecords
) {
    const result = await client.query(
        `
        SELECT
            (
                SELECT COUNT(*)
                FROM knowledge_ingestion_run_records
                WHERE ingestion_id = $1
            ) AS snapshot_records,

            (
                SELECT COUNT(*)
                FROM knowledge_ingestion_run_relationships
                WHERE ingestion_id = $1
            ) AS snapshot_relationships
        `,
        [ingestionId]
    );

    const snapshotRecords = Number(
        result.rows[0].snapshot_records
    );

    const snapshotRelationships = Number(
        result.rows[0].snapshot_relationships
    );

    if (snapshotRecords !== expectedRecords) {
        throw new Error(
            `Snapshot validation failed. Expected ${expectedRecords} records, captured ${snapshotRecords}.`
        );
    }

    log('Historical snapshot validation passed.');

    return {
        snapshotRecords,
        snapshotRelationships
    };
}

// ============================================================
// 14. MAIN
// ============================================================

async function main() {
    let pool;
    let client;
    let ingestionId;

    try {
        log('Starting knowledge-base ingestion.');

        // ----------------------------------------------------
        // 1. Configuration
        // ----------------------------------------------------

        const databaseConfig = loadDatabaseConfig();

        log(`Config: ${CONFIG_PATH}`);
        log(`Environment: ${ENVIRONMENT}`);
        log(`Database: ${databaseConfig.database}`);
        log(
            `Host: ${databaseConfig.host}:${databaseConfig.port}`
        );

        // ----------------------------------------------------
        // 2. Load baseline
        // ----------------------------------------------------

        const baseline = loadBaseline();

        const preparedRecords =
            baseline.records.map(prepareRecord);

        const categoryCounts = {};

        for (const record of preparedRecords) {
            categoryCounts[record.semanticCategory] =
                (categoryCounts[record.semanticCategory] || 0) + 1;
        }

        log('Semantic classification completed.');

        log(
            JSON.stringify(categoryCounts, null, 2)
        );

        // ----------------------------------------------------
        // 3. Database connection
        // ----------------------------------------------------

        pool = new Pool(databaseConfig);

        client = await pool.connect();

        await client.query('SELECT 1');

        log('PostgreSQL connection successful.');

        // ----------------------------------------------------
        // 4. Ensure schema exists
        // ----------------------------------------------------

        await createSchema(client);

        // ----------------------------------------------------
        // 5. Create ingestion run
        //
        // This is deliberately outside the data transaction.
        // A failed ingestion can therefore be recorded.
        // ----------------------------------------------------

        ingestionId = await createIngestionRun(
            client,
            baseline,
            preparedRecords.length
        );

        log(`Ingestion run ID: ${ingestionId}`);

        // ----------------------------------------------------
        // 6. Begin atomic transaction
        // ----------------------------------------------------

        await client.query('BEGIN');

        try {

            // -----------------------------------------------
            // A. Register sources
            // -----------------------------------------------

            const sourceIds = await registerSources(
                client,
                baseline.records,
                baseline
            );

            log(`Sources processed: ${sourceIds.size}`);

            // -----------------------------------------------
            // B. Associate sources with this run
            // -----------------------------------------------

            await registerRunSources(
                client,
                ingestionId,
                sourceIds
            );

            // -----------------------------------------------
            // C. Delete previous current-state records
            // for the sources being re-ingested.
            //
            // Historical snapshots are independent and
            // will not be affected by this deletion.
            // -----------------------------------------------

            const sourceFiles = [...sourceIds.keys()];

            await client.query(
                `
                DELETE FROM knowledge_records
                WHERE source_file = ANY($1::text[])
                `,
                [sourceFiles]
            );

            log(
                `Previous current-state records removed for ${sourceFiles.length} sources.`
            );

            // -----------------------------------------------
            // D. Rebuild current catalogue
            // -----------------------------------------------

            await client.query(
                'DELETE FROM knowledge_catalogue'
            );

            // -----------------------------------------------
            // E. Insert current records and search entries
            // -----------------------------------------------

            const recordsImported = await insertRecords(
                client,
                preparedRecords,
                sourceIds
            );

            // -----------------------------------------------
            // F. Insert relationships
            // -----------------------------------------------

            const relationshipsCreated =
                await insertRelationships(
                    client,
                    preparedRecords
                );

            // -----------------------------------------------
            // G. Populate catalogue
            // -----------------------------------------------

            const catalogueFieldsCreated =
                await populateCatalogue(
                    client,
                    preparedRecords
                );

            // -----------------------------------------------
            // H. Capture immutable historical snapshots
            //
            // IMPORTANT:
            // This must occur after records and relationships
            // have been inserted, but before COMMIT.
            // -----------------------------------------------

            const snapshotStats = await captureRunSnapshot(
                client,
                ingestionId
            );

            // -----------------------------------------------
            // I. Validate snapshot
            // -----------------------------------------------

            const validationStats = await validateRunSnapshot(
                client,
                ingestionId,
                recordsImported
            );

            // -----------------------------------------------
            // J. Complete ingestion run inside transaction
            //
            // If COMMIT fails, this status update also rolls
            // back, and the outer handler marks the run FAILED.
            // -----------------------------------------------

            await completeIngestionRun(
                client,
                ingestionId,
                {
                    recordsImported,
                    relationshipsCreated,
                    catalogueFieldsCreated
                }
            );

            // -----------------------------------------------
            // K. Commit all current and historical data
            // atomically.
            // -----------------------------------------------

            await client.query('COMMIT');

            // ------------------------------------------------
            // 7. Final result
            // ------------------------------------------------

            log('========================================');
            log('INGESTION COMPLETED SUCCESSFULLY');
            log('========================================');

            log(`INGESTION ID: ${ingestionId}`);

            log(`SOURCES PROCESSED: ${sourceIds.size}`);

            log(`RECORDS IMPORTED: ${recordsImported}`);

            log(
                `RELATIONSHIP CANDIDATES: ${relationshipsCreated}`
            );

            log(
                `CATALOGUE FIELDS: ${catalogueFieldsCreated}`
            );

            log(
                `HISTORICAL RECORDS: ${snapshotStats.recordsCaptured}`
            );

            log(
                `HISTORICAL RELATIONSHIPS: ${snapshotStats.relationshipsCaptured}`
            );

            log(
                `VALIDATED SNAPSHOT RECORDS: ${validationStats.snapshotRecords}`
            );

            log(
                `VALIDATED SNAPSHOT RELATIONSHIPS: ${validationStats.snapshotRelationships}`
            );

            log(
                `SEMANTIC CATEGORIES: ${Object.keys(categoryCounts).length}`
            );

            log('========================================');

        } catch (error) {

            // Roll back current state, run mappings,
            // historical snapshots and completion status.
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                log(
                    `Rollback error: ${rollbackError.message}`
                );
            }

            throw error;
        }

    } catch (error) {

        log(`INGESTION FAILED: ${error.message}`);

        if (client && ingestionId) {
            try {
                await failIngestionRun(
                    client,
                    ingestionId,
                    error
                );
            } catch (trackingError) {
                log(
                    `Could not update ingestion run: ${trackingError.message}`
                );
            }
        }

        process.exitCode = 1;

    } finally {

        if (client) {
            client.release();
        }

        if (pool) {
            await pool.end();
        }

        log('Ingestion process finished.');
    }
}

main();
